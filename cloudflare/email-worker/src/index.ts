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
const MAX_ATTACHMENTS = 20;
const MAX_RETRY_ATTEMPTS = 4;
const RETRYABLE_STATUSES = new Set([
  408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527,
]);

// Allowlist of passive/safe attachment MIME types. Active or scriptable types
// (text/html, image/svg+xml, application/xhtml+xml, text/javascript,
// application/javascript, text/xml, etc.) are forced to application/octet-stream.
const SAFE_ATTACHMENT_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/bmp",
  "image/tiff",
  "text/plain",
  "text/csv",
  "application/json",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/gzip",
  "application/octet-stream",
]);

function sanitizeAttachmentMimeType(mimeType: string | null | undefined): string {
  const normalized = (mimeType ?? "").split(";")[0].trim().toLowerCase();
  if (SAFE_ATTACHMENT_MIME_TYPES.has(normalized)) {
    return normalized;
  }
  return "application/octet-stream";
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function errorMessage(error: unknown): string {
  if (!error) return "";
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

function errorStatus(error: unknown): number | null {
  const record = error as Record<string, unknown> | null;
  if (!record || typeof record !== "object") return null;
  const status = Number(record.status ?? record.statusCode ?? record.code);
  return Number.isFinite(status) ? status : null;
}

function isRetryableError(error: unknown): boolean {
  const status = errorStatus(error);
  if (status && RETRYABLE_STATUSES.has(status)) return true;

  const text = errorMessage(error).toLowerCase();
  return (
    text.includes("timeout") ||
    text.includes("timed out") ||
    text.includes("fetch failed") ||
    text.includes("network") ||
    text.includes("cloudflare") ||
    text.includes("ssl handshake") ||
    text.includes("web server is down") ||
    text.includes("database timed out") ||
    text.includes("temporarily") ||
    text.includes("unexpected token '<'") ||
    /\b5(?:0[0-4]|2[0-7])\b/.test(text)
  );
}

function isDuplicateError(error: unknown): boolean {
  const status = errorStatus(error);
  if (status === 409) return true;

  const text = errorMessage(error).toLowerCase();
  return (
    text.includes("duplicate key") ||
    text.includes("already exists") ||
    text.includes("resource already exists") ||
    text.includes("23505")
  );
}

async function retryingFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = (init?.method ?? "GET").toUpperCase();
  const canRetry = method === "GET" || method === "HEAD";
  let lastResponse: Response | undefined;
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(input, init);
      if (!canRetry || !RETRYABLE_STATUSES.has(response.status) || attempt === MAX_RETRY_ATTEMPTS) {
        return response;
      }
      lastResponse = response;
    } catch (error) {
      lastError = error;
      if (!canRetry || attempt === MAX_RETRY_ATTEMPTS) {
        throw error;
      }
    }

    await sleep(Math.min(4_000, 400 * 2 ** (attempt - 1)));
  }

  if (lastResponse) return lastResponse;
  throw lastError ?? new Error("Supabase fetch failed before receiving a response");
}

async function retrySupabaseResult<T extends { error: unknown }>(
  label: string,
  fn: () => PromiseLike<T>,
): Promise<T> {
  let lastResult: T | undefined;

  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
    try {
      const result = await fn();
      lastResult = result;
      if (!isRetryableError(result.error) || attempt === MAX_RETRY_ATTEMPTS) {
        return result;
      }
      console.warn(`Mailbox ${label} retry ${attempt}/${MAX_RETRY_ATTEMPTS}`, result.error);
    } catch (error) {
      if (!isRetryableError(error) || attempt === MAX_RETRY_ATTEMPTS) {
        throw error;
      }
      console.warn(`Mailbox ${label} retry ${attempt}/${MAX_RETRY_ATTEMPTS}`, error);
    }

    await sleep(Math.min(8_000, 600 * 2 ** (attempt - 1)));
  }

  return lastResult!;
}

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

function attachmentBlob(attachment: Attachment, safeContentType: string): Blob | null {
  const content = attachment.content;
  if (typeof content === "string") {
    if (attachment.encoding === "base64") {
      try {
        const binary = atob(content.replace(/\s+/g, ""));
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
          bytes[index] = binary.charCodeAt(index);
        }
        return new Blob([bytes], { type: safeContentType });
      } catch (decodeError) {
        console.warn("Skipping malformed base64 attachment", {
          filename: attachment.filename ?? null,
          error: errorMessage(decodeError),
        });
        return null;
      }
    }
    return new Blob([content], { type: safeContentType });
  }
  const bytes = content instanceof Uint8Array ? content : new Uint8Array(content);
  return new Blob([bytes], { type: safeContentType });
}

