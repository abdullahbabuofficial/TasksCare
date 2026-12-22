import { getSupabase } from "@/lib/supabase";
import type { SupportMessage } from "@/types/support";

const MSG_COLS =
  "id,ticket_id,author_id,author_role,body,internal,created_at,attachment_path,attachment_name,attachment_mime,attachment_size";

export const SUPPORT_ATTACHMENT_BUCKET = "support-attachments";
export const SUPPORT_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const SUPPORT_ATTACHMENT_ALLOWED_MIME = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "application/pdf",
];

export interface AttachmentInput {
  path: string;
  name: string;
  mime: string;
  size: number;
}

export async function listMessages(ticketId: string): Promise<SupportMessage[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("support_messages")
    .select(MSG_COLS)
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as SupportMessage[];
}

export async function postMessage(params: {
  ticketId: string;
  authorId: string;
  body: string;
  internal: boolean;
  attachment?: AttachmentInput | null;
}): Promise<SupportMessage> {
  const sb = getSupabase();
  const trimmed = params.body.trim();
  if (!trimmed && !params.attachment) {
    throw new Error("Message is empty");
  }
  if (trimmed.length > 10_000) throw new Error("Message too long (10000 char limit)");

  const { data, error } = await sb
    .from("support_messages")
    .insert({
      ticket_id: params.ticketId,
      author_id: params.authorId,
      author_role: "consultant",
      body: trimmed || (params.attachment ? "(attachment)" : ""),
      internal: params.internal,
      attachment_path: params.attachment?.path ?? null,
      attachment_name: params.attachment?.name ?? null,
      attachment_mime: params.attachment?.mime ?? null,
      attachment_size: params.attachment?.size ?? null,
    })
    .select(MSG_COLS)
    .single();
  if (error) throw error;
  return data as SupportMessage;
}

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
  const sb = getSupabase();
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

export async function getAttachmentSignedUrl(
  storagePath: string,
  expiresInSeconds = 300,
  options?: { download?: boolean | string },
): Promise<string | null> {
  const sb = getSupabase();
  const signedOptions =
    options?.download !== undefined ? { download: options.download } : undefined;
  const { data, error } = await sb.storage
    .from(SUPPORT_ATTACHMENT_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds, signedOptions);
  if (error) {
    console.warn("[support] signed url failed", error);
    return null;
  }
  return data?.signedUrl ?? null;
}

export async function deleteSupportAttachment(storagePath: string): Promise<void> {
  if (!storagePath) return;
  const sb = getSupabase();
  const { error } = await sb.storage
    .from(SUPPORT_ATTACHMENT_BUCKET)
    .remove([storagePath]);
  if (error) throw error;
}

export async function removeSupportMessageAttachment(messageId: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc("support_remove_message_attachment", {
    p_message: messageId,
  });
  if (error) throw error;
}
