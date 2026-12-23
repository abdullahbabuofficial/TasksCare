import { useEffect, useRef, useState } from "react";
import { X, AlertTriangle, Gift, Info, CheckCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./ui/button";
import { IconActionButton } from "./ui/icon-action-button";
import { useApp } from "../contexts/AppContext";
import { cn } from "@/lib/utils";
import { incrementAnnouncementDismissalRemote, incrementAnnouncementViewRemote } from "@/lib/api/remoteData";

interface AnnouncementBannerProps {
  className?: string;
}

// Persist dismissals in the browser so a banner the user closed doesn't
// reappear on the next page load / refresh.
const DISMISSED_KEY = "taskscare:dismissed-announcements";

function loadDismissed(): string[] {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function AnnouncementBanner({ className }: AnnouncementBannerProps) {
  const { announcements, setActiveTab } = useApp();
  const [dismissed, setDismissed] = useState<string[]>(loadDismissed);

  useEffect(() => {
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed));
    } catch {
      /* ignore storage failures (private mode, quota) */
    }
  }, [dismissed]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const viewedIdsRef = useRef<Set<string>>(new Set());

  const unread = announcements.filter((a) => !a.isRead && !dismissed.includes(a.id));
  const safeIdx = Math.min(currentIdx, Math.max(0, unread.length - 1));
  const ann = unread[safeIdx];

  useEffect(() => {
    if (!ann?.id) return;
    if (viewedIdsRef.current.has(ann.id)) return;
    viewedIdsRef.current.add(ann.id);
    void incrementAnnouncementViewRemote(ann.id).catch(() => {});
  }, [ann?.id]);

  if (unread.length === 0 || !ann) return null;

  const icons = {
    info: Info,
    warning: AlertTriangle,
    success: CheckCircle,
    promotion: Gift,
  };

  const styles: Record<string, string> = {
    info: "bg-info/10 border-info/20 text-info",
    warning: "bg-warning/10 border-warning/20 text-warning-text",
    success: "bg-success/10 border-success/20 text-success-text",
    promotion: "bg-gradient-to-r from-primary/10 to-accent/10 border-primary/20 text-foreground",
  };

  const Icon = icons[ann.type] ?? Info;
  const bannerStyle = styles[ann.type] ?? styles.info;

  const handleDismiss = () => {
    void incrementAnnouncementDismissalRemote(ann.id).catch(() => {});
    setDismissed((d) => [...d, ann.id]);
    // If we dismissed the current one, move index back if needed
    if (safeIdx > 0 && safeIdx >= unread.length - 1) {
      setCurrentIdx(safeIdx - 1);
    }
  };

  const handlePrev = () => setCurrentIdx((i) => Math.max(0, i - 1));
  const handleNext = () => setCurrentIdx((i) => Math.min(unread.length - 1, i + 1));

  return (
    <div
      role="region"
      aria-label="Announcements"
      className={cn("pt-3 sm:pt-4", className)}
    >
      <div className={cn("mx-auto w-full max-w-6xl rounded-xl border px-3 py-3 sm:px-4", bannerStyle)}>
        <div className="flex items-start gap-2.5 sm:gap-3">
          <Icon className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium leading-tight">{ann.title}</p>
            <p className="mt-0.5 line-clamp-2 text-xs text-foreground/90">{ann.message}</p>
            {((ann.actionLabel && ann.actionTab) || unread.length > 1) && (
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                {ann.actionLabel && ann.actionTab ? (
                  <Button
                    variant="link"
                    className="h-auto min-h-8 px-0 py-1 text-xs text-current underline-offset-4 opacity-95 hover:opacity-100"
                    onClick={() => {
                      if (!ann.actionTab) {
                        return;
                      }
                      setActiveTab(ann.actionTab);
                      void incrementAnnouncementDismissalRemote(ann.id).catch(() => {});
                      setDismissed((d) => [...d, ann.id]);
                    }}
                  >
                    {ann.actionLabel} →
                  </Button>
                ) : (
                  <span />
                )}
                {unread.length > 1 && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <IconActionButton
                      variant="ghost"
                      size="icon-sm"
                      label="Previous announcement"
                      onClick={handlePrev}
                      disabled={safeIdx === 0}
                      className="min-h-10 min-w-10 text-current hover:bg-black/5 hover:text-current disabled:opacity-35 dark:hover:bg-white/10"
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </IconActionButton>
                    <span className="px-1 text-xs tabular-nums opacity-80">
                      {safeIdx + 1}/{unread.length}
                    </span>
                    <IconActionButton
                      variant="ghost"
                      size="icon-sm"
                      label="Next announcement"
                      onClick={handleNext}
                      disabled={safeIdx >= unread.length - 1}
                      className="min-h-10 min-w-10 text-current hover:bg-black/5 hover:text-current disabled:opacity-35 dark:hover:bg-white/10"
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </IconActionButton>
                  </div>
                )}
              </div>
            )}
          </div>
          <IconActionButton
            variant="ghost"
            size="icon-sm"
            label="Dismiss announcement"
            onClick={handleDismiss}
            className="-mr-1 -mt-1 min-h-10 min-w-10 shrink-0 text-current hover:bg-black/5 hover:text-current dark:hover:bg-white/10"
          >
            <X className="size-4" aria-hidden="true" />
          </IconActionButton>
        </div>
      </div>
    </div>
  );
}
