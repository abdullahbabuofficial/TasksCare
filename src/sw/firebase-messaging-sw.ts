import { getApp, getApps, initializeApp } from "firebase/app";
import { getMessaging, onBackgroundMessage } from "firebase/messaging/sw";

interface SwFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

interface SwWindowClient {
  url: string;
  focused?: boolean;
  focus(): Promise<SwWindowClient>;
  postMessage(message: unknown): void;
}

interface SwNotificationEvent extends Event {
  notification: {
    data?: Record<string, unknown>;
    close(): void;
  };
  waitUntil(promise: Promise<unknown>): void;
}

interface SwGlobalScope {
  location: { origin: string };
  registration: {
    showNotification(
      title: string,
      options?: {
        body?: string;
        icon?: string;
        badge?: string;
        data?: Record<string, unknown>;
      },
    ): Promise<void>;
  };
  clients: {
    matchAll(options?: {
      type?: "window" | "worker" | "sharedworker" | "all";
      includeUncontrolled?: boolean;
    }): Promise<SwWindowClient[]>;
    openWindow(url: string): Promise<SwWindowClient | null>;
  };
  addEventListener(type: "notificationclick", listener: (event: SwNotificationEvent) => void): void;
}

declare const __TASKSCARE_FIREBASE_CONFIG__: SwFirebaseConfig;

const sw = globalThis as unknown as SwGlobalScope;
const cfg = __TASKSCARE_FIREBASE_CONFIG__;

if (cfg && cfg.apiKey && cfg.projectId && cfg.messagingSenderId && cfg.appId) {
  const app = getApps().length > 0 ? getApp() : initializeApp(cfg);
  const messaging = getMessaging(app);

  onBackgroundMessage(messaging, (payload) => {
    const title = payload.notification?.title || payload.data?.title || "TasksCare";
    const body = payload.notification?.body || payload.data?.body || "";
    const data: Record<string, unknown> = {
      ...(payload.data ?? {}),
      url: payload.fcmOptions?.link || payload.data?.url || "/",
    };

    void sw.registration.showNotification(title, {
      body,
      icon: "/android-chrome-192x192.png",
      badge: "/favicon-96x96.png",
      data,
    });
  });
}

sw.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = (event.notification.data ?? {}) as Record<string, string | undefined>;
  const rawUrl = data.url || "/";
  const targetUrl = rawUrl.startsWith("http")
    ? rawUrl
    : `${sw.location.origin}${rawUrl.startsWith("/") ? rawUrl : `/${rawUrl}`}`;

  event.waitUntil(
    (async () => {
      const windowClients = await sw.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of windowClients) {
        if (client.url.startsWith(sw.location.origin)) {
          await client.focus();
          client.postMessage({ type: "taskcare:push-click", data });
          return;
        }
      }

      if (sw.clients.openWindow) {
        await sw.clients.openWindow(targetUrl);
      }
    })(),
  );
});
