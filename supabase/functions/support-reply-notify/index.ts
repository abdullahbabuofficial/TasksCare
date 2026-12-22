/**
 * Webhook target: when a consultant posts a non-internal reply on a
 * support ticket, send an FCM push to the ticket owner so they know to
 * open the app even if their browser/help dialog is closed.
 *
 * Wire as a Database Webhook (Database → Webhooks):
 *   - Table:    public.support_messages
 *   - Events:   INSERT
 *   - HTTP:     POST  https://<project>.functions.supabase.co/support-reply-notify
 *   - Headers:  x-task-push-secret: <TASK_PUSH_WEBHOOK_SECRET>
 *
 * Deploy with JWT verification OFF (the shared secret header authenticates):
 *   npx supabase functions deploy support-reply-notify --no-verify-jwt
 *
 * Secrets (Dashboard → Edge Functions → Secrets):
 *   SUPABASE_SERVICE_ROLE_KEY  (often auto)
 *   TASK_PUSH_WEBHOOK_SECRET   (same one used by task-available-notify)
 *   FCM_SERVER_KEY / FIREBASE_SERVER_KEY (Firebase Cloud Messaging legacy server key)
 */
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";

const baseHeaders: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...baseHeaders, "Content-Type": "application/json" },
  });
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

/** Constant-time comparison of the webhook secret to avoid timing side-channels. */
function secretMatches(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = new TextEncoder().encode(provided);
  const b = new TextEncoder().encode(expected);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function wantsSupportPush(platformSettings: unknown): boolean {
  const s = platformSettings as Record<string, unknown> | null | undefined;
  if (!s || typeof s !== "object") return true;
  if (s.notif_support === false) return false;
  if (s.notif_push === false) return false;
  return true;
}

function trimBody(input: string, max = 140): string {
  const t = input.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...baseHeaders, "Content-Type": "application/json", Allow: "POST" },
    });
  }

  const secret = Deno.env.get("TASK_PUSH_WEBHOOK_SECRET");
  const hdr = req.headers.get("x-task-push-secret");
  if (!secret || !secretMatches(hdr, secret)) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return jsonResponse({ error: "Invalid JSON" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  // Database Webhook payload shape: { type: "INSERT", record: { ...row }, ... }
  const record =
    (body.record as Record<string, unknown> | undefined) ??
    (body.new as Record<string, unknown> | undefined);
  if (!record || typeof record !== "object") {
    return jsonResponse({ error: "missing record" }, 400);
  }

  const authorRole = String(record.author_role ?? "");
  const internal = record.internal === true;
  const ticketId = String(record.ticket_id ?? "");
  const messageBody = String(record.body ?? "");

  if (authorRole !== "consultant") {
    return jsonResponse({ ok: true, skipped: "not_consultant" });
  }
  if (internal) {
    return jsonResponse({ ok: true, skipped: "internal" });
  }
  if (!ticketId) {
    return jsonResponse({ error: "missing ticket_id" }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  const fcmKey = Deno.env.get("FCM_SERVER_KEY") || Deno.env.get("FIREBASE_SERVER_KEY");
  if (!fcmKey) {
    console.warn("[support-reply-notify] FCM_SERVER_KEY / FIREBASE_SERVER_KEY missing — skipping send");
    return jsonResponse({ ok: true, skipped: "no_fcm_key" });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: ticket, error: tErr } = await admin
    .from("support_tickets")
    .select("id, user_id, subject")
    .eq("id", ticketId)
    .maybeSingle();
  if (tErr) {
    console.error("[support-reply-notify] ticket load error:", tErr);
    return jsonResponse({ error: "Failed to load ticket" }, 500);
  }
  if (!ticket) {
    return jsonResponse({ error: "ticket not found" }, 404);
  }

  const userId = ticket.user_id as string;

  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("id, status, platform_settings")
    .eq("id", userId)
    .maybeSingle();

  if (profileErr) {
    console.error("[support-reply-notify] profile load error:", profileErr);
    return jsonResponse({ error: "Failed to load user profile" }, 500);
  }

  if (!profile || profile.status !== "active") {
    return jsonResponse({ ok: true, skipped: "profile_inactive" });
  }
  if (!wantsSupportPush(profile.platform_settings)) {
    return jsonResponse({ ok: true, skipped: "user_opt_out" });
  }

  const { data: tokenRows, error: tokenErr } = await admin
    .from("user_push_tokens")
    .select("fcm_token")
    .eq("user_id", userId);

  if (tokenErr) {
    console.error("[support-reply-notify] push token load error:", tokenErr);
    return jsonResponse({ error: "Failed to load push tokens" }, 500);
  }

  const tokens = [
    ...new Set(
      (tokenRows ?? [])
        .map((r) => r.fcm_token as string)
        .filter((t) => typeof t === "string" && t.length > 20),
    ),
  ];

  if (!tokens.length) {
    return jsonResponse({ ok: true, sent: 0, reason: "no_tokens" });
  }

  const subject = String(ticket.subject ?? "Support");
  const title = `Reply about: ${subject}`;
  const text = trimBody(messageBody) || "You have a new reply from TasksCare support.";

  const dataPayload = {
    screen: "help",
    ticket_id: ticketId,
    click_action: "FLUTTER_NOTIFICATION_CLICK",
  };

  let sent = 0;
  let failed = 0;
  for (const batch of chunk(tokens, 500)) {
    try {
      const res = await fetch("https://fcm.googleapis.com/fcm/send", {
        method: "POST",
        headers: {
          Authorization: `key=${fcmKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          registration_ids: batch,
          notification: {
            title,
            body: text,
            sound: "default",
            icon: "ic_notification",
            tag: `support-${ticketId}`,
          },
          data: dataPayload,
          priority: "high",
        }),
        signal: AbortSignal.timeout(10_000),
      });

      if (!res.ok) {
        const t = await res.text().catch(() => "");
        if (res.status === 404 || res.status === 410) {
          console.error(
            `[support-reply-notify] Legacy FCM endpoint returned ${res.status} — the Legacy HTTP API is deprecated/retired; migrate to FCM HTTP v1 using a Firebase service account:`,
            t,
          );
        } else {
          console.error("[support-reply-notify] FCM error:", res.status, t);
        }
        failed += batch.length;
      } else {
        sent += batch.length;
      }
    } catch (fetchErr) {
      console.error("[support-reply-notify] FCM request failed:", fetchErr);
      failed += batch.length;
    }
  }

  return jsonResponse({ ok: true, sent, failed, ticket_id: ticketId, user_id: userId });
});
