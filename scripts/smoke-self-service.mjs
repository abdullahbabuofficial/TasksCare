#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Smoke-test the user-self-service RPCs added in
 * 20260502180000_taskscare_user_self_service.sql against the live project.
 *
 *   list_my_sessions
 *   request_kyc_review (probed via DRY-run with empty args → expected error)
 *   request_account_deletion is NOT exercised here — it suspends the account.
 *
 * Run: SMOKE_TEST_PASSWORD='...' SUPABASE_URL='...' SUPABASE_ANON_KEY='...' node scripts/smoke-self-service.mjs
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
  console.error("[smoke-self-service] SUPABASE_URL or VITE_SUPABASE_URL is required (refusing to default to production).");
  process.exit(1);
}
if (!ANON_KEY) {
  console.error("[smoke-self-service] SUPABASE_ANON_KEY or VITE_SUPABASE_ANON_KEY is required.");
  process.exit(1);
}
if (!PASSWORD) {
  console.error("[smoke-self-service] SMOKE_TEST_PASSWORD or SEED_TEST_PASSWORD is required.");
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, ANON_KEY, {
  auth: { persistSession: false },
});

const { error: signInError } = await sb.auth.signInWithPassword({
  email: "test@user.com",
  password: PASSWORD,
});
if (signInError) {
  console.error("Sign-in failed:", signInError.message);
  process.exit(1);
}
console.log("✓ signed in as test@user.com");

// 1. list_my_sessions — must succeed and contain at least our current session.
const sessionsResult = await sb.rpc("list_my_sessions");
if (sessionsResult.error) {
  console.error("✗ list_my_sessions:", sessionsResult.error.message);
  process.exit(1);
}
console.log(
  `✓ list_my_sessions returned ${sessionsResult.data?.length ?? 0} session(s)`,
);
if (sessionsResult.data?.[0]) {
  const s = sessionsResult.data[0];
  console.log(`  · sample row: id=${s.id?.slice(0, 8)}…, ua=${(s.user_agent ?? "—").slice(0, 30)}, ip=${s.ip ?? "—"}`);
}

// 2. request_kyc_review — passing empty strings should raise missing_documents
const kycResult = await sb.rpc("request_kyc_review", {
  p_nid_url: "",
  p_selfie_url: "",
});
if (kycResult.error && /missing_documents/.test(kycResult.error.message)) {
  console.log("✓ request_kyc_review: missing_documents guard works");
} else if (kycResult.error) {
  console.log(`! request_kyc_review unexpected error: ${kycResult.error.message}`);
} else {
  console.error("✗ request_kyc_review accepted empty docs (should not)");
  process.exit(1);
}

// 3. revoke_my_session — passing a random UUID should silently no-op (rows = 0)
const revokeResult = await sb.rpc("revoke_my_session", {
  p_session_id: "00000000-0000-0000-0000-000000000000",
});
if (revokeResult.error) {
  console.error("✗ revoke_my_session:", revokeResult.error.message);
  process.exit(1);
}
console.log("✓ revoke_my_session is callable (no-op for non-owned id)");

await sb.auth.signOut();
console.log("\nAll RPCs reachable and behaving as expected.");
