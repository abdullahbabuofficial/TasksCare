/**
 * mutationApi.ts — All Supabase write operations for TasksCare.
 *
 * Every function here performs a real database mutation. Callers should
 * catch errors and show appropriate UI feedback.
 */
import { getSupabaseBrowserClient } from "./supabaseClient";
import type { Submission, Task, Transaction } from "@/lib/models";
import { mapSubmissionRow, mapTaskRow, mapTransactionRow, type SubmissionRow, type TaskRow, type TransactionRow } from "./mappers";
import { edgeAuthUrl } from "@/lib/supabase/config";

/** FCM device token for mobile push (see upsert_push_token migration). */
export async function upsertPushTokenRemote(fcmToken: string, platform: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("upsert_push_token", {
    p_fcm_token: fcmToken,
    p_platform: platform,
  });
  if (error) throw new Error(error.message);
}

export async function deleteMyPushTokensRemote(): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("delete_my_push_tokens");
  if (error) throw new Error(error.message);
}

export async function logAdminExportRemote(
  exportName: string,
  rowCount: number,
  details: Record<string, unknown> = {},
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const actorId = session.session?.user?.id;
  if (!actorId) return;

  const { error } = await sb.from("audit_log").insert({
    actor_id: actorId,
    action: "admin_export",
    target_table: "export",
    details: {
      exportName,
      rowCount,
      format: "csv",
      ...details,
    },
  });

  if (error) {
    console.warn("[mutationApi] admin export audit failed:", error.message);
  }
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export interface CreateTaskPayload {
  title: string;
  type: string;
  description: string;
  reward_usd: number;
  difficulty: string;
  slots_available: number;
  total_slots: number;
  requirements: string[];
  expires_at: string | null;
}

export async function createTaskRemote(payload: CreateTaskPayload): Promise<Task> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data: profile, error: profileError } = await sb
    .from("profiles")
    .select("status, tasks_disabled")
    .eq("id", userId)
    .single();
  if (profileError) throw new Error(profileError.message);
  if (profile?.status === "suspended") throw new Error("Your account is suspended.");
  if (profile?.tasks_disabled) throw new Error("Task picking is disabled for this account.");

  const { data, error } = await sb
    .from("tasks")
    .insert([{ ...payload, created_by: userId, status: "available" }])
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapTaskRow(data as TaskRow);
}

export async function updateTaskStatusRemote(
  taskId: string,
  status: "available" | "paused" | "expired",
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("tasks")
    .update({ status })
    .eq("id", taskId);
  if (error) throw new Error(error.message);
}

export async function deleteTaskRemote(taskId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.from("tasks").delete().eq("id", taskId);
  if (error) throw new Error(error.message);
}

/**
 * Soft-close a task by flipping it to `expired`. Refunds the unspent campaign
 * budget (slots_available × reward_usd) for agent creators. Allowed for the
 * task creator or any admin.
 */
export async function archiveTaskRemote(taskId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("archive_task", { p_task_id: taskId });
  if (error) throw new Error(error.message);
}

/**
 * Admin-only: publish a `pending_review` task. Calls the
 * `approve_task_publish(p_task_id)` RPC which validates state and audit-logs.
 */
export async function approveTaskPublishRemote(taskId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("approve_task_publish", { p_task_id: taskId });
  if (error) throw new Error(error.message);
}

/**
 * Admin-only: reject a `pending_review` task. Refunds the agent's reserved
 * campaign budget and audit-logs the reason.
 */
