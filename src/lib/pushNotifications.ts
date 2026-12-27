import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { toast } from "sonner";
import { upsertPushTokenRemote } from "@/lib/api/mutationApi";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import { fcmVapidKey, getFirebaseMessaging, isFirebaseWebConfigured } from "@/lib/firebase";
import { isNativeApp } from "@/lib/nativePlatform";

let nativeListenersAttached = false;
let webListenersAttached = false;
let webPermissionAttempted = false;
let activeWebFcmToken: string | null = null;
let webRegistrationInFlight: Promise<void> | null = null;

function dispatchDeepLink(data: Record<string, string | undefined> | undefined): void {
  if (!data) return;
  const tab = data.tab || (data.task_id ? "tasks" : data.ticket_id ? "support" : undefined);
  const taskId = data.task_id;
  if (!tab && !taskId) return;
  window.dispatchEvent(
    new CustomEvent("taskcare:deeplink", {
      detail: { tab: tab || "tasks", taskId: taskId || undefined },
    }),
  );
}

async function initNativePushNotifications(role: string): Promise<void> {
  if (role !== "user" && role !== "agent") return;

  const perm = await PushNotifications.requestPermissions();
  if (perm.receive !== "granted") return;

  if (!nativeListenersAttached) {
    nativeListenersAttached = true;
    await PushNotifications.addListener("registration", async (token) => {
      try {
        await upsertPushTokenRemote(token.value, Capacitor.getPlatform());
      } catch (e) {
        console.warn("[push] upsert token failed:", e);
      }
    });

    await PushNotifications.addListener("registrationError", (err) => {
      console.warn("[push] registration error:", err);
    });

    await PushNotifications.addListener("pushNotificationActionPerformed", (event) => {
      const data = event.notification.data as Record<string, string | undefined> | undefined;
      dispatchDeepLink(data);
    });
  }

  await PushNotifications.register();
}

async function initWebPushNotifications(): Promise<void> {
  if (typeof window === "undefined" || !window.isSecureContext) return;
  if (!("Notification" in window) || !("serviceWorker" in navigator)) return;
  if (!isFirebaseWebConfigured()) return;

  if (Notification.permission === "denied") return;

  let permission: NotificationPermission = Notification.permission;
  if (permission === "default") {
    if (webPermissionAttempted) return;
    webPermissionAttempted = true;
    try {
      permission = await Notification.requestPermission();
    } catch {
      return;
    }
  }
  if (permission !== "granted") return;

  const messaging = await getFirebaseMessaging();
  if (!messaging) return;

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
    scope: "/",
  });
  await navigator.serviceWorker.ready;

  const { getToken, onMessage } = await import("firebase/messaging");

  if (!webListenersAttached) {
    webListenersAttached = true;
    onMessage(messaging, (payload) => {
      const title = payload.notification?.title || payload.data?.title || "TasksCare";
      const body = payload.notification?.body || payload.data?.body;
      const data = payload.data as Record<string, string | undefined> | undefined;
      toast(title, {
        description: body,
        action:
          data?.task_id || data?.ticket_id || data?.tab
            ? {
                label: "Open",
                onClick: () => dispatchDeepLink(data),
              }
            : undefined,
      });
    });

    navigator.serviceWorker.addEventListener("message", (event: MessageEvent) => {
      const msg = event.data as
        | { type?: string; data?: Record<string, string | undefined> }
        | undefined;
      if (msg?.type === "taskcare:push-click") {
        dispatchDeepLink(msg.data);
      }
    });
  }

  const token = await getToken(messaging, {
    vapidKey: fcmVapidKey,
    serviceWorkerRegistration: registration,
  });

  if (token && token !== activeWebFcmToken) {
    await upsertPushTokenRemote(token, "web");
    activeWebFcmToken = token;
  }
}

/**
 * Registers FCM on native Android/iOS (Capacitor) or Web browsers (Firebase Messaging + SW)
 * when the authenticated user has push notifications enabled. Idempotent and safe to re-run.
 */
export async function initWorkerPushNotifications(opts: {
  enabled: boolean;
  role: string;
}): Promise<void> {
  if (!opts.enabled) return;

  if (isNativeApp()) {
    await initNativePushNotifications(opts.role);
    return;
  }

  if (webRegistrationInFlight) {
    return webRegistrationInFlight;
  }

  webRegistrationInFlight = initWebPushNotifications()
    .catch((err) => {
      console.warn("[push] web FCM registration skipped:", err);
    })
    .finally(() => {
      webRegistrationInFlight = null;
    });

  return webRegistrationInFlight;
}

/**
 * Removes only this browser's active FCM web token on sign-out without clearing
 * tokens registered on other devices (such as the user's Android app).
 */
export async function cleanupWebPushOnSignOut(): Promise<void> {
  const tokenToRemove = activeWebFcmToken;
  activeWebFcmToken = null;
  webPermissionAttempted = false;

  if (!tokenToRemove) return;

  try {
    const sb = getSupabaseBrowserClient();
    await sb.from("user_push_tokens").delete().eq("fcm_token", tokenToRemove);
  } catch (err) {
    console.warn("[push] failed to delete web push token row:", err);
  }

  try {
    const messaging = await getFirebaseMessaging();
    if (messaging) {
      const { deleteToken } = await import("firebase/messaging");
      await deleteToken(messaging);
    }
  } catch {
    // best-effort token revoke
  }
}
