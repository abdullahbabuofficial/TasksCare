/**
 * User-facing support API.
 *
 * Wraps the `support_tickets` / `support_messages` tables and the three
 * SECURITY DEFINER RPCs from `supabase/migrations/20260502204000_*`.
 *
 * RLS handles authorization on every query — users only see their own
 * tickets and never see internal consultant notes (`internal = true`).
 *
 * Companion: `src/app/components/SupportChatDialog.tsx` (UI) and the
 * standalone consultant desk in `consultant-desk/frontend` (operator UI).
 */

import { getSupabaseBrowserClient } from "./supabaseClient";

export type SupportTicketStatus =
  | "open"
  | "pending_user"
  | "pending_staff"
  | "resolved"
  | "closed";

export type SupportTicketPriority = "low" | "normal" | "high" | "urgent";

export interface SupportTicket {
  id: string;
  user_id: string;
  subject: string;
  category: string | null;
  priority: SupportTicketPriority | string;
  status: SupportTicketStatus | string;
  source: string;
  assignee_id: string | null;
  created_at: string;
  updated_at: string;
  last_message_at: string;
}

export interface SupportMessage {
  id: string;
  ticket_id: string;
  author_id: string | null;
  author_role: "user" | "consultant" | "system" | string;
  body: string;
  internal: boolean;
  created_at: string;
  attachment_path?: string | null;
  attachment_name?: string | null;
  attachment_mime?: string | null;
  attachment_size?: number | null;
}

export const SUPPORT_ATTACHMENT_BUCKET = "support-attachments";
export const SUPPORT_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const SUPPORT_ATTACHMENT_ALLOWED_MIME = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "application/pdf",
];

const TICKET_COLS =
  "id,user_id,subject,category,priority,status,source,assignee_id,created_at,updated_at,last_message_at";
const MSG_COLS =
  "id,ticket_id,author_id,author_role,body,internal,created_at,attachment_path,attachment_name,attachment_mime,attachment_size";

export async function listMyTickets(): Promise<SupportTicket[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("support_tickets")
    .select(TICKET_COLS)
    .order("last_message_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as SupportTicket[];
}

export async function listSupportMessages(ticketId: string): Promise<SupportMessage[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("support_messages")
    .select(MSG_COLS)
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as SupportMessage[];
}

export interface AttachmentInput {
  path: string;
  name: string;
  mime: string;
  size: number;
}

export async function postUserMessage(params: {
  ticketId: string;
  authorId: string;
  body: string;
  attachment?: AttachmentInput | null;
}): Promise<SupportMessage> {
  const trimmed = params.body.trim();
  if (!trimmed && !params.attachment) {
    throw new Error("Message is empty");
  }
  if (trimmed.length > 10_000) throw new Error("Message too long");

  const sb = getSupabaseBrowserClient();
  try {
    const { data, error } = await sb
      .from("support_messages")
      .insert({
        ticket_id: params.ticketId,
        author_id: params.authorId,
        author_role: "user",
        body: trimmed || (params.attachment ? "(attachment)" : ""),
        internal: false,
        attachment_path: params.attachment?.path ?? null,
        attachment_name: params.attachment?.name ?? null,
        attachment_mime: params.attachment?.mime ?? null,
        attachment_size: params.attachment?.size ?? null,
      })
      .select(MSG_COLS)
      .single();
    if (error) throw error;
    return data as SupportMessage;
  } catch (err) {
    if (params.attachment?.path) {
      await sb.storage
        .from(SUPPORT_ATTACHMENT_BUCKET)
        .remove([params.attachment.path])
        .catch((cleanupErr) => {
          console.warn("[support] Failed to clean up orphaned attachment:", cleanupErr);
        });
    }
    throw err;
  }
}

/**
 * Upload a file into the support-attachments bucket and return its
 * canonical storage path. RLS scopes the path to the ticket: callers
 * must be able to see the parent ticket via `support_tickets` policies.
 */
export async function uploadSupportAttachment(params: {
  ticketId: string;
  file: File;
}): Promise<AttachmentInput> {
  if (!params.file) throw new Error("No file selected");
  if (params.file.size > SUPPORT_ATTACHMENT_MAX_BYTES) {
    throw new Error(
      `File too large (${(params.file.size / 1024 / 1024).toFixed(1)} MB > 5 MB limit)`,
    );
  }
  if (!SUPPORT_ATTACHMENT_ALLOWED_MIME.includes(params.file.type)) {
    throw new Error(
      `Unsupported file type "${params.file.type || "unknown"}". Use PNG, JPG, GIF, WEBP, or PDF.`,
    );
  }
  const safe = params.file.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
  const random = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `tickets/${params.ticketId}/${random}-${safe}`;
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.storage
    .from(SUPPORT_ATTACHMENT_BUCKET)
    .upload(path, params.file, {
      cacheControl: "3600",
      upsert: false,
      contentType: params.file.type,
    });
  if (error) throw error;
  return {
    path,
    name: params.file.name,
    mime: params.file.type,
    size: params.file.size,
  };
}

const SAFE_INLINE_IMAGE_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);
const SAFE_INLINE_IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|webp)$/i;

