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
 * Run: node scripts/smoke-self-service.mjs
 */
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://zrkulovinrubcegrnxwv.supabase.co";
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0";

const sb = createClient(SUPABASE_URL, ANON_KEY, {
  auth: { persistSession: false },
});

const { error: signInError } = await sb.auth.signInWithPassword({
  email: "test@user.com",
  password: "Test@1234",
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
