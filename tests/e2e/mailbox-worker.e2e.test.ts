import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import mailboxWorker from "../../cloudflare/email-worker/src/index";
import {
  createAuthUserWithRetry,
  createLiveClient,
  retrySupabaseResult,
  signInWithPasswordWithRetry,
} from "./supabaseRetry";

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "https://zrkulovinrubcegrnxwv.supabase.co";
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SHOULD_RUN = Boolean(ANON_KEY && SERVICE_ROLE_KEY);

const MAILBOX_BUCKET = "mailbox-emails";
const suite = SHOULD_RUN ? describe : describe.skip;

if (!SHOULD_RUN) {
  console.warn(
    "[mailbox-worker.e2e] skipped - set SUPABASE_SERVICE_ROLE_KEY and VITE_SUPABASE_ANON_KEY to enable.",
  );
}

interface TestEmailMessage {
  to: string;
  raw: ReadableStream<Uint8Array>;
  rawSize: number;
  headers: Headers;
  rejected: string | null;
  forwardedTo: string[];
  setReject(reason: string): void;
  forward(recipient: string): Promise<void>;
}

function rawStream(raw: string): { stream: ReadableStream<Uint8Array>; size: number } {
  const bytes = new TextEncoder().encode(raw);
  return {
    size: bytes.byteLength,
    stream: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }),
  };
}

function makeMessage(params: { to: string; raw: string; messageId: string }): TestEmailMessage {
  const body = rawStream(params.raw);
  return {
    to: params.to,
    raw: body.stream,
    rawSize: body.size,
    headers: new Headers({
      date: new Date().toUTCString(),
      "message-id": params.messageId,
    }),
    rejected: null,
    forwardedTo: [],
    setReject(reason: string) {
      this.rejected = reason;
    },
    async forward(recipient: string) {
      this.forwardedTo.push(recipient);
    },
  };
}

function simpleEmail(params: { to: string; token: string; messageId: string; subject: string }): string {
  return [
    `From: TasksCare Mailbox E2E <mailbox-e2e-${params.token.toLowerCase()}@taskscare.com>`,
    `To: <${params.to}>`,
    `Subject: ${params.subject}`,
    `Message-ID: ${params.messageId}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    "TasksCare mailbox production E2E test.",
    `Token: ${params.token}`,
    `Recipient: ${params.to}`,
  ].join("\r\n");
}

function emailWithAttachment(params: {
  to: string;
  token: string;
  messageId: string;
  subject: string;
}): string {
  const boundary = `----TasksCareMailboxE2E${params.token}`;
  const attachment = Buffer.from(`Resume attachment for ${params.token}`, "utf8").toString("base64");
  return [
    `From: TasksCare Applicant E2E <applicant-${params.token.toLowerCase()}@taskscare.com>`,
    `To: <${params.to}>`,
    `Subject: ${params.subject}`,
    `Message-ID: ${params.messageId}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    `Application body for ${params.token}. Please review the attached resume.`,
    `--${boundary}`,
    'Content-Type: text/plain; name="resume.txt"',
    'Content-Disposition: attachment; filename="resume.txt"',
    "Content-Transfer-Encoding: base64",
    "",
    attachment,
    `--${boundary}--`,
  ].join("\r\n");
}