export async function rejectTaskReviewRemote(taskId: string, reason: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("reject_task_review", {
    p_task_id: taskId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

export interface EditTaskPayload {
  title?: string;
  description?: string;
  /**
   * Reward is editable only while no submissions exist on the task.
   * The `guard_task_updates` trigger rejects changes after the first submission
   * arrives so accounting stays consistent for everyone in flight.
   */
  reward_usd?: number;
  requirements?: string[];
}

const ALLOWED_EDIT_TASK_FIELDS: ReadonlyArray<keyof EditTaskPayload> = [
  "title",
  "description",
  "reward_usd",
  "requirements",
];

export async function editTaskRemote(taskId: string, payload: EditTaskPayload): Promise<Task> {
  const sb = getSupabaseBrowserClient();
  // Whitelist the keys that get sent to PostgREST — other columns (created_by,
  // status, total_slots, slots_available) are protected by the guard trigger
  // and the agents UI must not be able to bypass that by passing extra fields.
  const safe: Record<string, unknown> = {};
  for (const key of ALLOWED_EDIT_TASK_FIELDS) {
    const value = payload[key];
    if (value !== undefined) {
      safe[key] = value;
    }
  }
  if (Object.keys(safe).length === 0) {
    throw new Error("No editable fields provided");
  }

  const { data, error } = await sb
    .from("tasks")
    .update(safe)
    .eq("id", taskId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return mapTaskRow(data as TaskRow);
}

// ---------------------------------------------------------------------------
// Submissions
// ---------------------------------------------------------------------------

export interface SubmitTaskPayload {
  task_id: string;
  proof_url?: string;
  note?: string;
}

/**
 * Insert a pending task submission via the server-side `submit_task_proof_atomic` RPC.
 * The reward is sourced from the task row server-side; clients can no longer choose it.
 */
export async function submitTaskSubmissionRemote(payload: SubmitTaskPayload): Promise<Submission> {
  const sb = getSupabaseBrowserClient();

  const { data: subId, error: rpcError } = await sb.rpc("submit_task_proof_atomic", {
    p_task_id: payload.task_id,
    p_proof_url: payload.proof_url ?? null,
    p_note: payload.note ?? null,
  });
  if (rpcError) throw new Error(rpcError.message);

  const { data, error } = await sb
    .from("task_submissions")
    .select("*")
    .eq("id", subId as string)
    .single();
  if (error) throw new Error(error.message);
  return mapSubmissionRow(data as SubmissionRow);
}

/**
 * Admin-only approval. Calls the canonical `approve_submission(p_submission_id, p_admin_id)` RPC,
 * which credits the worker, debits the task creator (when creator is an agent), decrements the
 * remaining task slots, pays referral commissions, and audit-logs the action atomically.
 */
export async function approveSubmissionRemote(submissionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("approve_submission", { p_submission_id: submissionId });
  if (error) throw new Error(error.message);
}

/**
 * Admin-only rejection. Allowed to perform a direct UPDATE because of the
 * `submissions_update_admin` policy on `task_submissions`.
 */
export async function rejectSubmissionRemote(
  submissionId: string,
  reason: string,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("task_submissions")
    .update({
      status: "rejected",
      rejection_reason: reason,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", submissionId);
  if (error) throw new Error(error.message);
}

/**
 * Agent-scoped approval. Only the task creator may call this; the RPC enforces ownership,
 * does the same atomic money flow as the admin path, and writes an audit log row.
 */
export async function agentApproveSubmissionRemote(submissionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("agent_approve_submission", { p_submission_id: submissionId });
  if (error) throw new Error(error.message);
}

/**
 * Agent-scoped rejection. The RPC enforces task ownership and writes an audit log row.
 */
export async function agentRejectSubmissionRemote(
  submissionId: string,
  reason: string,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("agent_reject_submission", {
    p_submission_id: submissionId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

export async function flagSubmissionRemote(submissionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("task_submissions")
    .update({ status: "flagged" })
    .eq("id", submissionId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Withdrawals
// ---------------------------------------------------------------------------

export interface WithdrawalPayload {
  amount_usd: number;
  method: string;
  account_number: string;
  account_name: string;
  note?: string;
}

// Removed: insecure non-atomic withdrawal/deposit helpers. All callers now use
// the atomic versions in `src/lib/api/safeFinancialApi.ts`, which call the
// SECURITY DEFINER RPCs (`request_withdrawal_atomic`, `approve_withdrawal_atomic`,
// `reject_withdrawal_atomic`, `approve_deposit_atomic`).

// ---------------------------------------------------------------------------
// Deposits
// ---------------------------------------------------------------------------

export interface DepositPayload {
  amount_usd: number;
  method: string;
  transaction_id: string;
  proof_url?: string;
}

export async function submitDepositRemote(payload: DepositPayload): Promise<Transaction> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data, error } = await sb
    .from("transactions")
    .insert([
      {
        user_id: userId,
        type: "deposit",
        amount_usd: payload.amount_usd,
        status: "pending",
        description: `Deposit via ${payload.method}`,
        meta: {
          method: payload.method,
          transaction_id: payload.transaction_id,
          proof_url: payload.proof_url,
        },
      },
    ])
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapTransactionRow(data as TransactionRow);
}

export async function rejectDepositRemote(transactionId: string, reason: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("transactions")
    .update({
      status: "rejected",
      rejection_reason: reason,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", transactionId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// KYC
// ---------------------------------------------------------------------------

export async function approveKYCRemote(userId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("profiles")
    .update({ kyc_status: "approved" })
    .eq("id", userId);
  if (error) throw new Error(error.message);
}

export async function rejectKYCRemote(userId: string, reason: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("profiles")
    .update({ kyc_status: "rejected", kyc_rejection_reason: reason })
    .eq("id", userId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// User / Profile management
// ---------------------------------------------------------------------------

export async function banUserRemote(userId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_update_user_access", {
    p_user_id: userId,
    p_status: "suspended",
    p_withdrawals_disabled: null,
    p_tasks_disabled: null,
    p_note: "Suspended by admin",
  });
  if (error) throw new Error(error.message);
}

export async function unbanUserRemote(userId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_update_user_access", {
    p_user_id: userId,
    p_status: "active",
    p_withdrawals_disabled: null,
    p_tasks_disabled: null,
    p_note: null,
  });
  if (error) throw new Error(error.message);
}

export interface UserAccessControlsPayload {
  status?: "active" | "suspended";
  withdrawalsDisabled?: boolean;
  tasksDisabled?: boolean;
  note?: string;
}

export async function updateUserAccessControlsRemote(
  userId: string,
  payload: UserAccessControlsPayload,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_update_user_access", {
    p_user_id: userId,
    p_status: payload.status ?? null,
    p_withdrawals_disabled: payload.withdrawalsDisabled ?? null,
    p_tasks_disabled: payload.tasksDisabled ?? null,
    p_note: payload.note ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function adminResetPasswordRemote(
  targetEmail: string,
  newPassword: string,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: sessionData } = await sb.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) {
    throw new Error("Not authenticated");
  }

  const response = await fetch(edgeAuthUrl("/auth/admin-reset-password"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      targetEmail: targetEmail.trim(),
      newPassword,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || "Failed to reset password");
  }
}

export interface UpdateProfilePayload {
  full_name?: string;
  phone?: string;
  website?: string;
  address?: string;
  description?: string;
  /**
   * Partial patch for the `profiles.platform_settings` JSONB column. Keys in
   * this object are merged on top of the existing settings — keys not listed
   * here are preserved. Pass `null` for a key to delete it.
   */
  platform_settings?: Record<string, boolean | string | number | null | object>;
  /** Public URL from Storage `avatars` bucket, or null to clear */
  avatar_url?: string | null;
}

/**
 * Update the current user's profile. When `platform_settings` is supplied the
 * JSONB column is read-merge-written so that a partial save (e.g. just
 * updating bKash) does not wipe out other previously saved keys (bank,
 * notifications, privacy). Without this merge the entire JSONB value would be
 * replaced on every PATCH — confirmed data-loss bug observed in production.
 */
export async function updateProfileRemote(payload: UpdateProfilePayload): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  let merged: Record<string, unknown> | undefined;
  if (payload.platform_settings) {
    const { data: current, error: readError } = await sb
      .from("profiles")
      .select("platform_settings")
      .eq("id", userId)
      .single();
    if (readError) throw new Error(readError.message);
    const existing = (current?.platform_settings ?? {}) as Record<string, unknown>;
    merged = { ...existing };
    for (const [key, value] of Object.entries(payload.platform_settings)) {
      if (value === null) delete merged[key];
      else merged[key] = value;
    }
  }

  const dbPayload: Record<string, unknown> = { ...payload };
  if (merged) dbPayload.platform_settings = merged;

  const { error } = await sb.from("profiles").update(dbPayload).eq("id", userId);
  if (error) throw new Error(error.message);
}

const AVATAR_STORAGE_BUCKET = "avatars";
const AVATAR_OBJECT_PATH = "avatar";
const PROOF_STORAGE_SUBDIR = "proofs";

function assertProofImageFile(file: File): void {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file (JPEG, PNG, GIF, or WebP).");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Screenshot must be 10MB or smaller.");
  }
}

/**
 * Upload proof image to the `avatars/{userId}/proofs/...` path and insert a pending submission
 * via the server-side `submit_task_proof_atomic` RPC. The reward is sourced from the parent task
 * server-side; the second `_rewardUsd` parameter is accepted for backwards compatibility but
 * ignored. If the RPC is missing on the deployed database the legacy direct-insert path is
 * used as a fallback.
 */
export async function submitTaskProofRemote(
  taskId: string,
  _rewardUsd: number,
  file: File,
  note: string,
): Promise<void> {
  assertProofImageFile(file);
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const extRaw = (file.name.split(".").pop() || "jpg").toLowerCase();
  const ext = /^[a-z0-9]+$/.test(extRaw) ? extRaw : "jpg";
  const objectName = `${taskId}_${Date.now()}.${ext}`;
  const path = `${userId}/${PROOF_STORAGE_SUBDIR}/${objectName}`;

  const { error: uploadError } = await sb.storage.from(AVATAR_STORAGE_BUCKET).upload(path, file, {
    upsert: false,
    cacheControl: "3600",
    contentType: file.type || "image/jpeg",
  });
  if (uploadError) throw new Error(uploadError.message);

  const { data: pub } = sb.storage.from(AVATAR_STORAGE_BUCKET).getPublicUrl(path);
  const proofUrl = pub.publicUrl;
  const trimmedNote = note.trim() || null;

  const { error: rpcError } = await sb.rpc("submit_task_proof_atomic", {
    p_task_id: taskId,
    p_proof_url: proofUrl,
    p_note: trimmedNote,
  });

  if (!rpcError) {
    return;
  }

  // Only fall back when the RPC literally does not exist on the deployed database.
  if (!/function .* does not exist/i.test(rpcError.message)) {
    await sb.storage.from(AVATAR_STORAGE_BUCKET).remove([path]).catch(() => undefined);
    throw new Error(rpcError.message);
  }

  // Legacy fallback: direct insert. Server-side RLS still enforces active+tasks-enabled,
  // and the partial unique index prevents duplicate pending submissions.
  const { data: task, error: taskError } = await sb
    .from("tasks")
    .select("reward_usd, status, slots_available, expires_at, created_by")
    .eq("id", taskId)
    .single();
  if (taskError) {
    await sb.storage.from(AVATAR_STORAGE_BUCKET).remove([path]).catch(() => undefined);
    throw new Error(taskError.message);
  }
  if (!task) {
    await sb.storage.from(AVATAR_STORAGE_BUCKET).remove([path]).catch(() => undefined);
    throw new Error("Task not found");
  }
  if (task.created_by === userId) {
    await sb.storage.from(AVATAR_STORAGE_BUCKET).remove([path]).catch(() => undefined);
    throw new Error("Task creators cannot submit on their own task");
  }
  if (task.status !== "available") {
    await sb.storage.from(AVATAR_STORAGE_BUCKET).remove([path]).catch(() => undefined);
    throw new Error("Task is not accepting submissions");
  }
  if ((task.slots_available ?? 0) <= 0) {
    await sb.storage.from(AVATAR_STORAGE_BUCKET).remove([path]).catch(() => undefined);
    throw new Error("Task has no remaining slots");
  }
  if (task.expires_at && new Date(task.expires_at).getTime() < Date.now()) {
    await sb.storage.from(AVATAR_STORAGE_BUCKET).remove([path]).catch(() => undefined);
    throw new Error("Task has expired");
  }

  const { error: insError } = await sb.from("task_submissions").insert({
    task_id: taskId,
    user_id: userId,
    proof_url: proofUrl,
    note: trimmedNote,
    reward_usd: Number(task.reward_usd),
    status: "pending",
  });
  if (insError) {
    await sb.storage.from(AVATAR_STORAGE_BUCKET).remove([path]).catch(() => undefined);
    throw new Error(insError.message);
  }
}

function assertImageFile(file: File): void {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file (JPEG, PNG, GIF, or WebP).");
  }
  if (file.size > 2 * 1024 * 1024) {
    throw new Error("Image must be 2MB or smaller.");
  }
}

/** Upload to `avatars/{userId}/avatar`, set profiles.avatar_url to public URL. */
export async function uploadAvatarAndUpdateProfile(file: File): Promise<string> {
  assertImageFile(file);
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const path = `${userId}/${AVATAR_OBJECT_PATH}`;
  const contentType = file.type || "image/jpeg";

  const { error: uploadError } = await sb.storage.from(AVATAR_STORAGE_BUCKET).upload(path, file, {
    upsert: true,
    cacheControl: "3600",
    contentType,
  });
  if (uploadError) throw new Error(uploadError.message);

  const { data: pub } = sb.storage.from(AVATAR_STORAGE_BUCKET).getPublicUrl(path);
  const publicUrl = pub.publicUrl;

  const { error: updError } = await sb.from("profiles").update({ avatar_url: publicUrl }).eq("id", userId);
  if (updError) throw new Error(updError.message);

  return publicUrl;
}

/** Remove stored avatar files for this user and clear profiles.avatar_url. */
export async function removeAvatarRemote(): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data: files } = await sb.storage.from(AVATAR_STORAGE_BUCKET).list(userId);
  const paths = (files ?? []).map((f) => `${userId}/${f.name}`);
  if (paths.length > 0) {
    const { error: rmErr } = await sb.storage.from(AVATAR_STORAGE_BUCKET).remove(paths);
    if (rmErr) throw new Error(rmErr.message);
  }

  const { error } = await sb.from("profiles").update({ avatar_url: null }).eq("id", userId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function markNotificationReadRemote(id: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.from("notifications").update({ read: true }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function markAllNotificationsReadRemote(): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");
  const { error } = await sb.from("notifications").update({ read: true }).eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function deleteNotificationRemote(id: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.from("notifications").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function clearAllNotificationsRemote(): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");
  const { error } = await sb.from("notifications").delete().eq("user_id", userId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Platform settings (referral commissions, etc.)
// ---------------------------------------------------------------------------

export interface ReferralCommissionSettings {
  level1_pct: number;
  level2_pct: number;
  level3_pct: number;
  referral_enabled?: boolean;
  level2_enabled?: boolean;
  level3_enabled?: boolean;
  fraud_detection?: boolean;
}

export async function saveReferralCommissionSettings(
  settings: ReferralCommissionSettings,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const rows: Array<{ key: string; value: string }> = [
    { key: "referral_level1_pct", value: String(settings.level1_pct) },
    { key: "referral_level2_pct", value: String(settings.level2_pct) },
    { key: "referral_level3_pct", value: String(settings.level3_pct) },
  ];
  if (settings.referral_enabled !== undefined)
    rows.push({ key: "referral_enabled",    value: String(settings.referral_enabled) });
  if (settings.level2_enabled !== undefined)
    rows.push({ key: "referral_level2_enabled", value: String(settings.level2_enabled) });
  if (settings.level3_enabled !== undefined)
    rows.push({ key: "referral_level3_enabled", value: String(settings.level3_enabled) });
  if (settings.fraud_detection !== undefined)
    rows.push({ key: "referral_fraud_detection", value: String(settings.fraud_detection) });

  const { error } = await sb
    .from("platform_settings")
    .upsert(rows, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

export async function loadReferralCommissionSettings(): Promise<ReferralCommissionSettings> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("platform_settings")
    .select("key, value")
    .in("key", [
      "referral_level1_pct", "referral_level2_pct", "referral_level3_pct",
      "referral_enabled", "referral_level2_enabled", "referral_level3_enabled",
      "referral_fraud_detection",
    ]);

  if (error || !data) {
    return { level1_pct: 20, level2_pct: 5, level3_pct: 2,
             referral_enabled: true, level2_enabled: true, level3_enabled: true, fraud_detection: true };
  }

  const map = Object.fromEntries(data.map((r: { key: string; value: string }) => [r.key, r.value]));
  return {
    level1_pct: Number(map["referral_level1_pct"] ?? 20),
    level2_pct: Number(map["referral_level2_pct"] ?? 5),
    level3_pct: Number(map["referral_level3_pct"] ?? 2),
    referral_enabled:    map["referral_enabled"]         !== "false",
    level2_enabled:      map["referral_level2_enabled"]  !== "false",
    level3_enabled:      map["referral_level3_enabled"]  !== "false",
    fraud_detection:     map["referral_fraud_detection"] !== "false",
  };
}

// ---------------------------------------------------------------------------
// Fetch helpers re-exported for convenience (avoids double-import in components)
// ---------------------------------------------------------------------------

export async function fetchSubmissionsForAgent(agentId: string): Promise<Submission[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("task_submissions")
    .select("*, tasks!inner(created_by, title)")
    .eq("tasks.created_by", agentId)
    .order("submitted_at", { ascending: false });

  if (error) return [];
  return (data as SubmissionRow[]).map(mapSubmissionRow);
}

export async function fetchSubmissionsForAdmin(): Promise<Submission[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("task_submissions")
    .select("*")
    .order("submitted_at", { ascending: false });

  if (error) return [];
  return (data as SubmissionRow[]).map(mapSubmissionRow);
}

export async function fetchKYCApplications() {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("profiles")
    .select("id, full_name, email, role, kyc_status, kyc_nid_url, kyc_selfie_url, created_at")
    .in("role", ["user", "agent"])
    .in("kyc_status", ["pending", "rejected"])
    .order("created_at", { ascending: false });

  if (error) return [];
  return data ?? [];
}

export async function fetchWithdrawalsForAdmin() {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("transactions")
    .select("*")
    .eq("type", "withdrawal")
    .order("created_at", { ascending: false });

  if (error) return [];
  return (data as TransactionRow[]).map(mapTransactionRow);
}

export async function fetchDepositsForAdmin() {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("transactions")
    .select("*")
    .eq("type", "deposit")
    .order("created_at", { ascending: false });

  if (error) return [];
  return (data as TransactionRow[]).map(mapTransactionRow);
}

export async function fetchFlaggedSubmissions(): Promise<Submission[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("task_submissions")
    .select("*")
    .in("status", ["flagged"])
    .order("submitted_at", { ascending: false });

  if (error) return [];
  return (data as SubmissionRow[]).map(mapSubmissionRow);
}

// ---------------------------------------------------------------------------
// Announcements (admin CRUD)
// ---------------------------------------------------------------------------

export interface AnnouncementPayload {
  title: string;
  body: string;
  type: "info" | "warning" | "success" | "promotion";
  active?: boolean;
  expires_at?: string | null;
  data?: Record<string, unknown>;
}

export async function createAnnouncementRemote(payload: AnnouncementPayload): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { error } = await sb.from("announcements").insert([
    {
      title: payload.title,
      body: payload.body,
      type: payload.type,
      active: payload.active ?? true,
      expires_at: payload.expires_at ?? null,
      data: payload.data ?? {},
      created_by: userId,
    },
  ]);
  if (error) throw new Error(error.message);
}

export async function updateAnnouncementRemote(
  id: string,
  payload: Partial<AnnouncementPayload>,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.from("announcements").update(payload).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteAnnouncementRemote(id: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.from("announcements").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export interface AnnouncementRow {
  id: string;
  title: string;
  body: string;
  type: string;
  active: boolean;
  created_by: string | null;
  created_at: string;
  expires_at: string | null;
  data: Record<string, unknown> | null;
}

export async function fetchAllAnnouncementsRemote(): Promise<AnnouncementRow[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return [];
  return (data ?? []) as AnnouncementRow[];
}

// ---------------------------------------------------------------------------
// Admin wallet adjustment
// ---------------------------------------------------------------------------

export interface WalletAdjustmentResult {
  txId: string;
}

export async function adjustWalletRemote(
  userId: string,
  type: "credit" | "debit",
  amountUsd: number,
  reason: string,
  note?: string,
): Promise<WalletAdjustmentResult> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("adjust_wallet_admin", {
    p_user_id:  userId,
    p_type:     type,
    p_amount:   amountUsd,
    p_reason:   reason,
    p_note:     note ?? "",
  });
  if (error) throw new Error(error.message);
  return { txId: data as string };
}

// ---------------------------------------------------------------------------
// Broadcast notifications (admin)
// ---------------------------------------------------------------------------

export async function broadcastNotificationRemote(
  title: string,
  body: string,
  nType: string = "announcement",
  targetRole: "all" | "user" | "agent" = "all",
  extraData?: Record<string, unknown>,
): Promise<number> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("broadcast_notification", {
    p_title:       title,
    p_body:        body,
    p_n_type:      nType,
    p_target_role: targetRole,
    p_data:        extraData ?? {},
  });
  if (error) throw new Error(error.message);
  return typeof data === "number" ? data : 0;
}

export interface AdminBroadcastPayload {
  title: string;
  message: string;
  channels: Array<"push" | "email" | "sms" | "in-app">;
  target: "all" | "users" | "agents" | "active" | "kyc-pending";
  nType?: string;
  data?: Record<string, unknown>;
}

export interface AdminBroadcastResult {
  recipientCount: number;
  inAppSent: number;
  emailDelivered: number;
  emailFailed: number;
  skippedChannels: string[];
}

export async function sendAdminBroadcastRemote(payload: AdminBroadcastPayload): Promise<AdminBroadcastResult> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const accessToken = session.session?.access_token;

  if (!accessToken) {
    throw new Error("Not authenticated");
  }

  const response = await fetch(edgeAuthUrl("/admin/broadcast"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || "Broadcast failed");
  }

  return {
    recipientCount: Number(data.recipientCount ?? 0),
    inAppSent: Number(data.inAppSent ?? 0),
    emailDelivered: Number(data.emailDelivered ?? 0),
    emailFailed: Number(data.emailFailed ?? 0),
    skippedChannels: Array.isArray(data.skippedChannels) ? data.skippedChannels.map(String) : [],
  };
}

// ---------------------------------------------------------------------------
// Super Admin system operations
// ---------------------------------------------------------------------------

export interface SuperAdminHealthCheck {
  name: string;
  status: "ok" | "warning" | "error";
  count?: number;
  message: string;
}

export interface SuperAdminSystemHealth {
  status: "ok" | "warning" | "error";
  server: {
    edgeSlug: string;
    region: string;
    deploymentId: string;
    executionId: string | null;
    projectRef: string | null;
    supabaseHost: string | null;
    serverTime: string;
    latencyMs: number;
  };
  database: {
    checks: SuperAdminHealthCheck[];
    metrics: {
      activeUsers: number;
      agents: number;
      admins: number;
      pendingKyc: number;
      pendingWithdrawals: number;
      pendingDeposits: number;
    };
  };
  secrets: {
    managementConfigured: boolean;
    criticalMissing: string[];
    configured: SecretRegistryItem[];
  };
}

export interface SecretRegistryItem {
  name: string;
  label: string;
  category: string;
  configured: boolean;
  managed: boolean;
}

export interface SecretRegistry {
  managementConfigured: boolean;
  projectRef: string | null;
  listSource: "management-api" | "runtime-known";
  listWarning: string | null;
  definitions: SecretRegistryItem[];
  custom: SecretRegistryItem[];
  reservedPrefixes: string[];
}

async function fetchSuperAdminEdge<T>(path: string, init?: RequestInit): Promise<T> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const accessToken = session.session?.access_token;

  if (!accessToken) {
    throw new Error("Not authenticated");
  }

  const response = await fetch(edgeAuthUrl(path), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || "Super Admin request failed");
  }
  return data as T;
}

export async function fetchSuperAdminSystemHealthRemote(): Promise<SuperAdminSystemHealth> {
  return fetchSuperAdminEdge<SuperAdminSystemHealth>("/admin/system-health");
}

export async function fetchSecretRegistryRemote(): Promise<SecretRegistry> {
  return fetchSuperAdminEdge<SecretRegistry>("/admin/secret-registry");
}

export async function rotateEdgeSecretRemote(name: string, value: string): Promise<SecretRegistryItem> {
  const data = await fetchSuperAdminEdge<{ secret: SecretRegistryItem }>("/admin/secrets/rotate", {
    method: "POST",
    body: JSON.stringify({ name, value }),
  });
  return data.secret;
}

// ---------------------------------------------------------------------------
// Wallet adjustment history (admin)
// ---------------------------------------------------------------------------

export interface AdjustmentHistoryRow {
  id: string;
  userId: string;
  amountUsd: number;
  type: "credit" | "debit";
  reason: string;
  note: string;
  createdAt: string;
  adminId: string | null;
}

export async function fetchWalletAdjustmentsRemote(): Promise<AdjustmentHistoryRow[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("transactions")
    .select("id, user_id, amount_usd, meta, description, created_at")
    .eq("type", "adjustment")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) return [];
  return (data ?? []).map((row: Record<string, unknown>) => {
    const meta = (row.meta as Record<string, unknown>) ?? {};
    return {
      id:        row.id as string,
      userId:    row.user_id as string,
      amountUsd: Number(row.amount_usd),
      type:      (meta.adjust_type as "credit" | "debit") ?? "credit",
      reason:    (row.description as string) ?? "",
      note:      (meta.note as string) ?? "",
      createdAt: row.created_at as string,
      adminId:   (meta.admin_id as string | null) ?? null,
    };
  });
}

// ---------------------------------------------------------------------------
// Storage uploads
// ---------------------------------------------------------------------------

/**
 * Uploads a base64 data-URL image to Supabase Storage and returns the public URL.
 * Falls back gracefully by returning the data URL if storage upload fails (e.g. bucket not created).
 */
export async function uploadImageToStorage(
  bucket: string,
  path: string,
  dataUrl: string,
): Promise<string> {
  const sb = getSupabaseBrowserClient();

  // Convert base64 data URL to Blob
  const [meta, base64] = dataUrl.split(",");
  const mimeMatch = meta.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime });

  const { error } = await sb.storage.from(bucket).upload(path, blob, {
    contentType: mime,
    upsert: true,
  });

  if (error) {
    // Return the data URL as fallback so UX is not blocked
    console.warn("[storage] upload failed:", error.message);
    return dataUrl;
  }

  const { data } = sb.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

// ---------------------------------------------------------------------------
// Generic platform settings (admin)
// ---------------------------------------------------------------------------

export type PlatformSettingsMap = Record<string, string>;

export async function savePlatformSettingsMap(settings: PlatformSettingsMap): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const rows = Object.entries(settings).map(([key, value]) => ({ key, value }));
  const { error } = await sb.from("platform_settings").upsert(rows, { onConflict: "key" });
  if (error) throw new Error(error.message);
}

export async function loadPlatformSettingsMap(keys: string[]): Promise<PlatformSettingsMap> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.from("platform_settings").select("key, value").in("key", keys);
  if (error || !data) return {};
  return Object.fromEntries((data as { key: string; value: string }[]).map((r) => [r.key, r.value]));
}

// ---------------------------------------------------------------------------
// Agent upgrade requests
// ---------------------------------------------------------------------------

export interface AgentUpgradePayload {
  business_name: string;
  contact_number: string;
  email: string;
  address?: string;
  description?: string;
  kyc_document_url?: string;
}

export async function submitAgentUpgradeRemote(payload: AgentUpgradePayload): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { error } = await sb.from("agent_upgrade_requests").insert({
    user_id: userId,
    business_name: payload.business_name,
    contact_number: payload.contact_number,
    email: payload.email,
    address: payload.address ?? null,
    description: payload.description ?? null,
    kyc_document_url: payload.kyc_document_url ?? null,
    status: "pending",
  });
  if (error) throw new Error(error.message);
}

export async function fetchAgentUpgradeRequestsRemote() {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("agent_upgrade_requests")
    .select("*, profiles(full_name, email)")
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) return [];
  return data ?? [];
}