async function uploadBlob(
  client: SupabaseClient,
  path: string,
  body: Blob,
  contentType: string,
): Promise<void> {
  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
    const { error } = await client.storage.from(MAILBOX_BUCKET).upload(path, body, {
      cacheControl: "3600",
      contentType,
      upsert: false,
    });
    if (!error || isDuplicateError(error)) return;
    if (!isRetryableError(error) || attempt === MAX_RETRY_ATTEMPTS) {
      throw new Error(errorMessage(error));
    }
    console.warn(`Mailbox storage upload retry ${attempt}/${MAX_RETRY_ATTEMPTS}`, {
      path,
      error: errorMessage(error),
    });
    await sleep(Math.min(8_000, 600 * 2 ** (attempt - 1)));
  }
}

async function mailboxMessageExists(client: SupabaseClient, mailboxId: string): Promise<boolean> {
  const { data, error } = await retrySupabaseResult(`message lookup ${mailboxId}`, () =>
    client.from("mailbox_messages").select("id").eq("id", mailboxId).maybeSingle(),
  );
  if (error) throw new Error(errorMessage(error));
  return Boolean(data?.id);
}

async function findExistingByProviderMessageId(
  client: SupabaseClient,
  providerMessageId: string,
  recipient: string,
): Promise<string | null> {
  const { data, error } = await retrySupabaseResult(`provider message lookup ${providerMessageId}`, () =>
    client
      .from("mailbox_messages")
      .select("id")
      .eq("provider_message_id", providerMessageId)
      .eq("recipient_email", recipient)
      .limit(1)
      .maybeSingle(),
  );
  if (error) throw new Error(errorMessage(error));
  return data?.id ? String(data.id) : null;
}

async function insertMailboxMessage(
  client: SupabaseClient,
  mailboxId: string,
  row: Record<string, unknown>,
): Promise<"inserted" | "duplicate"> {
  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
    const { error } = await client.from("mailbox_messages").insert(row);
    if (!error) return "inserted";

    if (isDuplicateError(error)) {
      if (await mailboxMessageExists(client, mailboxId)) {
        return "inserted";
      }
      return "duplicate";
    }

    if (isRetryableError(error)) {
      try {
        if (await mailboxMessageExists(client, mailboxId)) return "inserted";
      } catch (lookupError) {
        console.warn("Mailbox message insert lookup failed", lookupError);
      }
    }

    if (!isRetryableError(error) || attempt === MAX_RETRY_ATTEMPTS) {
      throw new Error(errorMessage(error));
    }
    console.warn(`Mailbox message insert retry ${attempt}/${MAX_RETRY_ATTEMPTS}`, {
      mailboxId,
      error: errorMessage(error),
    });
    await sleep(Math.min(8_000, 600 * 2 ** (attempt - 1)));
  }

  return "inserted";
}

async function attachmentRowsExist(client: SupabaseClient, rows: AttachmentInsert[]): Promise<boolean> {
  if (rows.length === 0) return true;
  const storagePaths = rows.map((row) => row.storage_path);
  const { data, error } = await retrySupabaseResult(`attachment lookup ${rows[0].message_id}`, () =>
    client
      .from("mailbox_attachments")
      .select("storage_path")
      .eq("message_id", rows[0].message_id)
      .in("storage_path", storagePaths),
  );
  if (error) throw new Error(errorMessage(error));
  return (data ?? []).length === rows.length;
}

