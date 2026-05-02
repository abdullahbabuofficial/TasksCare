/**
 * SupportLauncher
 * ---------------
 * Persistent floating action button that opens the live-chat dialog
 * from anywhere inside the signed-in app. Renders an unread badge using
 * `useSupportUnread`, which is realtime-driven so a consultant reply
 * pops a red dot within ~1s without the user being on the help page.
 *
 * Mounted from `App.tsx` only when:
 *   - the user is signed in (authStep === "app"),
 *   - the active role is "user" or "agent" (admins use the desk),
 *   - we're not on the public marketing site or admin subdomain.
 */

import { lazy, Suspense, useState } from "react";
import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "../contexts/AppContext";
import { useSupportUnread } from "@/lib/support/useSupportUnread";

const SupportChatDialog = lazy(() =>
  import("./SupportChatDialog").then((m) => ({ default: m.SupportChatDialog })),
);

interface SupportLauncherProps {
  /** Hide on certain tabs (e.g. when help is open in-tab so we don't double-render). */
  hideOnTabs?: string[];
}

export function SupportLauncher({ hideOnTabs }: SupportLauncherProps = {}) {
  const { user, role, activeTab } = useApp();
  const [open, setOpen] = useState(false);
  const userId = user?.id ?? null;
  const unread = useSupportUnread(userId);

  if (!userId) return null;
  if (role === "admin") return null;
  if (hideOnTabs?.includes(activeTab)) return null;

  return (
    <>
      <button
        type="button"
        aria-label={
          unread > 0
            ? `Open live support, ${unread} new message${unread === 1 ? "" : "s"}`
            : "Open live support"
        }
        onClick={() => setOpen(true)}
        className={cn(
          "fixed z-40 right-4 md:right-6",
          "bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-6",
          "flex items-center justify-center",
          "size-12 md:size-13 rounded-full",
          "bg-primary text-primary-foreground",
          "shadow-lg shadow-primary/30 hover:shadow-xl hover:shadow-primary/40",
          "ring-1 ring-primary/30 hover:ring-primary/60",
          "transition-all hover:-translate-y-0.5",
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40",
        )}
      >
        <MessageCircle className="size-5" strokeWidth={2.25} />
        {unread > 0 && (
          <span
            className={cn(
              "absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1.5",
              "inline-flex items-center justify-center",
              "rounded-full text-[10px] font-bold",
              "bg-destructive text-destructive-foreground",
              "ring-2 ring-background",
            )}
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      <Suspense fallback={null}>
        {open && <SupportChatDialog open={open} onOpenChange={setOpen} />}
      </Suspense>
    </>
  );
}
