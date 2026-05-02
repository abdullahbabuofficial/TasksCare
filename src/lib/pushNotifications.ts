import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { upsertPushTokenRemote } from "@/lib/api/mutationApi";
import { isNativeApp } from "@/lib/nativePlatform";

let listenersAttached = false;

/**
 * Registers FCM on Android/iOS when the user is a worker-type role and opted into task + push prefs.
 * Idempotent listener setup; safe to call when prefs or session change.
 */
export async function initWorkerPushNotifications(opts: {
  enabled: boolean;
  role: string;
}): Promise<void> {
  if (!isNativeApp() || !opts.enabled) return;
  if (opts.role !== "user" && opts.role !== "agent") return;

  const perm = await PushNotifications.requestPermissions();
  if (perm.receive !== "granted") return;

  if (!listenersAttached) {
    listenersAttached = true;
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
      const data = event.notification.data as Record<string, string> | undefined;
      const taskId = data?.task_id;
      window.dispatchEvent(
        new CustomEvent("taskcare:deeplink", {
          detail: { tab: "tasks", taskId: taskId || undefined },
        }),
      );
    });
  }

  await PushNotifications.register();
}