suite("mailbox worker e2e (live Supabase)", () => {
  const token = `TCMAIL${Date.now()}`;
  const subjectPrefix = `TasksCare mailbox E2E ${token}`;
  const password = `E2e_mailbox_${token}!`;
  const adminEmail = `e2e-mailbox-admin-${token.toLowerCase()}@example.com`;
  const providerIds = {
    contacts: `<${token}.contacts@taskscare.com>`,
    info: `<${token}.info@taskscare.com>`,
    rejected: `<${token}.rejected@taskscare.com>`,
  };

  let service: SupabaseClient;
  let adminClient: SupabaseClient;
  let anonClient: SupabaseClient;
  let adminUserId = "";
  const messageIds: string[] = [];
  const storagePaths: string[] = [];

  const workerEnv = {
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_ROLE_KEY ?? "",
    MAILBOX_ALLOWED_RECIPIENTS: "contacts@taskscare.com,info@taskscare.com",
  };

  beforeAll(async () => {
    service = createLiveClient(SUPABASE_URL, SERVICE_ROLE_KEY!);
    anonClient = createLiveClient(SUPABASE_URL, ANON_KEY!);
    adminClient = createLiveClient(SUPABASE_URL, ANON_KEY!);

    adminUserId = await createAuthUserWithRetry(service, {
      email: adminEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: `Mailbox E2E ${token}` },
    });

    const { error: profileError } = await retrySupabaseResult("promote mailbox admin user", () =>
      service
        .from("profiles")
        .update({ role: "admin", status: "active" })
        .eq("id", adminUserId),
    );
    expect(profileError, "promote mailbox admin user").toBeNull();

    await signInWithPasswordWithRetry(adminClient, adminEmail, password);
  }, 90_000);

  afterAll(async () => {
    if (!service) return;

    const { data: createdMessages } = await retrySupabaseResult("mailbox cleanup lookup", () =>
      service
        .from("mailbox_messages")
        .select("id, raw_storage_path, mailbox_attachments(storage_path)")
        .like("subject", `${subjectPrefix}%`),
    );

    const paths = new Set(storagePaths);
    const ids = new Set(messageIds);
    for (const message of createdMessages ?? []) {
      ids.add(message.id);
      if (message.raw_storage_path) paths.add(message.raw_storage_path);
      for (const attachment of message.mailbox_attachments ?? []) {
        if (attachment.storage_path) paths.add(attachment.storage_path);
      }
    }

    if (paths.size > 0) {
      await service.storage.from(MAILBOX_BUCKET).remove([...paths]);
    }
    if (ids.size > 0) {
      await service
        .from("audit_log")
        .delete()
        .in("target_id", [...ids]);
      await service
        .from("mailbox_attachments")
        .delete()
        .in("message_id", [...ids]);
      await service
        .from("mailbox_messages")
        .delete()
        .in("id", [...ids]);
    }
    if (adminUserId) {
      await service.from("audit_log").delete().eq("actor_id", adminUserId);
      await service.auth.admin.deleteUser(adminUserId);
      await service.from("profiles").delete().eq("id", adminUserId);
    }
  }, 90_000);

  it("rejects recipients that are not configured for the mailbox", async () => {
    const subject = `${subjectPrefix} rejected`;
    const message = makeMessage({
      to: "billing@taskscare.com",
      messageId: providerIds.rejected,
      raw: simpleEmail({
        to: "billing@taskscare.com",
        token,
        messageId: providerIds.rejected,
        subject,
      }),
    });

    await mailboxWorker.email(message, workerEnv);

    expect(message.rejected).toMatch(/not configured/i);
    const { data, error } = await retrySupabaseResult("rejected recipient mailbox lookup", () =>
      service
        .from("mailbox_messages")
        .select("id")
        .eq("provider_message_id", providerIds.rejected),
    );
    expect(error).toBeNull();
    expect(data ?? []).toHaveLength(0);
  });

  it("stores routed emails, raw .eml files, and attachments", async () => {
    const cases = [
      {
        key: "contacts",
        to: "contacts@taskscare.com",
        messageId: providerIds.contacts,
        expectedSource: "email",
        raw: simpleEmail({
          to: "contacts@taskscare.com",
          token,
          messageId: providerIds.contacts,
          subject: `${subjectPrefix} contacts`,
        }),
      },
      {
        key: "info",
        to: "info@taskscare.com",
        messageId: providerIds.info,
        expectedSource: "application",
        raw: emailWithAttachment({
          to: "info@taskscare.com",
          token,
          messageId: providerIds.info,
          subject: `${subjectPrefix} Application resume`,
        }),
      },
    ];

    for (const item of cases) {
      const message = makeMessage({ to: item.to, raw: item.raw, messageId: item.messageId });
      await mailboxWorker.email(message, workerEnv);
      expect(message.rejected, item.key).toBeNull();
    }

    const { data: messages, error } = await retrySupabaseResult("mailbox rows lookup", () =>
      service
        .from("mailbox_messages")
        .select(
          "id, source, recipient_email, sender_email, subject, preview, text_body, raw_storage_path, provider_message_id, status",
        )
        .in("provider_message_id", [providerIds.contacts, providerIds.info])
        .order("recipient_email", { ascending: true }),
    );

    expect(error, "mailbox rows lookup").toBeNull();
    expect(messages ?? []).toHaveLength(2);

    for (const item of cases) {
      const row = messages!.find((message) => message.provider_message_id === item.messageId);
      expect(row, item.key).toBeTruthy();
      expect(row!.recipient_email).toBe(item.to);
      expect(row!.source).toBe(item.expectedSource);
      expect(row!.status).toBe("new");
      expect(row!.subject).toContain(subjectPrefix);
      expect(row!.preview).toContain(token);
      expect(row!.raw_storage_path).toMatch(/^emails\/.+\.eml$/);
      messageIds.push(row!.id);
      storagePaths.push(row!.raw_storage_path!);

      const { data: rawObject, error: rawError } = await retrySupabaseResult(`raw download ${item.key}`, () =>
        service.storage
          .from(MAILBOX_BUCKET)
          .download(row!.raw_storage_path!),
      );
      expect(rawError, `raw download ${item.key}`).toBeNull();
      expect(await rawObject!.text()).toContain(token);
    }

    const infoRow = messages!.find((message) => message.provider_message_id === providerIds.info)!;
    const { data: attachments, error: attachmentError } = await retrySupabaseResult("attachment lookup", () =>
      service
        .from("mailbox_attachments")
        .select("file_name, content_type, byte_size, storage_path")
        .eq("message_id", infoRow.id),
    );

    expect(attachmentError, "attachment lookup").toBeNull();
    expect(attachments ?? []).toHaveLength(1);
    expect(attachments![0].file_name).toBe("resume.txt");
    expect(Number(attachments![0].byte_size)).toBeGreaterThan(0);
    storagePaths.push(attachments![0].storage_path);

    const { data: attachmentObject, error: downloadError } = await retrySupabaseResult("attachment download", () =>
      service.storage
        .from(MAILBOX_BUCKET)
        .download(attachments![0].storage_path),
    );
    expect(downloadError, "attachment download").toBeNull();
    expect(await attachmentObject!.text()).toContain(`Resume attachment for ${token}`);
  }, 90_000);

  it("enforces admin-only mailbox reads and supports admin triage updates", async () => {
    const { data: anonRows, error: anonError } = await retrySupabaseResult("anon mailbox read", () =>
      anonClient
        .from("mailbox_messages")
        .select("id")
        .in("provider_message_id", [providerIds.contacts, providerIds.info]),
    );
    if (anonError) {
      expect(anonError.message).toMatch(/permission|policy|row-level security|not allowed|schema/i);
    } else {
      expect(anonRows ?? []).toHaveLength(0);
    }

    const { data: adminRows, error: adminReadError } = await retrySupabaseResult("admin mailbox read", () =>
      adminClient
        .from("mailbox_messages")
        .select("id, provider_message_id, status, raw_storage_path, mailbox_attachments(id, storage_path)")
        .in("provider_message_id", [providerIds.contacts, providerIds.info])
        .order("received_at", { ascending: false }),
    );

    expect(adminReadError, "admin mailbox read").toBeNull();
    expect(adminRows ?? []).toHaveLength(2);
    expect(adminRows!.some((row) => (row.mailbox_attachments ?? []).length === 1)).toBe(true);

    const target = adminRows!.find((row) => row.provider_message_id === providerIds.contacts)!;
    const { data: signed, error: signedError } = await retrySupabaseResult("admin raw signed URL", () =>
      adminClient.storage
        .from(MAILBOX_BUCKET)
        .createSignedUrl(target.raw_storage_path!, 60),
    );
    expect(signedError, "admin raw signed URL").toBeNull();
    expect(signed?.signedUrl).toContain("/storage/v1/object/sign/mailbox-emails/");

    const note = `Mailbox E2E note ${token}`;
    const { error: updateError } = await retrySupabaseResult("admin triage update", () =>
      adminClient.rpc("admin_update_mailbox_message", {
        p_id: target.id,
        p_status: "read",
        p_admin_note: note,
      }),
    );
    expect(updateError, "admin triage update").toBeNull();

    const { data: updated, error: updatedError } = await retrySupabaseResult("updated mailbox lookup", () =>
      service
        .from("mailbox_messages")
        .select("status, admin_note")
        .eq("id", target.id)
        .single(),
    );
    expect(updatedError, "updated mailbox lookup").toBeNull();
    expect(updated!.status).toBe("read");
    expect(updated!.admin_note).toBe(note);

    const { data: auditRows, error: auditError } = await retrySupabaseResult("mailbox audit lookup", () =>
      service
        .from("audit_log")
        .select("action, target_table, target_id")
        .eq("target_id", target.id)
        .eq("action", "mailbox_message_update"),
    );
    expect(auditError, "mailbox audit lookup").toBeNull();
    expect(auditRows ?? []).toHaveLength(1);
    expect(auditRows![0].target_table).toBe("mailbox_messages");
  }, 90_000);
});