export async function approveAgentUpgradeRemote(requestId: string, userId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  // Approve the request
  const { error: reqErr } = await sb
    .from("agent_upgrade_requests")
    .update({ status: "approved", reviewed_at: new Date().toISOString() })
    .eq("id", requestId);
  if (reqErr) throw new Error(reqErr.message);
  // Promote user role to agent
  const { error: profileErr } = await sb.from("profiles").update({ role: "agent" }).eq("id", userId);
  if (profileErr) throw new Error(profileErr.message);
}

export async function rejectAgentUpgradeRemote(requestId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("agent_upgrade_requests")
    .update({ status: "rejected", reviewed_at: new Date().toISOString() })
    .eq("id", requestId);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Blog Posts (admin CRUD + public read)
// ---------------------------------------------------------------------------

export interface BlogPostRow {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  cover_image_url: string | null;
  author_id: string | null;
  published: boolean;
  created_at: string;
  updated_at: string;
}

export interface BlogPostPayload {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  cover_image_url?: string | null;
  published?: boolean;
}

/** Admin: fetch all posts (published and draft). */
export async function fetchAllBlogPostsRemote(): Promise<BlogPostRow[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("blog_posts")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return [];
  return (data ?? []) as BlogPostRow[];
}

/** Public: fetch only published posts. */
export async function fetchPublishedBlogPostsRemote(): Promise<BlogPostRow[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("blog_posts")
    .select("*")
    .eq("published", true)
    .order("created_at", { ascending: false });
  if (error) return [];
  return (data ?? []) as BlogPostRow[];
}

/** Admin: create a new blog post. */
export async function createBlogPostRemote(payload: BlogPostPayload): Promise<BlogPostRow> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data, error } = await sb
    .from("blog_posts")
    .insert([{ ...payload, author_id: userId }])
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as BlogPostRow;
}

