/**
 * Webhook target: when a task becomes available, send FCM to workers who opted in.
 *
 * Deploy with JWT verification OFF (Database Webhook uses a shared secret header):
 *   npx supabase functions deploy task-available-notify --no-verify-jwt
 *
 * Secrets (Dashboard → Edge Functions):
 *   SUPABASE_SERVICE_ROLE_KEY  (often auto)
 *   TASK_PUSH_WEBHOOK_SECRET   (generate a long random string; same value in webhook config if supported)
 *   FCM_SERVER_KEY / FIREBASE_SERVER_KEY (Firebase Console → Project settings → Cloud Messaging → Server key)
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

  const fcmKey = Deno.env.get("FCM_SERVER_KEY") || Deno.env.get("FIREBASE_SERVER_KEY");
  if (!fcmKey) {
    console.warn("[task-available-notify] FCM_SERVER_KEY / FIREBASE_SERVER_KEY not set — skipping send");
    return jsonResponse({ ok: true, skipped: true, reason: "no_fcm_key" });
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

  const taskId =
    (body.task_id as string) ||
    ((body.record as Record<string, unknown> | undefined)?.id as string) ||
    ((body.new as Record<string, unknown> | undefined)?.id as string);

  if (!taskId || typeof taskId !== "string") {
    return jsonResponse({ error: "task_id required" }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: task, error: taskErr } = await admin
    .from("tasks")
    .select("id, title, status, slots_available")
    .eq("id", taskId)
    .maybeSingle();

  if (taskErr) {
    console.error("[task-available-notify] task load error:", taskErr);
    return jsonResponse({ error: "Failed to load task" }, 500);
  }
  if (!task) {
    return jsonResponse({ error: "Task not found" }, 404);
  }

  if (task.status !== "available") {
    return jsonResponse({ ok: true, skipped: true, reason: "not_available" });
  }

  const title = "New task available";
  const bodyText = String(task.title ?? "Open the app to view and earn.");

  // Paginate user_push_tokens to avoid PostgREST default 1000-row truncation
  const TOKEN_PAGE_SIZE = 500;
  const tokenRows: Array<{ fcm_token: string; user_id: string }> = [];
  for (let offset = 0; ; offset += TOKEN_PAGE_SIZE) {
    const { data: page, error: tokErr } = await admin
      .from("user_push_tokens")
      .select("fcm_token, user_id")
      .order("id", { ascending: true })
      .range(offset, offset + TOKEN_PAGE_SIZE - 1);

    if (tokErr) {
      console.error("[task-available-notify] push token load error:", tokErr);
      return jsonResponse({ error: "Failed to load push tokens" }, 500);
    }

    if (!page || page.length === 0) {
      break;
    }

    for (const row of page) {
      if (typeof row.fcm_token === "string" && row.fcm_token.length > 20 && typeof row.user_id === "string") {
        tokenRows.push({ fcm_token: row.fcm_token, user_id: row.user_id });
      }
    }

    if (page.length < TOKEN_PAGE_SIZE) {
      break;
    }
  }

  if (!tokenRows.length) {
    return jsonResponse({ ok: true, sent: 0, reason: "no_tokens" });
  }

  // Chunk profile lookups in batches of 100 to prevent HTTP 414 URI Too Long
  const userIds = [...new Set(tokenRows.map((r) => r.user_id))];
  const profileById = new Map<
    string,
    { id: string; role: string; status: string; tasks_disabled: boolean | null; platform_settings: unknown }
  >();

  for (const idBatch of chunk(userIds, 100)) {
    const { data: profiles, error: profErr } = await admin
      .from("profiles")
      .select("id, role, status, tasks_disabled, platform_settings")
      .in("id", idBatch);

    if (profErr) {
      console.error("[task-available-notify] profiles load error:", profErr);
      return jsonResponse({ error: "Failed to load user profiles" }, 500);
    }

    for (const p of profiles ?? []) {
      profileById.set(p.id as string, {
        id: p.id as string,
        role: String(p.role ?? ""),
        status: String(p.status ?? ""),
        tasks_disabled: p.tasks_disabled as boolean | null,
        platform_settings: p.platform_settings,
      });
    }
  }

  const eligibleTokenSet = new Set<string>();
  for (const row of tokenRows) {
    const p = profileById.get(row.user_id);
    if (!p) continue;
    if (p.status !== "active") continue;
    if (p.role !== "user" && p.role !== "agent") continue;
    if (p.tasks_disabled === true) continue;
    if (!wantsTaskPush(p.platform_settings)) continue;
    eligibleTokenSet.add(row.fcm_token);
  }

  const tokens = [...eligibleTokenSet];
  if (!tokens.length) {
    return jsonResponse({ ok: true, sent: 0, reason: "no_eligible_tokens" });
  }

  let sent = 0;
  let failed = 0;
  const dataPayload = {
    task_id: task.id as string,
    screen: "tasks",
    click_action: "FLUTTER_NOTIFICATION_CLICK",
  };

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
            body: bodyText,
            sound: "default",
            icon: "ic_notification",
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
            `[task-available-notify] Legacy FCM endpoint returned ${res.status} — the Legacy HTTP API is deprecated/retired; migrate to FCM HTTP v1 using a Firebase service account:`,
            t,
          );
        } else {
          console.error("[task-available-notify] FCM error:", res.status, t);
        }
        failed += batch.length;
      } else {
        sent += batch.length;
      }
    } catch (fetchErr) {
      console.error("[task-available-notify] FCM request failed:", fetchErr);
      failed += batch.length;
    }
  }

  return jsonResponse({ ok: true, sent, failed, task_id: taskId });
});
