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
import { sanitizeWebsiteUrl } from "@/lib/safeUrl";
export { createTaskRemote, type CreateTaskPayload } from "./safeTaskApi";

const EDGE_FETCH_TIMEOUT_MS = 15_000;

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

// `createTaskRemote` and `CreateTaskPayload` are re-exported from `./safeTaskApi`
// above so all task creation routes atomically through `create_task_atomic`.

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

/**
 * Delegates to `archiveTaskRemote` so closing/deleting a task always refunds
 * unspent campaign escrow and writes an audit log entry.
 */
export async function deleteTaskRemote(taskId: string): Promise<void> {
  return archiveTaskRemote(taskId);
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
 * Admin-only rejection via the atomic `admin_reject_submission` RPC, which
 * validates admin status, transitions state, and writes an audit log row.
 */
export async function rejectSubmissionRemote(
  submissionId: string,
  reason: string,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_reject_submission", {
    p_submission_id: submissionId,
    p_reason: reason,
  });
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

/**
 * Admin-only flagging via the atomic `admin_flag_submission` RPC.
 */
export async function flagSubmissionRemote(
  submissionId: string,
  reason?: string,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_flag_submission", {
    p_submission_id: submissionId,
    p_reason: reason ?? null,
  });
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
  user_id?: string;
  amount_usd: number;
  method: string;
  transaction_id: string;
  proof_url?: string;
  note?: string;
}

