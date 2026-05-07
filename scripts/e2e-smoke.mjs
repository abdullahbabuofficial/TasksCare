#!/usr/bin/env node
/**
 * Smoke: build (if no dist), start `vite preview`, fetch `/`, expect 200.
 * Production E2E can be added with Playwright when running in a full environment.
 */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const distIndex = join(root, "dist", "index.html");
const viteBin = join(root, "node_modules", "vite", "bin", "vite.js");

const host = "127.0.0.1";
const port = 4173;
const url = `http://${host}:${port}/`;

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  if (!existsSync(distIndex)) {
    console.log("e2e-smoke: no dist/ — run `npm run build` first");
    process.exit(1);
  }

  const proc = spawn(process.execPath, [viteBin, "preview", "--host", host, "--port", String(port), "--strictPort"], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    shell: false,
    env: { ...process.env, CI: "1" },
  });

  let out = "";
  proc.stderr.on("data", (d) => (out += d));
  proc.stdout.on("data", (d) => (out += d));

  for (let i = 0; i < 60; i++) {
    await wait(1000);
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const text = await res.text();
        if (text.includes('id="root"') && res.status === 200) {
          console.log("e2e-smoke: ok —", res.status, url);
          proc.kill("SIGTERM");
          process.exit(0);
        }
      }
    } catch {
      /* server not up yet */
    }
  }
  console.error("e2e-smoke: timeout waiting for", url, "\n", out);
  proc.kill("SIGTERM");
  process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
