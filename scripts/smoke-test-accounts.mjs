#!/usr/bin/env node
/**
 * Signs in each canonical test account and reads profiles.role (RLS applies).
 * Loads `.env.local` / `.env` like seed-test-accounts.mjs.
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvFiles() {
  for (const name of [".env.local", ".env"]) {
    const filePath = path.join(process.cwd(), name);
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

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
const ANON_KEY = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();
const PASSWORD = process.env.SMOKE_TEST_PASSWORD || process.env.SEED_TEST_PASSWORD;

if (!SUPABASE_URL) {
  console.error("[smoke] SUPABASE_URL or VITE_SUPABASE_URL is required (refusing to default to production).");
  process.exit(1);
}
if (!ANON_KEY) {
  console.error("[smoke] SUPABASE_ANON_KEY or VITE_SUPABASE_ANON_KEY is required.");
  process.exit(1);
}
if (!PASSWORD) {
  console.error("[smoke] SMOKE_TEST_PASSWORD or SEED_TEST_PASSWORD is required.");
  process.exit(1);
}

const ACCOUNTS = [
  { email: "test@user.com",        expected: "user" },
  { email: "test@agents.com",      expected: "agent" },
  { email: "test@consultant.com", expected: "consultant" },
  { email: "test@superadmin.com",  expected: "admin", superAdmin: true },
  { email: "test@admin.com",       expected: "admin" },
];

console.log(`[smoke] ${SUPABASE_URL}`);

for (const acct of ACCOUNTS) {
  const sb = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.signInWithPassword({ email: acct.email, password: PASSWORD });
  if (error) {
    console.log(`  ❌ ${acct.email.padEnd(26)} sign-in failed: ${error.message}`);
    continue;
  }
  const userId = data.user.id;
  const { data: profile, error: pErr } = await sb
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  const flag = acct.superAdmin ? " (super admin)" : "";
  const roleStr =
    pErr != null ? `(profiles error: ${pErr.message})` : profile?.role ?? "(no profile row)";
  const ok = !pErr && profile?.role === acct.expected;
  const icon = ok ? "✅" : "❌";
  console.log(`  ${icon} ${acct.email.padEnd(26)} signed in, role=${roleStr}${flag}`);
  await sb.auth.signOut();
}
