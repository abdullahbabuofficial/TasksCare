import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");

function extractCspFromHeadersFile(relPath: string): string {
  const raw = fs.readFileSync(path.join(ROOT, relPath), "utf8");
  const match = raw.match(/^\s*Content-Security-Policy:\s*(.+)$/m);
  if (!match) {
    throw new Error(`Missing Content-Security-Policy header in ${relPath}`);
  }
  return match[1].trim();
}

function extractCspFromVercel(): string {
  const parsed = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")) as {
    headers: Array<{ headers: Array<{ key: string; value: string }> }>;
  };
  const header = parsed.headers
    .flatMap((rule) => rule.headers)
    .find((h) => h.key.toLowerCase() === "content-security-policy");
  if (!header) {
    throw new Error("Missing Content-Security-Policy header in vercel.json");
  }
  return header.value.trim();
}

function extractCspFromNetlify(): string {
  const raw = fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8");
  const match = raw.match(/^\s*Content-Security-Policy\s*=\s*"([^"]+)"/m);
  if (!match) {
    throw new Error("Missing Content-Security-Policy header in netlify.toml");
  }
  return match[1].trim();
}

function computeSonnerStyleHash(): string {
  const sonner = fs.readFileSync(
    path.join(ROOT, "node_modules/sonner/dist/index.mjs"),
    "utf8",
  );
  const match = sonner.match(/__insertCSS\("([\s\S]*?)"\)/);
  if (!match) {
    throw new Error("Could not locate __insertCSS payload in sonner/dist/index.mjs");
  }
  const css = JSON.parse(`"${match[1]}"`) as string;
  const digest = crypto.createHash("sha256").update(css).digest("base64");
  return `'sha256-${digest}'`;
}

function walkFiles(dir: string, extensions: Set<string>): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, extensions));
    } else if (entry.isFile() && extensions.has(path.extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Explicit allowlist for files that require dynamic runtime inline `style={{ ... }}`
 * (CSS transforms, runtime percentages, or chart series colors that cannot be
 * expressed as static utility classes). Any other JSX `style={{` violates the
 * strict `style-src-attr 'none'` CSP policy.
 */
const ALLOWED_INLINE_STYLE_FILES = new Set([
  "src/app/components/ui/progress.tsx",
  "src/app/components/ui/chart.tsx",
  "src/app/pages/public/PublicBlog.tsx",
  "src/app/pages/admin/AdminReports.tsx",
]);

describe("Content-Security-Policy hardening", () => {
  const policies: Array<[string, string]> = [
    ["public/_headers", extractCspFromHeadersFile("public/_headers")],
    [
      "consultant-desk/frontend/public/_headers",
      extractCspFromHeadersFile("consultant-desk/frontend/public/_headers"),
    ],
    ["vercel.json", extractCspFromVercel()],
    ["netlify.toml", extractCspFromNetlify()],
  ];

  const sonnerHash = computeSonnerStyleHash();

  it.each(policies)("%s forbids unsafe-inline and unsafe-eval", (_file, csp) => {
    expect(csp).not.toMatch(/unsafe-inline/i);
    expect(csp).not.toMatch(/unsafe-eval/i);
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("script-src-attr 'none'");
    expect(csp).toContain("style-src-attr 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain(sonnerHash);
  });

  it("keeps index.html free of inline style attributes", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    expect(html).not.toMatch(/\sstyle\s*=/i);
  });

  it("sets Cross-Origin-Opener-Policy: same-origin across all hosting configs", () => {
    expect(fs.readFileSync(path.join(ROOT, "public/_headers"), "utf8")).toMatch(
      /^\s*Cross-Origin-Opener-Policy:\s*same-origin$/m,
    );
    expect(
      fs.readFileSync(path.join(ROOT, "consultant-desk/frontend/public/_headers"), "utf8"),
    ).toMatch(/^\s*Cross-Origin-Opener-Policy:\s*same-origin$/m);
    const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")) as {
      headers: Array<{ headers: Array<{ key: string; value: string }> }>;
    };
    expect(
      vercel.headers
        .flatMap((rule) => rule.headers)
        .find((h) => h.key === "Cross-Origin-Opener-Policy")?.value,
    ).toBe("same-origin");
    expect(fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8")).toMatch(
      /^\s*Cross-Origin-Opener-Policy\s*=\s*"same-origin"$/m,
    );
  });

  it("forbids unauthorized JSX inline style={{ across main app and consultant desk", () => {
    const jsxExts = new Set([".tsx", ".jsx"]);
    const files = [
      ...walkFiles(path.join(ROOT, "src"), jsxExts),
      ...walkFiles(path.join(ROOT, "consultant-desk/frontend/src"), jsxExts),
    ].filter((absPath) => !/\.test\.[tj]sx?$/.test(absPath));

    const unauthorized: string[] = [];
    for (const absPath of files) {
      const relPath = path.relative(ROOT, absPath).split(path.sep).join("/");
      const content = fs.readFileSync(absPath, "utf8");
      if (/\bstyle\s*=\s*\{\{/.test(content) && !ALLOWED_INLINE_STYLE_FILES.has(relPath)) {
        unauthorized.push(relPath);
      }
    }

    expect(unauthorized).toEqual([]);
  });

  it("ships SPA fallback _redirects and HSTS header for consultant desk", () => {
    const redirectsPath = path.join(ROOT, "consultant-desk/frontend/public/_redirects");
    expect(fs.existsSync(redirectsPath)).toBe(true);
    const redirects = fs.readFileSync(redirectsPath, "utf8");
    expect(redirects).toMatch(/^\s*\/\*\s+\/index\.html\s+200\s*$/m);

    const headersPath = path.join(ROOT, "consultant-desk/frontend/public/_headers");
    const headers = fs.readFileSync(headersPath, "utf8");
    expect(headers).toMatch(/^\s*Strict-Transport-Security:\s*max-age=\d+/m);
  });
});
