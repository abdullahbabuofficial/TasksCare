#!/usr/bin/env node
/**
 * Uses SUPABASE_ACCESS_TOKEN (Dashboard → Account → Access Tokens) to call
 * the Management API, reveal the legacy service_role JWT for the project in
 * VITE_SUPABASE_URL, then runs seed-test-accounts.mjs.
 *
 * The service_role value is never printed or written to disk.
 *
 * Usage: npm run seed:test-accounts:auto
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function loadEnvFiles() {
  for (const name of [".env.local", ".env"]) {
    const filePath = path.join(ROOT, name);
    if (!fs.existsSync(filePath)) continue;
    const text = fs.readFileSync(filePath, "utf8");
    for (let line of text.split("\n")) {
      line = line.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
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

const pat = process.env.SUPABASE_ACCESS_TOKEN?.trim();
const viteUrl = process.env.VITE_SUPABASE_URL ?? "";
const refMatch = viteUrl.match(/https:\/\/([a-z0-9]+)\.supabase\.co/i);
const projectRef = process.env.SUPABASE_PROJECT_REF?.trim() || refMatch?.[1];

if (!pat) {
  console.error("[seed-auto] Missing SUPABASE_ACCESS_TOKEN in .env (account tokens page).");
  process.exit(1);
}
if (!projectRef) {
  console.error("[seed-auto] Could not infer project ref from VITE_SUPABASE_URL.");
  process.exit(1);
}

const res = await fetch(
  `https://api.supabase.com/v1/projects/${projectRef}/api-keys?reveal=true`,
  { headers: { Authorization: `Bearer ${pat}` } },
);

if (!res.ok) {
  const body = await res.text();
  console.error("[seed-auto] Management API failed:", res.status, body.slice(0, 800));
  process.exit(1);
}

/** @type {Array<{ type?: string; name?: string; api_key?: string }>} */
const keys = await res.json();
const service = keys.find((k) => k.type === "legacy" && k.name === "service_role");

if (!service?.api_key) {
  console.error("[seed-auto] legacy service_role key not found in API response.");
  process.exit(1);
}

console.log(`[seed-auto] Using Management API for project ${projectRef}; running seed…`);

const child = spawnSync(process.execPath, [path.join(ROOT, "scripts", "seed-test-accounts.mjs")], {
  cwd: ROOT,
  env: {
    ...process.env,
    SUPABASE_SERVICE_ROLE_KEY: service.api_key,
  },
  stdio: "inherit",
});

if (child.status !== 0) {
  process.exit(child.status === null ? 1 : child.status);
}

console.log("[seed-auto] Running smoke:test-accounts…");
const smoke = spawnSync(process.execPath, [path.join(ROOT, "scripts", "smoke-test-accounts.mjs")], {
  cwd: ROOT,
  stdio: "inherit",
});
process.exit(smoke.status === null ? 1 : smoke.status);