/**
 * Generate a short-lived signed URL for displaying / downloading an
 * attachment. Expires in `expiresInSeconds` (default 5 minutes), more
 * than long enough to render a chat thread. Non-raster attachments (such as
 * PDFs) always set `download: true` so browsers serve them as attachments.
 */
export async function getAttachmentSignedUrl(
  storagePath: string,
  expiresInSeconds = 300,
  options?: { download?: boolean | string; mime?: string | null },
): Promise<string | null> {
  const sb = getSupabaseBrowserClient();
  const forceDownload =
    options?.download !== undefined
      ? options.download
      : options?.mime
        ? !SAFE_INLINE_IMAGE_MIME.has(options.mime)
        : !SAFE_INLINE_IMAGE_EXT_RE.test(storagePath);

  const { data, error } = await sb.storage
    .from(SUPPORT_ATTACHMENT_BUCKET)
    .createSignedUrl(
      storagePath,
      expiresInSeconds,
      forceDownload ? { download: forceDownload } : undefined,
    );
  if (error) {
    console.warn("[support] signed url failed", error);
    return null;
  }
  return data?.signedUrl ?? null;
}

/** Removes the upload stored on a message (author or admin only). */
export async function removeSupportMessageAttachment(messageId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("support_remove_message_attachment", {
    p_message: messageId,
  });
  if (error) throw error;
}

/**
 * Atomic ticket creation. Runs the `create_support_ticket` RPC which
 * inserts the ticket row + first user message in a single transaction
 * server-side. Returns the new ticket id.
 */
export async function createSupportTicket(params: {
  subject: string;
  body: string;
  category?: string | null;
  priority?: SupportTicketPriority;
}): Promise<string> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("create_support_ticket", {
    p_subject: params.subject.trim(),
    p_body: params.body.trim(),
    p_category: params.category?.trim() || null,
    p_priority: params.priority ?? "normal",
  });
  if (error) throw error;
  if (typeof data !== "string") throw new Error("Unexpected RPC response");
  return data;
}

/**
 * Mark a ticket as resolved from the user's side. The user UPDATE policy
 * only allows transitions from open/pending_*; closing a resolved ticket
 * is an operator action.
 */
export async function resolveMyTicket(ticketId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("support_tickets")
    .update({ status: "resolved" })
    .eq("id", ticketId);
  if (error) throw error;
}

// ───── Admin / consultant analytics ────────────────────────────────────

export interface SupportAnalyticsSummary {
  open_total: number;
  resolved_window: number;
  closed_window: number;
  unassigned_open: number;
  urgent_open: number;
  avg_first_response_secs: number | null;
  avg_resolution_secs: number | null;
  by_status: Record<string, number>;
  by_priority: Record<string, number>;
  window_days: number;
}

export interface SupportConsultantRow {
  consultant_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  assigned_count: number;
  resolved_count: number;
  avg_first_response_secs: number | null;
}

export async function fetchSupportAnalyticsSummary(
  windowDays = 30,
): Promise<SupportAnalyticsSummary> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("support_analytics_summary", {
    window_days: windowDays,
  });
  if (error) throw error;
  return data as SupportAnalyticsSummary;
}

export async function fetchSupportAnalyticsConsultants(
  windowDays = 30,
  maxRows = 20,
): Promise<SupportConsultantRow[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("support_analytics_consultants", {
    window_days: windowDays,
    max_rows: maxRows,
  });
  if (error) throw error;
  return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    consultant_id: String(r.consultant_id),
    full_name: (r.full_name as string | null) ?? null,
    email: (r.email as string | null) ?? null,
    avatar_url: (r.avatar_url as string | null) ?? null,
    assigned_count: Number(r.assigned_count ?? 0),
    resolved_count: Number(r.resolved_count ?? 0),
    avg_first_response_secs:
      r.avg_first_response_secs === null || r.avg_first_response_secs === undefined
        ? null
        : Number(r.avg_first_response_secs),
  }));
}

export async function listAllOpenSupportTickets(limit = 50): Promise<SupportTicket[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("support_tickets")
    .select(TICKET_COLS)
    .not("status", "in", "(resolved,closed)")
    .order("last_message_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as SupportTicket[];
}