/** Admin: update an existing blog post. */
export async function updateBlogPostRemote(
  id: string,
  payload: Partial<BlogPostPayload>,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.from("blog_posts").update(payload).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Admin: delete a blog post. */
export async function deleteBlogPostRemote(id: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.from("blog_posts").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Events & Prize Milestones
// ---------------------------------------------------------------------------

export interface EventPayload {
  title: string;
  prize_name: string;
  prize_image_url?: string | null;
  prize_value_usd?: number;
  description?: string | null;
  threshold_tasks: number;
  active?: boolean;
  sort_order?: number;
}

/** Admin: create a new prize event. */
export async function createEventRemote(payload: EventPayload): Promise<{ id: string }> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data, error } = await sb
    .from("events")
    .insert([
      {
        ...payload,
        prize_image_url: payload.prize_image_url ?? null,
        description: payload.description ?? null,
        prize_value_usd: payload.prize_value_usd ?? 0,
        active: payload.active ?? true,
        sort_order: payload.sort_order ?? 0,
        created_by: userId,
      },
    ])
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data!.id as string };
}

/** Admin: update an existing prize event. */
export async function updateEventRemote(id: string, payload: Partial<EventPayload>): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.from("events").update(payload).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Admin: delete a prize event (only safe when no claims reference it). */
export async function deleteEventRemote(id: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.from("events").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/**
 * Admin: upload a custom prize photo to the event-images bucket and patch
 * the event row's `prize_image_url`. Falls back to the bucket's public URL.
 */
export async function uploadEventImageAndUpdate(eventId: string, file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file (JPEG, PNG, GIF, or WebP).");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Image must be 10 MB or smaller.");
  }
  const sb = getSupabaseBrowserClient();
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const safeExt = /^[a-z0-9]+$/.test(ext) ? ext : "jpg";
  const path = `${eventId}/${Date.now()}.${safeExt}`;
  const { error: uploadError } = await sb.storage.from("event-images").upload(path, file, {
    upsert: true,
    cacheControl: "3600",
    contentType: file.type || "image/jpeg",
  });
  if (uploadError) throw new Error(uploadError.message);

  const { data: pub } = sb.storage.from("event-images").getPublicUrl(path);
  const url = pub.publicUrl;

  const { error: updErr } = await sb.from("events").update({ prize_image_url: url }).eq("id", eventId);
  if (updErr) throw new Error(updErr.message);
  return url;
}

