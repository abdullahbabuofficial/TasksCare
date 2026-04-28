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
  const { error } = await sb
    .from("task_submissions")
    .update({ status: "approved", reviewed_at: new Date().toISOString() })
    .eq("id", submissionId);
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

export async function submitWithdrawalRemote(payload: WithdrawalPayload): Promise<Transaction> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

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

export async function approveWithdrawalRemote(transactionId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("transactions")
    .update({ status: "approved", reviewed_at: new Date().toISOString() })
    .eq("id", transactionId);
  if (error) throw new Error(error.message);
}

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
  const { error } = await sb
    .from("profiles")
    .update({ status: "suspended" })
    .eq("id", userId);
  if (error) throw new Error(error.message);
}

export async function unbanUserRemote(userId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("profiles")
    .update({ status: "active" })
    .eq("id", userId);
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

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function markNotificationReadRemote(notificationId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { error } = await sb
    .from("notifications")
    .update({ read: true, read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function markAllNotificationsReadRemote(): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { error } = await sb
    .from("notifications")
    .update({ read: true, read_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("read", false);
  if (error) throw new Error(error.message);
}

export async function deleteNotificationRemote(notificationId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { error } = await sb
    .from("notifications")
    .delete()
    .eq("id", notificationId)
    .eq("user_id", userId);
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
// Agent upgrade requests
// ---------------------------------------------------------------------------

export interface AgentUpgradeRequestPayload {
  business_name: string;
  contact_number: string;
  email?: string;
  address?: string;
  description?: string;
  kyc_document_url: string;
}

export async function submitAgentUpgradeRequestRemote(
  payload: AgentUpgradeRequestPayload,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  const { error } = await sb
    .from("agent_upgrade_requests")
    .insert([
      {
        user_id: userId,
        business_name: payload.business_name,
        contact_number: payload.contact_number,
        email: payload.email ?? null,
        address: payload.address ?? null,
        description: payload.description ?? null,
        kyc_document_url: payload.kyc_document_url,
        status: "pending",
      },
    ]);

  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// Platform settings (referral commissions, etc.)
// ---------------------------------------------------------------------------

export interface ReferralCommissionSettings {
  level1_pct: number;
  level2_pct: number;
  level3_pct: number;
}

export async function saveReferralCommissionSettings(
  settings: ReferralCommissionSettings,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("platform_settings")
    .upsert(
      [
        { key: "referral_level1_pct", value: String(settings.level1_pct) },
        { key: "referral_level2_pct", value: String(settings.level2_pct) },
        { key: "referral_level3_pct", value: String(settings.level3_pct) },
      ],
      { onConflict: "key" },
    );
  if (error) throw new Error(error.message);
}

export async function loadReferralCommissionSettings(): Promise<ReferralCommissionSettings> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("platform_settings")
    .select("key, value")
    .in("key", ["referral_level1_pct", "referral_level2_pct", "referral_level3_pct"]);

  if (error || !data) {
    return { level1_pct: 20, level2_pct: 5, level3_pct: 2 };
  }

  const map = Object.fromEntries(data.map((r: { key: string; value: string }) => [r.key, Number(r.value)]));
  return {
    level1_pct: map["referral_level1_pct"] ?? 20,
    level2_pct: map["referral_level2_pct"] ?? 5,
    level3_pct: map["referral_level3_pct"] ?? 2,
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
    .select("id, full_name, email, kyc_status, kyc_nid_url, kyc_selfie_url, created_at")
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
