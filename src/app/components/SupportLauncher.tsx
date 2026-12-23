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
          "group fixed z-30 right-[max(0.75rem,env(safe-area-inset-right,0px))] md:right-[max(1.25rem,env(safe-area-inset-right,0px))]",
          "bottom-[calc(6.75rem+env(safe-area-inset-bottom,0px))] [@media(max-height:440px)]:bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] md:bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))]",
          "flex items-center justify-center",
          "size-11 md:size-12 rounded-full cursor-pointer",
          "transition-[transform,filter] duration-150 hover:-translate-y-0.5 hover:scale-[1.04] active:scale-[0.96]",
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40",
        )}
      >
        <span
          aria-hidden="true"
          className="icon-3d icon-3d-primary flex size-full items-center justify-center rounded-full"
        >
          <MessageCircle className="size-5 icon-3d-glyph" strokeWidth={2.25} aria-hidden="true" />
        </span>
        {unread > 0 && (
          <span
            className={cn(
              "absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1.5",
              "inline-flex items-center justify-center",
              "rounded-full text-[11px] font-bold tabular-nums",
              "bg-destructive text-destructive-foreground shadow-md shadow-destructive/40",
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
