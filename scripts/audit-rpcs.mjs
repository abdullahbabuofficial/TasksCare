// One-off audit helper used by the May 2026 frontend/API audit.
// Cross-references each RPC mentioned in docs/TASKSCARE_FRONTEND_API_AUDIT_2026-05-07.md §4.1
// against `create or replace function …` definitions in supabase/migrations/.
//
// Run: node scripts/audit-rpcs.mjs
//
// Safe to delete once the audit doc is closed; left in repo so the verification
// is reproducible from a clean checkout.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = "supabase/migrations";
const files = readdirSync(dir).filter((f) => f.endsWith(".sql"));

const rpcs = [
  "request_withdrawal_atomic",
  "approve_deposit_atomic",
  "approve_withdrawal_atomic",
  "reject_withdrawal_atomic",
  "referral_network",
  "public_leaderboard",
  "admin_daily_stats",
  "admin_audit_logs",
  "user_current_streak",
  "support_remove_message_attachment",
  "create_support_ticket",
  "support_analytics_summary",
  "support_analytics_consultants",
  "upsert_push_token",
  "delete_my_push_tokens",
  "archive_task",
  "approve_task_publish",
  "reject_task_review",
  "submit_task_proof_atomic",
  "approve_submission",
  "agent_approve_submission",
  "agent_reject_submission",
  "admin_update_user_access",
  "adjust_wallet_admin",
  "broadcast_notification",
  "claim_event_prize",
  "approve_event_claim",
  "reject_event_claim",
  "mark_event_claim_shipped",
  "request_kyc_review",
  "request_account_deletion",
  "list_my_sessions",
  "revoke_my_session",
  "create_task_atomic",
  "submit_contact_message",
  // Stream D additions
  "admin_overview_stats",
  "admin_daily_volume",
  "withdrawal_risk_score",
  "kyc_risk_score",
  "increment_announcement_view",
  "increment_announcement_dismissal",
  "admin_set_super_admin_email",
  // Wave-1 security & integrity RPC additions
  "request_deposit_atomic",
  "reject_deposit_atomic",
  "admin_reject_submission",
  "admin_flag_submission",
  "admin_approve_agent_upgrade",
  "admin_reject_agent_upgrade",
  "admin_review_kyc",
  "list_available_tasks_for_worker",
  "withdrawal_risk_scores",
  "kyc_risk_scores",
];

const found = Object.create(null);
for (const f of files) {
  const txt = readFileSync(join(dir, f), "utf8");
  for (const rpc of rpcs) {
    const re = new RegExp(
      String.raw`create\s+or\s+replace\s+function\s+(?:public\.)?` + rpc + String.raw`\b`,
      "i",
    );
    if (re.test(txt)) (found[rpc] ||= []).push(f);
  }
}

const missing = rpcs.filter((r) => !found[r]);
console.log("Total RPCs:", rpcs.length);
console.log("Found:", Object.keys(found).length);
console.log("Missing:", missing.length, missing);
console.log("---");
for (const rpc of rpcs) {
  console.log(rpc.padEnd(40), found[rpc] ? found[rpc].join(", ") : "MISSING");
}

if (missing.length > 0) process.exit(2);
