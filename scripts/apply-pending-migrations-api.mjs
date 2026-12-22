#!/usr/bin/env node
/**
 * Apply unrecorded SQL migrations (>= 20260724000000) to the linked Supabase
 * project via the official Supabase Management API (`/database/query`).
 *
 * Requires SUPABASE_ACCESS_TOKEN (personal access token with database write)
 * and SUPABASE_PROJECT_REF (default: zrkulovinrubcegrnxwv).
 * Never logs secrets.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const migrationsDir = join(root, "supabase", "migrations");
const projectRef = (process.env.SUPABASE_PROJECT_REF || "zrkulovinrubcegrnxwv").trim();
const token = (process.env.SUPABASE_ACCESS_TOKEN || "").trim();
const MIN_AUTO_VERSION = "20260724000000";

if (!token) {
  console.error("Missing SUPABASE_ACCESS_TOKEN; cannot apply pending SQL migrations.");
  process.exit(1);
}

const endpoint = `https://api.supabase.com/v1/projects/${encodeURIComponent(projectRef)}/database/query`;

async function runQuery(sql) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: sql }),
    signal: AbortSignal.timeout(90_000),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase database/query HTTP ${res.status}: ${text.slice(0, 600)}`);
  }
  return text ? JSON.parse(text) : [];
}

async function main() {
  const appliedRows = await runQuery(
    "SELECT version FROM supabase_migrations.schema_migrations ORDER BY version;",
  );
  const applied = new Set(
    Array.isArray(appliedRows) ? appliedRows.map((r) => String(r.version ?? "").trim()) : [],
  );

  const files = readdirSync(migrationsDir)
    .filter((f) => /^\d{14}_.+\.sql$/.test(f))
    .sort();

  const pending = files.filter((file) => {
    const version = file.slice(0, 14);
    return version >= MIN_AUTO_VERSION && !applied.has(version);
  });

  if (pending.length === 0) {
    console.log(`No pending migrations >= ${MIN_AUTO_VERSION} for ${projectRef}.`);
    return;
  }

  for (const file of pending) {
    const version = file.slice(0, 14);
    const name = file.slice(15).replace(/\.sql$/, "");
    const sql = readFileSync(join(migrationsDir, file), "utf8");
    console.log(`Applying migration ${file} to ${projectRef}...`);
    await runQuery(sql);
    const escapedName = name.replace(/'/g, "''");
    await runQuery(
      `INSERT INTO supabase_migrations.schema_migrations (version, name) VALUES ('${version}', '${escapedName}') ON CONFLICT (version) DO NOTHING;`,
    );
    console.log(`Applied and recorded migration ${version} (${name}).`);
  }
}

main().catch((err) => {
  console.error("Migration apply failed:", err instanceof Error ? err.message : String(err));
  console.error(
    "If SUPABASE_ACCESS_TOKEN lacks database write scope, apply migrations via `npm run supabase:sync` before re-running deployment.",
  );
  process.exit(1);
});