async function insertAttachmentRows(client: SupabaseClient, rows: AttachmentInsert[]): Promise<void> {
  if (rows.length === 0) return;

  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt += 1) {
    const { error } = await client.from("mailbox_attachments").insert(rows);
    if (!error) return;

    if (isDuplicateError(error) || isRetryableError(error)) {
      try {
        if (await attachmentRowsExist(client, rows)) return;
      } catch (lookupError) {
        console.warn("Mailbox attachment insert lookup failed", lookupError);
      }
    }

    if (!isRetryableError(error) || attempt === MAX_RETRY_ATTEMPTS) {
      throw new Error(errorMessage(error));
    }
    console.warn(`Mailbox attachment insert retry ${attempt}/${MAX_RETRY_ATTEMPTS}`, {
      mailboxId: rows[0].message_id,
      error: errorMessage(error),
    });
    await sleep(Math.min(8_000, 600 * 2 ** (attempt - 1)));
  }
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
    return Response.json(
      { ok: true, service: "taskscare-mailbox-email" },
      { headers: { "X-Content-Type-Options": "nosniff" } },
    );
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
    let client: SupabaseClient | null = null;
    let insertedMessageId: string | null = null;
    const uploadedPaths: string[] = [];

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
      const allAttachments = parsed.attachments ?? [];
      const source = classifySource(subject, textBody, allAttachments);
      const providerMessageId = (parsed.messageId ?? message.headers.get("message-id") ?? "").trim() || null;
      const rawPath = `emails/${mailboxId}.eml`;
      client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch: retryingFetch },
      });

      // Deduplicate inbound emails by provider_message_id (idempotent no-op without rejecting)
      if (providerMessageId) {
        const existingId = await findExistingByProviderMessageId(client, providerMessageId, recipient);
        if (existingId) {
          console.log("Duplicate inbound email skipped", {
            providerMessageId,
            recipient,
            existingMailboxId: existingId,
          });
          return;
        }
      }

      await uploadBlob(client, rawPath, new Blob([rawBuffer], { type: "message/rfc822" }), "message/rfc822");
      uploadedPaths.push(rawPath);

      const insertOutcome = await insertMailboxMessage(client, mailboxId, {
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
        provider_message_id: providerMessageId,
        in_reply_to: parsed.inReplyTo ?? message.headers.get("in-reply-to"),
        reference_headers: parsed.references ?? message.headers.get("references"),
        received_at: safeDate(parsed.date ?? message.headers.get("date") ?? undefined),
      });

      if (insertOutcome === "duplicate") {
        // Concurrent duplicate hit a 23505 unique constraint — clean up orphaned .eml and succeed idempotently
        const { error: cleanupErr } = await client.storage.from(MAILBOX_BUCKET).remove([rawPath]);
        if (cleanupErr) {
          console.warn("Duplicate raw .eml cleanup failed", { rawPath, error: errorMessage(cleanupErr) });
        }
        console.log("Concurrent duplicate inbound email resolved idempotently", {
          providerMessageId,
          recipient,
        });
        return;
      }

      insertedMessageId = mailboxId;

      if (allAttachments.length > MAX_ATTACHMENTS) {
        console.warn("Mailbox attachment count exceeds cap; truncating", {
          mailboxId,
          total: allAttachments.length,
          cap: MAX_ATTACHMENTS,
        });
      }

      const attachmentRows: AttachmentInsert[] = [];
      for (const [index, attachment] of allAttachments.slice(0, MAX_ATTACHMENTS).entries()) {
        const fileName = sanitizeFilename(attachment.filename || `attachment-${index + 1}`);
        const safeContentType = sanitizeAttachmentMimeType(attachment.mimeType);
        const blob = attachmentBlob(attachment, safeContentType);
        if (!blob) {
          continue;
        }
        const storagePath = `attachments/${mailboxId}/${index + 1}-${fileName}`;
        await uploadBlob(client, storagePath, blob, safeContentType);
        uploadedPaths.push(storagePath);
        attachmentRows.push({
          message_id: mailboxId,
          file_name: attachment.filename || fileName,
          content_type: safeContentType,
          byte_size: blob.size,
          storage_path: storagePath,
          disposition: attachment.disposition,
          content_id: attachment.contentId ?? null,
        });
      }

      await insertAttachmentRows(client, attachmentRows);

      try {
        await forwardCopies(message, env.MAILBOX_FORWARD_TO, mailboxId);
      } catch (forwardError) {
        console.warn("Mailbox forward failed", forwardError);
      }
    } catch (error) {
      if (client) {
        let rowDeleted = !insertedMessageId;
        if (insertedMessageId) {
          try {
            const { error: rowCleanupError } = await client
              .from("mailbox_messages")
              .delete()
              .eq("id", insertedMessageId);
            if (rowCleanupError) {
              console.warn("Compensating mailbox_messages delete failed", {
                mailboxId: insertedMessageId,
                error: errorMessage(rowCleanupError),
              });
            } else {
              rowDeleted = true;
            }
          } catch (rowCleanupException) {
            console.warn("Compensating mailbox_messages delete threw", {
              mailboxId: insertedMessageId,
              error: errorMessage(rowCleanupException),
            });
          }
        }

        if (rowDeleted && uploadedPaths.length > 0) {
          try {
            const { error: storageCleanupError } = await client.storage
              .from(MAILBOX_BUCKET)
              .remove(uploadedPaths);
            if (storageCleanupError) {
              console.warn("Compensating storage object cleanup failed", {
                mailboxId,
                paths: uploadedPaths,
                error: errorMessage(storageCleanupError),
              });
            }
          } catch (storageCleanupException) {
            console.warn("Compensating storage object cleanup threw", {
              mailboxId,
              paths: uploadedPaths,
              error: errorMessage(storageCleanupException),
            });
          }
        }
      }

      console.error("Mailbox email processing failed", {
        mailboxId,
        recipient,
        error: error instanceof Error ? error.message : String(error),
      });
      message.setReject("TasksCare mailbox could not process this message.");
    }
  },
} satisfies ExportedHandler<Env>;
