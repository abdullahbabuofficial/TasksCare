import PostalMime, { type Address, type Attachment } from "postal-mime";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

interface Env {
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  MAILBOX_ALLOWED_RECIPIENTS?: string;
  MAILBOX_FORWARD_TO?: string;
}

interface AttachmentInsert {
  message_id: string;
  file_name: string;
  content_type: string;
  byte_size: number;
  storage_path: string;
  disposition: string | null;
  content_id: string | null;
}

const MAILBOX_BUCKET = "mailbox-emails";
const DEFAULT_ALLOWED_RECIPIENTS = ["contacts@taskscare.com", "info@taskscare.com"];
const MAX_RAW_BYTES = 25 * 1024 * 1024;
const MAX_BODY_CHARS = 100_000;

function normalizeEmail(value: string | null | undefined): string {
  if (!value) return "";
  const match = value.match(/<([^>]+)>/);
  return (match?.[1] ?? value).trim().toLowerCase();
}

function allowedRecipients(env: Env): Set<string> {
  const configured = env.MAILBOX_ALLOWED_RECIPIENTS?.split(",")
    .map((item) => normalizeEmail(item))
    .filter(Boolean);
  return new Set(configured && configured.length > 0 ? configured : DEFAULT_ALLOWED_RECIPIENTS);
}

function firstMailbox(address?: Address | Address[]): { name: string | null; email: string | null } {
  const values = Array.isArray(address) ? address : address ? [address] : [];
  for (const value of values) {
    if ("address" in value && value.address) {
      return { name: value.name || null, email: normalizeEmail(value.address) || null };
    }
    if ("group" in value) {
      const nested = firstMailbox(value.group);
      if (nested.email) return nested;
    }
  }
  return { name: null, email: null };
}

function safeDate(value: string | undefined): string {
  if (!value) return new Date().toISOString();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function stripHtml(value: string): string {
  return value
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function truncate(value: string | undefined, maxChars: number): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return trimmed.length > maxChars ? trimmed.slice(0, maxChars) : trimmed;
}

function classifySource(subject: string, body: string | null, attachments: Attachment[]): "email" | "application" {
  const haystack = `${subject} ${body ?? ""} ${attachments.map((item) => item.filename ?? "").join(" ")}`.toLowerCase();
  return /\b(apply|application|resume|cv|career|job|hiring|candidate)\b/.test(haystack)
    ? "application"
    : "email";
}

function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  return (cleaned || "attachment").slice(0, 96);
}

async function streamToArrayBuffer(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<ArrayBuffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) throw new Error("message_too_large");
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged.buffer;
}

function attachmentBlob(attachment: Attachment): Blob {
  const content = attachment.content;
  if (typeof content === "string") {
    if (attachment.encoding === "base64") {
      const binary = atob(content);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }
      return new Blob([bytes], { type: attachment.mimeType || "application/octet-stream" });
    }
    return new Blob([content], { type: attachment.mimeType || "text/plain" });
  }
  const bytes = content instanceof Uint8Array ? content : new Uint8Array(content);
  return new Blob([bytes], { type: attachment.mimeType || "application/octet-stream" });
}

async function uploadBlob(
  client: SupabaseClient,
  path: string,
  body: Blob,
  contentType: string,
): Promise<void> {
  const { error } = await client.storage.from(MAILBOX_BUCKET).upload(path, body, {
    cacheControl: "3600",
    contentType,
    upsert: false,
  });
  if (error) throw new Error(error.message);
}

async function forwardCopies(message: ForwardableEmailMessage, forwardTo: string | undefined, mailboxId: string) {
  const recipients = forwardTo
    ?.split(",")
    .map((item) => normalizeEmail(item))
    .filter(Boolean);
  if (!recipients || recipients.length === 0) return;

  const headers = new Headers();
  headers.set("X-TasksCare-Mailbox-Id", mailboxId);
  for (const recipient of recipients) {
    await message.forward(recipient, headers);
  }
}

export default {
  async fetch(): Promise<Response> {
    return Response.json({ ok: true, service: "taskscare-mailbox-email" });
  },

  async email(message, env): Promise<void> {
    const recipient = normalizeEmail(message.to);
    if (!allowedRecipients(env).has(recipient)) {
      message.setReject("Recipient is not configured for the TasksCare mailbox.");
      return;
    }
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      message.setReject("Mailbox storage is not configured.");
      return;
    }

    const mailboxId = crypto.randomUUID();
    try {
      if (message.rawSize > MAX_RAW_BYTES) {
        message.setReject("Message is too large for the TasksCare mailbox.");
        return;
      }

      const rawBuffer = await streamToArrayBuffer(message.raw, MAX_RAW_BYTES);
      const parsed = await PostalMime.parse(rawBuffer, {
        attachmentEncoding: "arraybuffer",
        maxNestingDepth: 8,
      });
      const from = firstMailbox(parsed.from);
      const subject = truncate(parsed.subject, 500) ?? "(no subject)";
      const textBody = truncate(parsed.text || (parsed.html ? stripHtml(parsed.html) : undefined), MAX_BODY_CHARS);
      const htmlBody = truncate(parsed.html, MAX_BODY_CHARS);
      const preview = truncate(textBody ?? stripHtml(htmlBody ?? ""), 320);
      const source = classifySource(subject, textBody, parsed.attachments ?? []);
      const rawPath = `emails/${mailboxId}.eml`;
      const client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      await uploadBlob(client, rawPath, new Blob([rawBuffer], { type: "message/rfc822" }), "message/rfc822");

      const { error: insertError } = await client.from("mailbox_messages").insert({
        id: mailboxId,
        source,
        recipient_email: recipient,
        sender_email: from.email,
        sender_name: from.name,
        subject,
        preview,
        text_body: textBody,
        html_body: htmlBody,
        raw_storage_path: rawPath,
        provider_message_id: parsed.messageId ?? message.headers.get("message-id"),
        in_reply_to: parsed.inReplyTo ?? message.headers.get("in-reply-to"),
        reference_headers: parsed.references ?? message.headers.get("references"),
        received_at: safeDate(parsed.date ?? message.headers.get("date") ?? undefined),
      });
      if (insertError) throw new Error(insertError.message);

      const attachmentRows: AttachmentInsert[] = [];
      for (const [index, attachment] of (parsed.attachments ?? []).entries()) {
        const fileName = sanitizeFilename(attachment.filename || `attachment-${index + 1}`);
        const storagePath = `attachments/${mailboxId}/${index + 1}-${fileName}`;
        const blob = attachmentBlob(attachment);
        await uploadBlob(client, storagePath, blob, attachment.mimeType || "application/octet-stream");
        attachmentRows.push({
          message_id: mailboxId,
          file_name: attachment.filename || fileName,
          content_type: attachment.mimeType || "application/octet-stream",
          byte_size: blob.size,
          storage_path: storagePath,
          disposition: attachment.disposition,
          content_id: attachment.contentId ?? null,
        });
      }

      if (attachmentRows.length > 0) {
        const { error: attachmentError } = await client.from("mailbox_attachments").insert(attachmentRows);
        if (attachmentError) throw new Error(attachmentError.message);
      }

      try {
        await forwardCopies(message, env.MAILBOX_FORWARD_TO, mailboxId);
      } catch (forwardError) {
        console.warn("Mailbox forward failed", forwardError);
      }
    } catch (error) {
      console.error("Mailbox email processing failed", {
        mailboxId,
        recipient,
        error: error instanceof Error ? error.message : String(error),
      });
      message.setReject("TasksCare mailbox could not process this message.");
    }
  },
} satisfies ExportedHandler<Env>;
