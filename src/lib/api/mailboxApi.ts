import { getSupabaseBrowserClient } from "./supabaseClient";

export type MailboxSource = "email" | "contact_form" | "blog_subscription" | "application";
export type MailboxStatus = "new" | "read" | "responded" | "archived" | "spam";

export interface MailboxAttachment {
  id: string;
  message_id: string;
  file_name: string;
  content_type: string | null;
  byte_size: number;
  storage_path: string;
  disposition: string | null;
  content_id: string | null;
  created_at: string;
}

export interface MailboxMessage {
  id: string;
  source: MailboxSource;
  recipient_email: string;
  sender_email: string | null;
  sender_name: string | null;
  subject: string;
  preview: string | null;
  text_body: string | null;
  html_body: string | null;
  raw_storage_path: string | null;
  provider_message_id: string | null;
  in_reply_to: string | null;
  reference_headers: string | null;
  status: MailboxStatus;
  admin_note: string | null;
  assigned_admin_id: string | null;
  contact_message_id: string | null;
  blog_subscriber_id: string | null;
  received_at: string;
  created_at: string;
  updated_at: string;
  mailbox_attachments?: MailboxAttachment[];
}

export interface MailboxFilters {
  status?: MailboxStatus | "all";
  source?: MailboxSource | "all";
  recipient?: string | "all";
  limit?: number;
}

const MAILBOX_BUCKET = "mailbox-emails";

const MAILBOX_COLUMNS = `
  id,
  source,
  recipient_email,
  sender_email,
  sender_name,
  subject,
  preview,
  text_body,
  html_body,
  raw_storage_path,
  provider_message_id,
  in_reply_to,
  reference_headers,
  status,
  admin_note,
  assigned_admin_id,
  contact_message_id,
  blog_subscriber_id,
  received_at,
  created_at,
  updated_at,
  mailbox_attachments (
    id,
    message_id,
    file_name,
    content_type,
    byte_size,
    storage_path,
    disposition,
    content_id,
    created_at
  )
`;

export async function listMailboxMessagesRemote(
  filters: MailboxFilters = {},
): Promise<MailboxMessage[]> {
  const sb = getSupabaseBrowserClient();
  let query = sb
    .from("mailbox_messages")
    .select(MAILBOX_COLUMNS)
    .order("received_at", { ascending: false })
    .limit(filters.limit ?? 200);

  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters.source && filters.source !== "all") {
    query = query.eq("source", filters.source);
  }
  if (filters.recipient && filters.recipient !== "all") {
    query = query.eq("recipient_email", filters.recipient);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as MailboxMessage[];
}

export async function updateMailboxMessageRemote(params: {
  id: string;
  status?: MailboxStatus;
  adminNote?: string | null;
}): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.rpc("admin_update_mailbox_message", {
    p_id: params.id,
    p_status: params.status ?? null,
    p_admin_note: params.adminNote ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function getMailboxObjectSignedUrl(
  storagePath: string,
  expiresInSeconds = 300,
  fileName?: string,
): Promise<string | null> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.storage
    .from(MAILBOX_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds, {
      download: fileName || true,
    });
  if (error) {
    console.warn("[mailbox] signed URL failed", error);
    return null;
  }
  return data?.signedUrl ?? null;
}
