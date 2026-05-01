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

export interface EditTaskPayload {
  title?: string;
  description?: string;
  reward_usd?: number;
  slots_available?: number;
  requirements?: string[];
}

export async function editTaskRemote(taskId: string, payload: EditTaskPayload): Promise<Task> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("tasks")
    .update(payload)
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
  reward_usd: number;
}

export async function submitTaskSubmissionRemote(payload: SubmitTaskPayload): Promise<Submission> {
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
  if (profile?.tasks_disabled) throw new Error("Task submissions are disabled for this account.");
  // Role is not restricted for task proof submission — any active user can submit

  const { data, error } = await sb
    .from("task_submissions")
    .insert([
      {
        task_id: payload.task_id,
        user_id: userId,
        proof_url: payload.proof_url ?? null,
        note: payload.note ?? null,
        reward_usd: payload.reward_usd,
        status: "pending",
      },
    ])
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapSubmissionRow(data as SubmissionRow);
}

export async function approveSubmissionRemote(submissionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("approve_submission", { p_submission_id: submissionId });
  if (error) throw new Error(error.message);
}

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

/**
 * @deprecated Use `submitWithdrawalRemote` from `safeFinancialApi` instead.
 * This version is non-atomic and does not deduct from the user wallet balance.
 */
export async function submitWithdrawalRemote(payload: WithdrawalPayload): Promise<Transaction> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { data: profile, error: profileError } = await sb
    .from("profiles")
    .select("status, withdrawals_disabled")
    .eq("id", userId)
    .single();
  if (profileError) throw new Error(profileError.message);
  if (profile?.status === "suspended") throw new Error("Your account is suspended.");
  if (profile?.withdrawals_disabled) throw new Error("Withdrawals are disabled for this account.");

  const { data, error } = await sb
    .from("transactions")
    .insert([
      {
        user_id: userId,
        type: "withdrawal",
        amount_usd: payload.amount_usd,
        status: "pending",
        description: `Withdrawal via ${payload.method} to ${payload.account_number}`,
        meta: {
          method: payload.method,
          account_number: payload.account_number,
          account_name: payload.account_name,
          note: payload.note,
        },
      },
    ])
    .select()
    .single();

  if (error) throw new Error(error.message);
  return mapTransactionRow(data as TransactionRow);
}

/**
 * @deprecated Use `approveWithdrawalRemote` from `safeFinancialApi` instead.
 * This version is non-atomic and does not guard against double-approval.
 */
export async function approveWithdrawalRemote(transactionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("transactions")
    .update({ status: "approved", reviewed_at: new Date().toISOString() })
    .eq("id", transactionId);
  if (error) throw new Error(error.message);
}

/**
 * @deprecated Use `rejectWithdrawalRemote` from `safeFinancialApi` instead.
 * This version is non-atomic and does not return reserved funds to the user wallet.
 */
export async function rejectWithdrawalRemote(
  transactionId: string,
  reason: string,
): Promise<void> {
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

/**
 * @deprecated Use `approveDepositRemote` from `safeFinancialApi` instead.
 * This version uses a non-atomic read-modify-write fallback for wallet updates.
 */
export async function approveDepositRemote(transactionId: string, userId: string, amountUsd: number): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error: txError } = await sb
    .from("transactions")
    .update({ status: "approved", reviewed_at: new Date().toISOString() })
    .eq("id", transactionId);
  if (txError) throw new Error(txError.message);

  // Credit the agent's wallet via RPC; fall back to a direct column read-modify-write if the RPC is not yet deployed.
  const { error: walletError } = await sb.rpc("increment_wallet_usd", {
    p_user_id: userId,
    p_amount: amountUsd,
  });
  if (walletError) {
    // Fallback: read current balance and write the incremented value.
    const { data: profile, error: readError } = await sb
      .from("profiles")
      .select("wallet_usd")
      .eq("id", userId)
      .single();
    if (readError || !profile) {
      throw new Error(
        `Deposit approved but wallet credit failed: ${walletError.message}. Please credit manually.`,
      );
    }
    const currentBalance = profile.wallet_usd != null ? Number(profile.wallet_usd) : 0;
    const newBalance = currentBalance + amountUsd;
    const { error: writeError } = await sb
      .from("profiles")
      .update({ wallet_usd: newBalance })
      .eq("id", userId);
    if (writeError) {
      throw new Error(
        `Deposit approved but wallet credit failed: ${writeError.message}. Please credit manually.`,
      );
    }
  }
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
  platform_settings?: Record<string, boolean | string | number>;
  /** Public URL from Storage `avatars` bucket, or null to clear */
  avatar_url?: string | null;
}

export async function updateProfileRemote(payload: UpdateProfilePayload): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { error } = await sb
    .from("profiles")
    .update(payload)
    .eq("id", userId);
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
 * Upload proof image to public `avatars` bucket at `{userId}/proofs/...` and insert a pending submission.
 */
export async function submitTaskProofRemote(
  taskId: string,
  rewardUsd: number,
  file: File,
  note: string,
): Promise<void> {
  assertProofImageFile(file);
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

  const { error: insError } = await sb.from("task_submissions").insert({
    task_id: taskId,
    user_id: userId,
    proof_url: proofUrl,
    note: note.trim() || null,
    reward_usd: rewardUsd,
    status: "pending",
  });
  if (insError) {
    await sb.storage.from(AVATAR_STORAGE_BUCKET).remove([path]);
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
