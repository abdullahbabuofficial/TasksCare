/**
 * Deploy Edge function via Supabase Management API (no Docker).
 * Requires: SUPABASE_ACCESS_TOKEN (Dashboard → Account → Access Tokens; scope: edge_functions_write).
 *
 * Usage: SUPABASE_ACCESS_TOKEN=sbp_... node scripts/deploy-edge-supabase-api.mjs
 */
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const projectRef = "zrkulovinrubcegrnxwv";
const slug = "make-server-83992acc";
const fnDir = join(root, "supabase", "functions", slug);

const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
if (!token) {
  console.error(
    "Set SUPABASE_ACCESS_TOKEN (https://supabase.com/dashboard/account/tokens) or use: npm run edge:deploy (after supabase login)",
  );
  process.exit(1);
}

const tmp = mkdtempSync(join(tmpdir(), "taskcare-edge-"));
try {
  copyFileSync(join(fnDir, "index.tsx"), join(tmp, "index.tsx"));
  copyFileSync(join(fnDir, "kv_store.tsx"), join(tmp, "kv_store.tsx"));
  const zipPath = join(tmp, "bundle.zip");
  const z = spawnSync("zip", ["-q", "-r", zipPath, "index.tsx", "kv_store.tsx"], {
    cwd: tmp,
    encoding: "utf8",
  });
  if (z.status !== 0) {
    console.error("zip failed:", z.stderr || z.stdout);
    process.exit(1);
  }

  const metadata = JSON.stringify({
    name: slug,
    entrypoint_path: "index.tsx",
    verify_jwt: true,
  });
  const zipBuf = readFileSync(zipPath);
  const form = new FormData();
  form.append("metadata", new Blob([metadata], { type: "application/json" }));
  form.append("file", new Blob([zipBuf], { type: "application/zip" }), "bundle.zip");

  const url = `https://api.supabase.com/v1/projects/${projectRef}/functions/deploy?slug=${encodeURIComponent(slug)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const text = await res.text();
  console.log(res.status, text);
  if (!res.ok) process.exit(1);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
