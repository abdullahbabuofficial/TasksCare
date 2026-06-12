import { useEffect, useRef, useState } from "react";
import { X, AlertTriangle, Gift, Info, CheckCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./ui/button";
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
    warning: "bg-warning/10 border-warning/20 text-warning",
    success: "bg-success/10 border-success/20 text-success",
    promotion: "bg-gradient-to-r from-primary/10 to-accent/10 border-primary/20 text-primary",
  };

  const Icon = icons[ann.type];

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
    <div className={cn("pt-3 sm:pt-4", className)}>
      <div className={cn("rounded-xl border px-3 py-3 sm:px-4", styles[ann.type])}>
        <div className="flex items-start gap-3">
          <Icon className="size-5 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium leading-tight">{ann.title}</p>
            <p className="mt-0.5 text-xs opacity-80 line-clamp-2">{ann.message}</p>
            {ann.actionLabel && ann.actionTab && (
              <Button
                variant="link"
                className="h-auto p-0 text-xs mt-1 opacity-90 hover:opacity-100"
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
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {/* Pagination arrows if multiple */}
            {unread.length > 1 && (
              <>
                <button
                  onClick={handlePrev}
                  disabled={safeIdx === 0}
                  className="opacity-60 hover:opacity-100 disabled:opacity-30 transition-opacity"
                  aria-label="Previous"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="text-xs opacity-60 px-0.5">
                  {safeIdx + 1}/{unread.length}
                </span>
                <button
                  onClick={handleNext}
                  disabled={safeIdx >= unread.length - 1}
                  className="opacity-60 hover:opacity-100 disabled:opacity-30 transition-opacity"
                  aria-label="Next"
                >
                  <ChevronRight className="size-4" />
                </button>
              </>
            )}
            <button
              onClick={handleDismiss}
              className="opacity-60 hover:opacity-100 transition-opacity ml-1"
              aria-label="Dismiss"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
