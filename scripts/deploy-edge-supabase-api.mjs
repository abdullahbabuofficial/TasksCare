/**
 * Deploy Edge function via Supabase Management API (no Docker, no zip).
 * Loads SUPABASE_ACCESS_TOKEN from process.env or from .env / .env.local (repo root).
 * Token: Dashboard → Account → Access Tokens (scope: edge_functions_write).
 *
 * Usage: npm run edge:deploy:api
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const projectRef = "zrkulovinrubcegrnxwv";
const slug = "make-server-83992acc";
const fnDir = join(root, "supabase", "functions", slug);

function loadEnvFiles() {
  for (const name of [".env", ".env.local"]) {
    const p = join(root, name);
    if (!existsSync(p)) continue;
    const text = readFileSync(p, "utf8");
    for (const rawLine of text.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  }
}

loadEnvFiles();

const token = process.env.SUPABASE_ACCESS_TOKEN?.trim();
if (!token) {
  console.error(
    "Missing SUPABASE_ACCESS_TOKEN. Add it to .env.local or export it (Dashboard → Account → Access Tokens; edge_functions_write).",
  );
  process.exit(1);
}

const indexPath = join(fnDir, "index.ts");
const kvPath = join(fnDir, "kv_store.ts");
const indexBuf = readFileSync(indexPath);
const kvBuf = readFileSync(kvPath);

const metadata = JSON.stringify({
  name: slug,
  entrypoint_path: "index.ts",
  verify_jwt: true,
});

const form = new FormData();
form.append("metadata", new Blob([metadata], { type: "application/json" }));
form.append("file", new Blob([indexBuf]), "index.ts");
form.append("file", new Blob([kvBuf]), "kv_store.ts");

const url = `https://api.supabase.com/v1/projects/${projectRef}/functions/deploy?slug=${encodeURIComponent(slug)}`;
const res = await fetch(url, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}` },
  body: form,
});
const text = await res.text();
console.log(res.status, text.slice(0, 4000));
if (!res.ok) process.exit(1);