export async function submitDepositRemote(payload: DepositPayload): Promise<Transaction> {
  const sb = getSupabaseBrowserClient();
  let proofUrl: string | null = payload.proof_url?.trim() || null;
  let uploadedPath: string | null = null;

  if (proofUrl && /^data:/i.test(proofUrl)) {
    const sessionUserId = sb.auth
      ? (await sb.auth.getSession()).data.session?.user?.id
      : undefined;
    const userId = sessionUserId ?? payload.user_id?.trim();
    if (!userId) throw new Error("Not authenticated");

    const objectPath = `${userId}/deposits/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    uploadedPath = await uploadImageToStorage(PROOF_STORAGE_BUCKET, objectPath, proofUrl);
    proofUrl = uploadedPath;
  }

  let txId: unknown;
  let rpcError: { message: string } | null = null;
  try {
    const res = await sb.rpc("request_deposit_atomic", {
      p_amount: payload.amount_usd,
      p_method: payload.method,
      p_transaction_id: payload.transaction_id,
      p_proof_url: proofUrl,
      p_note: payload.note ?? null,
    });
    txId = res.data;
    rpcError = res.error;
  } catch (err) {
    if (uploadedPath) {
      await sb.storage.from(PROOF_STORAGE_BUCKET).remove([uploadedPath]).catch(() => undefined);
    }
    throw err;
  }

  if (rpcError || !txId) {
    if (uploadedPath) {
      await sb.storage.from(PROOF_STORAGE_BUCKET).remove([uploadedPath]).catch(() => undefined);
    }
    throw new Error(rpcError?.message || "Deposit request did not return a transaction id.");
  }

  const { data, error } = await sb
    .from("transactions")
    .select("*")
    .eq("id", txId as string)
    .single();

  if (error) throw new Error(error.message);
  return mapTransactionRow(data as TransactionRow);
}

export async function rejectDepositRemote(transactionId: string, reason: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("reject_deposit_atomic", {
    p_tx: transactionId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------------------
// KYC
// ---------------------------------------------------------------------------

export async function approveKYCRemote(userId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_review_kyc", {
    p_user_id: userId,
    p_decision: "approved",
  });
  if (error) throw new Error(error.message);
}

export async function rejectKYCRemote(userId: string, reason: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_review_kyc", {
    p_user_id: userId,
    p_decision: "rejected",
    p_reason: reason,
  });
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
    signal: AbortSignal.timeout(EDGE_FETCH_TIMEOUT_MS),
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
 * Update the current user's profile. When `platform_settings` is supplied it is
 * persisted through the `update_my_profile_settings` Postgres RPC, which
 * atomically merges the partial patch into the existing JSONB column on the
 * server (keys whose value is JSON `null` are deleted, all others are merged
 * in). This avoids the previous client-side read-merge-write, which had a
 * lost-update race when two saves overlapped. All other profile columns are
 * still written via a direct `profiles` update.
 */
export async function updateProfileRemote(payload: UpdateProfilePayload): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data: session } = await sb.auth.getSession();
  const userId = session.session?.user?.id;
  if (!userId) throw new Error("Not authenticated");

  // Update plain profile columns (everything except platform_settings) directly.
  const dbPayload: Record<string, unknown> = { ...payload };
  delete dbPayload.platform_settings;
  if (typeof payload.website === "string") {
    dbPayload.website = sanitizeWebsiteUrl(payload.website);
  }
  if (Object.keys(dbPayload).length > 0) {
    const { error } = await sb.from("profiles").update(dbPayload).eq("id", userId);
    if (error) throw new Error(error.message);
  }

  // Merge platform_settings atomically on the server (handles null-delete + merge).
  if (payload.platform_settings) {
    const { error } = await sb.rpc("update_my_profile_settings", {
      p_settings: payload.platform_settings,
    });
    if (error) throw new Error(error.message);
  }
}

const AVATAR_STORAGE_BUCKET = "avatars";
const PROOF_STORAGE_BUCKET = "task-proofs";
const AVATAR_OBJECT_PATH = "avatar";
const PROOF_STORAGE_SUBDIR = "proofs";
const PROOF_SIGNED_URL_TTL_SECONDS = 60 * 60;
const SIGNED_URL_BATCH_SIZE = 100;
const PRIVATE_STORAGE_BUCKETS = new Set(["kyc-documents", "task-proofs", "support-attachments"]);
const AVATAR_ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const PROOF_ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const DATA_URL_IMAGE_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i;
const LEGACY_DEPOSIT_DATA_IMAGE_RE =
  /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
const MAX_UPLOAD_IMAGE_BYTES = 10 * 1024 * 1024;
const PRIVATE_PROOF_PATH_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/proofs\/[^?#]+$/i;
type SupabaseBrowserClient = ReturnType<typeof getSupabaseBrowserClient>;

function normalizePrivateDepositProofPath(proofUrl: string | null | undefined): string | null {
  const value = proofUrl?.trim();
  if (!value) return null;
  if (/^(?:https?:|data:|javascript:|blob:)/i.test(value)) return null;
  if (value.startsWith("/") || value.includes("://") || value.includes("\\") || value.includes("\0")) {
    return null;
  }
  if (value.includes("?") || value.includes("#")) return null;
  const withoutBucket = value.startsWith(`${PROOF_STORAGE_BUCKET}/`)
    ? value.slice(PROOF_STORAGE_BUCKET.length + 1)
    : value;
  const segments = withoutBucket.split("/");
  if (
    segments.length < 2 ||
    segments.some((seg) => !seg || seg === "." || seg === ".." || !/^[A-Za-z0-9._-]+$/.test(seg))
  ) {
    return null;
  }
  return withoutBucket;
}

async function signDepositProofRows(
  sb: SupabaseBrowserClient,
  rows: TransactionRow[],
): Promise<TransactionRow[]> {
  const pathByRowIndex = new Map<number, string>();
  const uniquePaths = new Set<string>();

  rows.forEach((row, index) => {
    const rawProof =
      row.meta && typeof row.meta.proof_url === "string" ? row.meta.proof_url.trim() : "";
    if (!rawProof || LEGACY_DEPOSIT_DATA_IMAGE_RE.test(rawProof)) return;
    const objectPath = normalizePrivateDepositProofPath(rawProof);
    if (objectPath) {
      pathByRowIndex.set(index, objectPath);
      uniquePaths.add(objectPath);
    }
  });

  const signedUrlByPath = new Map<string, string>();
  if (uniquePaths.size > 0) {
    const allPaths = Array.from(uniquePaths);
    for (let i = 0; i < allPaths.length; i += SIGNED_URL_BATCH_SIZE) {
      const chunk = allPaths.slice(i, i + SIGNED_URL_BATCH_SIZE);
      const { data, error } = await sb.storage
        .from(PROOF_STORAGE_BUCKET)
        .createSignedUrls(chunk, PROOF_SIGNED_URL_TTL_SECONDS);

      if (error) {
        console.warn("[mutationApi] batched deposit proof signed URLs failed:", error.message);
        continue;
      }

      for (const item of data ?? []) {
        if (!item.error && item.path && item.signedUrl) {
          signedUrlByPath.set(item.path, item.signedUrl);
        } else if (item.error) {
          console.warn("[mutationApi] deposit proof signed URL item failed:", item.path, item.error);
        }
      }
    }
  }

  return rows.map((row, index) => {
    const meta = row.meta ?? null;
    if (!meta || !("proof_url" in meta)) return row;
    const rawProof = typeof meta.proof_url === "string" ? meta.proof_url.trim() : "";
    if (!rawProof) {
      return meta.proof_url === "" ? row : { ...row, meta: { ...meta, proof_url: "" } };
    }
    if (LEGACY_DEPOSIT_DATA_IMAGE_RE.test(rawProof)) {
      return row;
    }
    const objectPath = pathByRowIndex.get(index);
    const signedUrl = objectPath ? signedUrlByPath.get(objectPath) : undefined;
    return {
      ...row,
      meta: {
        ...meta,
        proof_url: signedUrl || "",
      },
    };
  });
}

function assertProofImageFile(file: File): void {
  if (!PROOF_ALLOWED_MIME.has(file.type)) {
    throw new Error("Please choose a JPEG, PNG, or WebP screenshot.");
  }
  if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error("Screenshot must be 10MB or smaller.");
  }
}

function normalizePrivateProofPath(proofUrl: string | null | undefined): string | null {
  const value = proofUrl?.trim();
  if (!value) return null;
  const withoutBucket = value.startsWith(`${PROOF_STORAGE_BUCKET}/`)
    ? value.slice(PROOF_STORAGE_BUCKET.length + 1)
    : value;
  return PRIVATE_PROOF_PATH_RE.test(withoutBucket) ? withoutBucket : null;
}

/**
 * Resolves private `task-proofs` storage paths on a list of submission rows
 * using batched `createSignedUrls` calls (100 paths per request) instead of N+1
 * `createSignedUrl` calls.
 */
export async function signTaskProofSubmissionRows(
  sb: SupabaseBrowserClient,
  rows: SubmissionRow[],
): Promise<SubmissionRow[]> {
  const pathByRowIndex = new Map<number, string>();
  const uniquePaths = new Set<string>();

  rows.forEach((row, index) => {
    const objectPath = normalizePrivateProofPath(row.proof_url);
    if (objectPath) {
      pathByRowIndex.set(index, objectPath);
      uniquePaths.add(objectPath);
    }
  });

  if (uniquePaths.size === 0) {
    return rows;
  }

  const signedUrlByPath = new Map<string, string>();
  const allPaths = Array.from(uniquePaths);

  for (let i = 0; i < allPaths.length; i += SIGNED_URL_BATCH_SIZE) {
    const chunk = allPaths.slice(i, i + SIGNED_URL_BATCH_SIZE);
    const { data, error } = await sb.storage
      .from(PROOF_STORAGE_BUCKET)
      .createSignedUrls(chunk, PROOF_SIGNED_URL_TTL_SECONDS);

    if (error) {
      console.warn("[mutationApi] batched proof signed URLs failed:", error.message);
      continue;
    }

    for (const item of data ?? []) {
      if (!item.error && item.path && item.signedUrl) {
        signedUrlByPath.set(item.path, item.signedUrl);
      } else if (item.error) {
        console.warn("[mutationApi] proof signed URL item failed:", item.path, item.error);
      }
    }
  }

  return rows.map((row, index) => {
    const objectPath = pathByRowIndex.get(index);
    if (!objectPath) return row;
    const signedUrl = signedUrlByPath.get(objectPath);
    return signedUrl ? { ...row, proof_url: signedUrl } : row;
  });
}

async function mapReviewSubmissionRows(
  sb: SupabaseBrowserClient,
  rows: SubmissionRow[],
): Promise<Submission[]> {
  const signedRows = await signTaskProofSubmissionRows(sb, rows);
  return signedRows.map(mapSubmissionRow);
}

/**
 * Upload proof image to the private `task-proofs/{userId}/proofs/...` path and insert a pending submission
 * via the server-side `submit_task_proof_atomic` RPC. The reward is sourced from the parent task
 * server-side; the second `_rewardUsd` parameter is accepted for backwards compatibility but
 * ignored.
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

  const { error: uploadError } = await sb.storage.from(PROOF_STORAGE_BUCKET).upload(path, file, {
    upsert: false,
    cacheControl: "3600",
    contentType: file.type || "image/jpeg",
  });
  if (uploadError) throw new Error(uploadError.message);

  const proofUrl = path;
  const trimmedNote = note.trim() || null;

  const { error: rpcError } = await sb.rpc("submit_task_proof_atomic", {
    p_task_id: taskId,
    p_proof_url: proofUrl,
    p_note: trimmedNote,
  });

  if (!rpcError) {
    return;
  }

  await sb.storage.from(PROOF_STORAGE_BUCKET).remove([path]).catch(() => undefined);
  throw new Error(rpcError.message);
}

function assertImageFile(file: File): void {
  if (!AVATAR_ALLOWED_MIME.has(file.type)) {
    throw new Error("Please choose a JPEG, PNG, GIF, or WebP image file.");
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
// Referral settings are kept here as compatibility re-exports. New code should
// import from referralApi so referral mutations go through audited RPCs.
// ---------------------------------------------------------------------------

export type { ReferralCommissionSettings } from "./referralApi";
export {
  loadReferralCommissionSettings,
  saveReferralCommissionSettings,
} from "./referralApi";

// ---------------------------------------------------------------------------
// Fetch helpers re-exported for convenience (avoids double-import in components)
// ---------------------------------------------------------------------------

const SUBMISSION_REVIEW_AGENT_SELECT = `
  id,
  task_id,
  user_id,
  proof_url,
  note,
  status,
  reward_usd,
  submitted_at,
  rejection_reason,
  tasks!inner(
    title,
    created_by,
    agent:profiles!tasks_created_by_fkey(
      full_name,
      avatar_url
    )
  )
`;

const SUBMISSION_REVIEW_SELECT = `
  id,
  task_id,
  user_id,
  proof_url,
  note,
  status,
  reward_usd,
  submitted_at,
  rejection_reason,
  tasks!inner(
    title,
    created_by,
    agent:profiles!tasks_created_by_fkey(
      full_name,
      avatar_url
    )
  ),
  user:profiles!task_submissions_user_id_fkey(
    full_name,
    avatar_url
  )
`;

type TaskReviewSubmitterRow = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
};

/**
 * Batch-fetches minimal submitter identity (id, full_name, avatar_url) from
 * the `task_review_submitters` view so agents reviewing submissions on their
 * own tasks never need direct SELECT access on worker `profiles` PII.
 */
export async function attachReviewSubmitters(
  sb: SupabaseBrowserClient,
  rows: SubmissionRow[],
): Promise<SubmissionRow[]> {
  const uniqueUserIds = Array.from(
    new Set(rows.map((r) => r.user_id).filter((id): id is string => Boolean(id))),
  );
  if (uniqueUserIds.length === 0) return rows;

  const submitterById = new Map<string, { full_name: string | null; avatar_url: string | null }>();
  for (let i = 0; i < uniqueUserIds.length; i += SIGNED_URL_BATCH_SIZE) {
    const chunk = uniqueUserIds.slice(i, i + SIGNED_URL_BATCH_SIZE);
    const { data, error } = await sb
      .from("task_review_submitters")
      .select("id, full_name, avatar_url")
      .in("id", chunk);
    if (error) {
      console.warn("[mutationApi] task_review_submitters lookup failed:", error.message);
      continue;
    }
    for (const submitter of (data ?? []) as TaskReviewSubmitterRow[]) {
      submitterById.set(submitter.id, {
        full_name: submitter.full_name,
        avatar_url: submitter.avatar_url,
      });
    }
  }

  return rows.map((row) => {
    if (!row.user_id) return row;
    const submitter = submitterById.get(row.user_id);
    return submitter ? { ...row, user: submitter } : row;
  });
}

export async function fetchSubmissionsForAgent(agentId: string): Promise<Submission[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("task_submissions")
    .select(SUBMISSION_REVIEW_AGENT_SELECT)
    .eq("tasks.created_by", agentId)
    .order("submitted_at", { ascending: false });

  if (error) {
    console.warn("[mutationApi] fetchSubmissionsForAgent failed:", error.message);
    throw new Error(error.message);
  }
  const rowsWithSubmitters = await attachReviewSubmitters(sb, (data ?? []) as SubmissionRow[]);
  return mapReviewSubmissionRows(sb, rowsWithSubmitters);
}

export async function fetchSubmissionsForAdmin(): Promise<Submission[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("task_submissions")
    .select(SUBMISSION_REVIEW_SELECT)
    .order("submitted_at", { ascending: false });

  if (error) {
    console.warn("[mutationApi] fetchSubmissionsForAdmin failed:", error.message);
    throw new Error(error.message);
  }
  return mapReviewSubmissionRows(sb, (data ?? []) as SubmissionRow[]);
}

export async function fetchKYCApplications() {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("profiles")
    .select("id, full_name, email, role, kyc_status, kyc_nid_url, kyc_selfie_url, created_at")
    .in("role", ["user", "agent"])
    .in("kyc_status", ["pending", "rejected"])
    .order("created_at", { ascending: false });

  if (error) {
    console.warn("[mutationApi] fetchKYCApplications failed:", error.message);
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function fetchWithdrawalsForAdmin() {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("transactions")
    .select("*")
    .eq("type", "withdrawal")
    .order("created_at", { ascending: false });

  if (error) {
    console.warn("[mutationApi] fetchWithdrawalsForAdmin failed:", error.message);
    throw new Error(error.message);
  }
  return ((data ?? []) as TransactionRow[]).map(mapTransactionRow);
}

export async function fetchDepositsForAdmin() {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("transactions")
    .select("*")
    .eq("type", "deposit")
    .order("created_at", { ascending: false });

  if (error) {
    console.warn("[mutationApi] fetchDepositsForAdmin failed:", error.message);
    throw new Error(error.message);
  }
  const signedRows = await signDepositProofRows(sb, (data ?? []) as TransactionRow[]);
  return signedRows.map(mapTransactionRow);
}

export async function fetchFlaggedSubmissions(): Promise<Submission[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("task_submissions")
    .select(SUBMISSION_REVIEW_SELECT)
    .in("status", ["flagged"])
    .order("submitted_at", { ascending: false });

  if (error) {
    console.warn("[mutationApi] fetchFlaggedSubmissions failed:", error.message);
    throw new Error(error.message);
  }
  return mapReviewSubmissionRows(sb, (data ?? []) as SubmissionRow[]);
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
  views?: number | null;
  dismissals?: number | null;
}

export async function fetchAllAnnouncementsRemote(): Promise<AnnouncementRow[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    console.warn("[mutationApi] fetchAllAnnouncementsRemote failed:", error.message);
    throw new Error(error.message);
  }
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
    signal: AbortSignal.timeout(EDGE_FETCH_TIMEOUT_MS),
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

export interface BroadcastHistoryRecord {
  id: string;
  actorId: string | null;
  title: string;
  message: string;
  target: AdminBroadcastPayload["target"];
  requestedChannels: AdminBroadcastPayload["channels"];
  deliveredChannels: AdminBroadcastPayload["channels"];
  skippedChannels: string[];
  recipientCount: number;
  inAppSent: number;
  emailDelivered: number;
  emailFailed: number;
  createdAt: string;
}

const VALID_BROADCAST_TARGETS = new Set<AdminBroadcastPayload["target"]>([
  "all",
  "users",
  "agents",
  "active",
  "kyc-pending",
]);
const VALID_BROADCAST_CHANNELS = new Set<AdminBroadcastPayload["channels"][number]>([
  "push",
  "email",
  "sms",
  "in-app",
]);

function parseBroadcastChannels(value: unknown): AdminBroadcastPayload["channels"] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (c): c is AdminBroadcastPayload["channels"][number] =>
      typeof c === "string" && VALID_BROADCAST_CHANNELS.has(c as AdminBroadcastPayload["channels"][number]),
  );
}

/** Admin: persistent broadcast history backed by `audit_log` (`action = 'admin_broadcast'`). */
export async function fetchBroadcastHistoryRemote(limit = 30): Promise<BroadcastHistoryRecord[]> {
  const safeLimit = Math.min(Math.max(Number.isFinite(limit) ? Math.floor(limit) : 30, 1), 100);
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("audit_log")
    .select("id, actor_id, details, created_at")
    .eq("action", "admin_broadcast")
    .order("created_at", { ascending: false })
    .limit(safeLimit);

  if (error) {
    console.warn("[mutationApi] fetchBroadcastHistoryRemote failed:", error.message);
    throw new Error(error.message);
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const details = (row.details as Record<string, unknown> | null) ?? {};
    const rawTarget = String(details.target ?? "all");
    const target: AdminBroadcastPayload["target"] = VALID_BROADCAST_TARGETS.has(
      rawTarget as AdminBroadcastPayload["target"],
    )
      ? (rawTarget as AdminBroadcastPayload["target"])
      : "all";

    return {
      id: String(row.id),
      actorId: typeof row.actor_id === "string" ? row.actor_id : null,
      title: typeof details.title === "string" ? details.title : "Broadcast",
      message: typeof details.message === "string" ? details.message : "",
      target,
      requestedChannels: parseBroadcastChannels(details.requestedChannels),
      deliveredChannels: parseBroadcastChannels(details.deliveredChannels),
      skippedChannels: Array.isArray(details.skippedChannels)
        ? details.skippedChannels.map(String)
        : [],
      recipientCount: Number(details.recipientCount ?? 0),
      inAppSent: Number(details.inAppSent ?? 0),
      emailDelivered: Number(details.emailDelivered ?? 0),
      emailFailed: Number(details.emailFailed ?? 0),
      createdAt: String(row.created_at ?? ""),
    };
  });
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
    signal: init?.signal ?? AbortSignal.timeout(EDGE_FETCH_TIMEOUT_MS),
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

  if (error) {
    console.warn("[mutationApi] fetchWalletAdjustmentsRemote failed:", error.message);
    throw new Error(error.message);
  }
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
 * Uploads a base64 data-URL raster image (`image/jpeg`, `image/png`, or `image/webp`,
 * max 10 MB) to Supabase Storage.
 * - For private buckets (`kyc-documents`, `task-proofs`, `support-attachments`),
 *   returns the canonical storage object path so callers generate short-lived signed URLs.
 * - For public buckets (`avatars`, `event-images`), returns the public URL.
 * Throws on validation or upload failure.
 */
export async function uploadImageToStorage(
  bucket: string,
  path: string,
  dataUrl: string,
): Promise<string> {
  const match = dataUrl.trim().match(DATA_URL_IMAGE_RE);
  if (!match) {
    throw new Error("Unsupported image format. Only JPEG, PNG, and WebP images are allowed.");
  }
  const mime = match[1].toLowerCase();
  const base64 = match[2].replace(/\s+/g, "");

  let binary: string;
  try {
    binary = atob(base64);
  } catch {
    throw new Error("Invalid image data.");
  }
  if (binary.length === 0) {
    throw new Error("Image data is empty.");
  }
  if (binary.length > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error("Image must be 10MB or smaller.");
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime });

  const sb = getSupabaseBrowserClient();

  // Retry once on a transient failure (network blips) before surfacing the error.
  let lastError: { message: string } | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } = await sb.storage.from(bucket).upload(path, blob, {
      contentType: mime,
      upsert: true,
    });
    if (!error) {
      if (PRIVATE_STORAGE_BUCKETS.has(bucket)) {
        return path;
      }
      const { data } = sb.storage.from(bucket).getPublicUrl(path);
      return data.publicUrl;
    }
    lastError = error;
    if (attempt === 0) {
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }

  throw new Error(`Image upload failed: ${lastError?.message ?? "unknown error"}`);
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
  if (error) {
    console.warn("[mutationApi] fetchAgentUpgradeRequestsRemote failed:", error.message);
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function approveAgentUpgradeRemote(
  requestId: string,
  _userId?: string,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_approve_agent_upgrade", {
    p_request_id: requestId,
  });
  if (error) throw new Error(error.message);
}

export async function rejectAgentUpgradeRemote(
  requestId: string,
  reason?: string,
): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_reject_agent_upgrade", {
    p_request_id: requestId,
    p_reason: reason ?? null,
  });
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
  if (error) {
    console.warn("[mutationApi] fetchAllBlogPostsRemote failed:", error.message);
    throw new Error(error.message);
  }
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
  if (error) throw new Error(error.message);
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
  if (!AVATAR_ALLOWED_MIME.has(file.type)) {
    throw new Error("Please choose a JPEG, PNG, GIF, or WebP image file.");
  }
  if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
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
