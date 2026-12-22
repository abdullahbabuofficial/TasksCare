/**
 * Webhook target: when a task becomes available, send FCM to workers who opted in.
 *
 * Deploy with JWT verification OFF (Database Webhook uses a shared secret header):
 *   npx supabase functions deploy task-available-notify --no-verify-jwt
 *
 * Secrets (Dashboard → Edge Functions):
 *   SUPABASE_SERVICE_ROLE_KEY  (often auto)
 *   TASK_PUSH_WEBHOOK_SECRET   (generate a long random string; same value in webhook config if supported)
 *   FCM_SERVER_KEY             (Firebase Console → Project settings → Cloud Messaging → Server key)
 */
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-task-push-secret",
  "X-Content-Type-Options": "nosniff",
};

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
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

function wantsTaskPush(platformSettings: unknown): boolean {
  const s = platformSettings as Record<string, unknown> | null | undefined;
  if (!s || typeof s !== "object") return true;
  if (s.notif_tasks === false) return false;
  if (s.notif_push === false) return false;
  return true;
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

  const fcmKey = Deno.env.get("FCM_SERVER_KEY");
  if (!fcmKey) {
    console.warn("[task-available-notify] FCM_SERVER_KEY not set — skipping send");
    return new Response(JSON.stringify({ ok: true, skipped: true, reason: "no_fcm_key" }), {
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

  const taskId =
    (body.task_id as string) ||
    ((body.record as Record<string, unknown> | undefined)?.id as string) ||
    ((body.new as Record<string, unknown> | undefined)?.id as string);

  if (!taskId || typeof taskId !== "string") {
    return new Response(JSON.stringify({ error: "task_id required" }), {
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

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: task, error: taskErr } = await admin
    .from("tasks")
    .select("id, title, status, slots_available")
    .eq("id", taskId)
    .maybeSingle();

  if (taskErr || !task) {
    console.error("[task-available-notify] task load:", taskErr);
    return new Response(JSON.stringify({ error: "Task not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (task.status !== "available") {
    return new Response(JSON.stringify({ ok: true, skipped: true, reason: "not_available" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const title = "New task available";
  const bodyText = String(task.title ?? "Open the app to view and earn.");

  const { data: tokenRows, error: tokErr } = await admin
    .from("user_push_tokens")
    .select("fcm_token, user_id");

  if (tokErr || !tokenRows?.length) {
    return new Response(JSON.stringify({ ok: true, sent: 0, reason: "no_tokens" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const userIds = [...new Set(tokenRows.map((r) => r.user_id as string))];
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, role, status, tasks_disabled, platform_settings")
    .in("id", userIds);

  const profileById = new Map((profiles ?? []).map((p) => [p.id as string, p]));

  const tokens: string[] = [];
  for (const row of tokenRows) {
    const uid = row.user_id as string;
    const p = profileById.get(uid);
    if (!p) continue;
    if (p.status !== "active") continue;
    if (p.role !== "user" && p.role !== "agent") continue;
    if (p.tasks_disabled === true) continue;
    if (!wantsTaskPush(p.platform_settings)) continue;
    tokens.push(row.fcm_token as string);
  }

  if (!tokens.length) {
    return new Response(JSON.stringify({ ok: true, sent: 0, reason: "no_eligible_tokens" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let sent = 0;
  const dataPayload = {
    task_id: task.id as string,
    screen: "tasks",
    click_action: "FLUTTER_NOTIFICATION_CLICK",
  };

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
          body: bodyText,
          sound: "default",
          icon: "ic_notification",
        },
        data: dataPayload,
        priority: "high",
      }),
    });

    if (!res.ok) {
      const t = await res.text();
      console.error("[task-available-notify] FCM error:", res.status, t);
    } else {
      sent += batch.length;
    }
  }

  return new Response(JSON.stringify({ ok: true, sent, task_id: taskId }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
