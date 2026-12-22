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
 *   FCM_SERVER_KEY             (Firebase Cloud Messaging legacy server key)
 */
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-task-push-secret",
  "X-Content-Type-Options": "nosniff",
};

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
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const secret = Deno.env.get("TASK_PUSH_WEBHOOK_SECRET");
  const hdr = req.headers.get("x-task-push-secret");
  if (!secret || !secretMatches(hdr, secret)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Database Webhook payload shape: { type: "INSERT", record: { ...row }, ... }
  const record =
    (body.record as Record<string, unknown> | undefined) ??
    (body.new as Record<string, unknown> | undefined);
  if (!record) {
    return new Response(JSON.stringify({ error: "missing record" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const authorRole = String(record.author_role ?? "");
  const internal = record.internal === true;
  const ticketId = String(record.ticket_id ?? "");
  const messageBody = String(record.body ?? "");

  if (authorRole !== "consultant") {
    return new Response(JSON.stringify({ ok: true, skipped: "not_consultant" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (internal) {
    return new Response(JSON.stringify({ ok: true, skipped: "internal" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!ticketId) {
    return new Response(JSON.stringify({ error: "missing ticket_id" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    return new Response(JSON.stringify({ error: "Server misconfigured" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const fcmKey = Deno.env.get("FCM_SERVER_KEY");
  if (!fcmKey) {
    console.warn("[support-reply-notify] FCM_SERVER_KEY missing — skipping send");
    return new Response(JSON.stringify({ ok: true, skipped: "no_fcm_key" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: ticket, error: tErr } = await admin
    .from("support_tickets")
    .select("id, user_id, subject")
    .eq("id", ticketId)
    .maybeSingle();
  if (tErr || !ticket) {
    console.error("[support-reply-notify] ticket load:", tErr);
    return new Response(JSON.stringify({ error: "ticket not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const userId = ticket.user_id as string;

  const { data: profile } = await admin
    .from("profiles")
    .select("id, status, platform_settings")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || profile.status !== "active") {
    return new Response(JSON.stringify({ ok: true, skipped: "profile_inactive" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!wantsSupportPush(profile.platform_settings)) {
    return new Response(JSON.stringify({ ok: true, skipped: "user_opt_out" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const { data: tokenRows } = await admin
    .from("user_push_tokens")
    .select("fcm_token")
    .eq("user_id", userId);

  const tokens = (tokenRows ?? [])
    .map((r) => r.fcm_token as string)
    .filter((t) => typeof t === "string" && t.length > 20);

  if (!tokens.length) {
    return new Response(JSON.stringify({ ok: true, sent: 0, reason: "no_tokens" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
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
  for (const batch of chunk(tokens, 500)) {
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
    });

    if (!res.ok) {
      const t = await res.text();
      console.error("[support-reply-notify] FCM error:", res.status, t);
    } else {
      sent += batch.length;
    }
  }

  return new Response(
    JSON.stringify({ ok: true, sent, ticket_id: ticketId, user_id: userId }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