/**
 * Worker: claim a prize. Calls the SECURITY DEFINER `claim_event_prize` RPC
 * which validates milestone, role, active state, and inserts a pending row.
 */
export interface ClaimEventPayload {
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingCountry: string;
  shippingNotes?: string;
}

export async function claimEventPrizeRemote(eventId: string, payload: ClaimEventPayload): Promise<string> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("claim_event_prize", {
    p_event_id: eventId,
    p_shipping_name: payload.shippingName,
    p_shipping_phone: payload.shippingPhone,
    p_shipping_address: payload.shippingAddress,
    p_shipping_city: payload.shippingCity,
    p_shipping_country: payload.shippingCountry,
    p_shipping_notes: payload.shippingNotes ?? null,
  });
  if (error) throw new Error(error.message);
  return data as unknown as string;
}

/** Admin: approve a pending claim, optionally attaching a tracking ID. */
export async function approveEventClaimRemote(claimId: string, trackingId?: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("approve_event_claim", {
    p_claim_id: claimId,
    p_tracking_id: trackingId ?? null,
  });
  if (error) throw new Error(error.message);
}

/** Admin: reject a claim with a reason. */
export async function rejectEventClaimRemote(claimId: string, reason: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("reject_event_claim", {
    p_claim_id: claimId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

/** Admin: mark a claim as shipped, optionally attaching/updating a tracking ID. */
export async function markEventClaimShippedRemote(claimId: string, trackingId?: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("mark_event_claim_shipped", {
    p_claim_id: claimId,
    p_tracking_id: trackingId ?? null,
  });
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// User self-service: KYC re-review, account deletion, active sessions
// ---------------------------------------------------------------------------

/**
 * Re-submit KYC documents and reset status to `pending`. Server enforces
 * that the caller's profile is in 'rejected' or 'approved' state — pending
 * raises kyc_already_pending so the UI can show a helpful message.
 */
export async function requestKycReviewRemote(nidUrl: string, selfieUrl: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("request_kyc_review", {
    p_nid_url: nidUrl,
    p_selfie_url: selfieUrl,
  });
  if (error) throw new Error(error.message);
}

/**
 * Queue an account-deletion request and immediately suspend the account.
 * Returns the queued request id. Idempotent — re-submitting reuses the
 * pending row instead of stacking duplicates.
 */
export async function requestAccountDeletionRemote(reason?: string): Promise<string> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("request_account_deletion", {
    p_reason: reason?.trim() || null,
  });
  if (error) throw new Error(error.message);
  return data as unknown as string;
}

export interface SessionRow {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string | null;
  refreshedAt: string | null;
  notAfter: string | null;
}

/** Lists the calling user's active auth.sessions rows (newest first). */
export async function listMySessionsRemote(): Promise<SessionRow[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("list_my_sessions");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Array<{
    id: string;
    user_agent: string | null;
    ip: string | null;
    created_at: string | null;
    refreshed_at: string | null;
    not_after: string | null;
  }>).map((r) => ({
    id: r.id,
    userAgent: r.user_agent,
    ip: r.ip,
    createdAt: r.created_at,
    refreshedAt: r.refreshed_at,
    notAfter: r.not_after,
  }));
}

/** Revoke a single session by id. Server checks ownership via auth.uid(). */
export async function revokeMySessionRemote(sessionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("revoke_my_session", { p_session_id: sessionId });
  if (error) throw new Error(error.message);
}
