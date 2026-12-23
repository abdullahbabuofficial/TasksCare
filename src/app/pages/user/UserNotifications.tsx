import { useState } from "react";
import {
  Bell,
  Check,
  DollarSign,
  Briefcase,
  UserPlus,
  Trash2,
  CheckCheck,
  AlertTriangle,
  Megaphone,
  ArrowUpRight,
  Star,
  Info,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { FilterChip, FilterChipGroup } from "../../components/ui/filter-chip";
import { PageContainer } from "../../components/ui/page-container";
import { useApp, AppNotification } from "../../contexts/AppContext";
import { formatMoney } from "@/lib/money";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type NotifCategory = "all" | "tasks" | "earnings" | "referrals" | "system";

function getTypeStyle(type: AppNotification["type"]) {
  switch (type) {
    case "task":
      return { icon: Briefcase, iconBg: "bg-primary/10", iconColor: "text-primary" };
    case "earning":
      return { icon: DollarSign, iconBg: "bg-success/10", iconColor: "text-success-text" };
    case "referral":
      return { icon: UserPlus, iconBg: "bg-accent/15", iconColor: "text-accent-text" };
    case "withdrawal":
      return { icon: ArrowUpRight, iconBg: "bg-warning/10", iconColor: "text-warning-text" };
    case "announcement":
      return { icon: Megaphone, iconBg: "bg-primary/10", iconColor: "text-primary" };
    case "system":
      return { icon: AlertTriangle, iconBg: "bg-warning/10", iconColor: "text-warning-text" };
    case "promotion":
      return { icon: Star, iconBg: "bg-accent/15", iconColor: "text-accent-text" };
    default:
      return { icon: Bell, iconBg: "bg-muted", iconColor: "text-muted-foreground" };
  }
}

const typeLabel: Record<AppNotification["type"], string> = {
  task: "Task",
  earning: "Earning",
  referral: "Referral",
  withdrawal: "Withdrawal",
  announcement: "Announcement",
  system: "System",
  promotion: "Promo",
};

const typeLabelColor: Record<AppNotification["type"], string> = {
  task: "text-primary border-primary/30",
  earning: "text-success-text border-success/30",
  referral: "text-accent-text border-accent/30",
  withdrawal: "text-warning-text border-warning/30",
  announcement: "text-primary border-primary/30",
  system: "text-muted-foreground",
  promotion: "text-accent-text border-accent/30",
};

const categoryFilter: Record<NotifCategory, (n: AppNotification) => boolean> = {
  all: () => true,
  tasks: (n) => n.type === "task",
  earnings: (n) => n.type === "earning" || n.type === "withdrawal",
  referrals: (n) => n.type === "referral",
  system: (n) => n.type === "system" || n.type === "announcement" || n.type === "promotion",
};

export function UserNotifications() {
  const {
    setActiveTab,
    notifications,
    unreadCount,
    currency,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    clearAllNotifications,
    isDataLoading,
    remoteDataEnabled,
  } = useApp();
  const [category, setCategory] = useState<NotifCategory>("all");
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const filtered = notifications.filter(categoryFilter[category]);
  const unreadFiltered = filtered.filter((n) => !n.read);
  const readFiltered = filtered.filter((n) => n.read);

  const fmt = (usd: number) => formatMoney(usd, currency);

  const handleMarkRead = (id: string) => markNotificationRead(id);

  const handleMarkAllRead = () => {
    markAllNotificationsRead();
    toast.success("All notifications marked as read");
  };

  const handleClearAll = () => {
    clearAllNotifications();
    setClearAllOpen(false);
    toast.success("All notifications cleared");
  };

  const NotifRow = ({ notif }: { notif: AppNotification }) => {
    const { icon: Icon, iconBg, iconColor } = getTypeStyle(notif.type);
    const tc = typeLabelColor[notif.type];
    const label = typeLabel[notif.type];
    return (
      <div
        className={cn(
          "group relative flex w-full items-stretch transition-colors hover:bg-muted/40",
          !notif.read && "bg-primary/[0.04]",
        )}
      >
        <button
          type="button"
          className="flex min-w-0 flex-1 gap-2.5 px-3 py-3 text-left sm:gap-3 sm:px-4"
          onClick={() => {
            if (!notif.read) handleMarkRead(notif.id);
            if (notif.actionTab) setActiveTab(notif.actionTab);
          }}
        >
          <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", iconBg)}>
            <Icon className={cn("size-4", iconColor)} strokeWidth={2.25} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className={cn("text-sm", !notif.read ? "font-semibold" : "font-medium")}>
                {notif.title}
              </p>
              <Badge variant="outline" className={cn("py-0 text-[11px]", tc)}>
                {label}
              </Badge>
              {!notif.read && <span className="size-1.5 rounded-full bg-primary" aria-label="Unread" />}
            </div>
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{notif.message}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
              <span className="text-muted-foreground">{notif.timeAgo}</span>
              {notif.amount !== undefined && (
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    notif.type === "withdrawal" ? "text-warning-text" : "text-success-text",
                  )}
                >
                  {notif.type === "withdrawal" ? "-" : "+"}
                  {fmt(notif.amount)}
                </span>
              )}
              {notif.actionLabel && notif.actionTab && (
                <span className="font-medium text-primary">
                  {notif.actionLabel} →
                </span>
              )}
            </div>
          </div>
        </button>
        {/* Real, focusable actions. Stacked vertically on < sm so content keeps horizontal width; hover/focus-revealed on desktop. */}
        <div className="flex shrink-0 flex-col items-center justify-center gap-1 py-1.5 pr-1.5 opacity-100 transition-opacity sm:flex-row sm:items-start sm:px-2 sm:py-3 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
          {!notif.read && (
            <button
              type="button"
              className="flex size-10 touch-manipulation items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:size-8"
              onClick={() => handleMarkRead(notif.id)}
              aria-label="Mark read"
            >
              <Check className="size-4 md:size-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="flex size-10 touch-manipulation items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive-text focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:size-8"
            onClick={() => setDeleteTarget(notif.id)}
            aria-label="Remove"
          >
            <X className="size-4 md:size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  };

  const emptyCopy: Record<NotifCategory, { icon: LucideIcon; title: string; desc: string }> = {
    all: { icon: Bell, title: "No notifications", desc: "You're all caught up." },
    tasks: { icon: Briefcase, title: "No task alerts", desc: "Task availability and submission updates will appear here." },
    earnings: { icon: DollarSign, title: "No earnings notifications", desc: "Payment approvals and withdrawal updates will appear here." },
    referrals: { icon: UserPlus, title: "No referral alerts", desc: "New referral joins and commission credits will appear here." },
    system: { icon: Info, title: "No system alerts", desc: "Announcements and platform updates will appear here." },
  };
  const empty = emptyCopy[category];

  // Initial-load skeleton only (don't flash during background refreshes).
  if (remoteDataEnabled && isDataLoading && notifications.length === 0) {
    return (
      <PageContainer variant="dashboard">
        <h1 className="sr-only">Notifications</h1>
        <div className="divide-y divide-border/60 rounded-xl border border-border/60">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-3 px-4 py-3">
              <div className="size-9 shrink-0 animate-pulse rounded-lg bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-1/3 animate-pulse rounded bg-muted" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
              </div>
            </div>
          ))}
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      {/* Header + category pills */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base font-semibold">Notifications</h1>
          {notifications.length > 0 && (
            <div className="flex shrink-0 gap-1.5">
              {unreadCount > 0 && (
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="size-11 md:size-9"
                  onClick={handleMarkAllRead}
                  aria-label="Mark all read"
                  title="Mark all read"
                >
                  <CheckCheck className="size-4 md:size-3.5" aria-hidden="true" />
                </Button>
              )}
              <Button
                type="button"
                size="icon"
                variant="outline"
                className="size-11 md:size-9 text-destructive-text hover:bg-destructive/10 hover:text-destructive-text"
                onClick={() => setClearAllOpen(true)}
                aria-label="Clear all"
                title="Clear all"
              >
                <Trash2 className="size-4 md:size-3.5" aria-hidden="true" />
              </Button>
            </div>
          )}
        </div>

        <FilterChipGroup label="Filter notifications by category">
          {(["all", "tasks", "earnings", "referrals", "system"] as NotifCategory[]).map((cat) => {
            const count = notifications.filter(categoryFilter[cat]).filter((n) => !n.read).length;
            return (
              <FilterChip
                key={cat}
                active={category === cat}
                count={count > 0 ? count : undefined}
                className="capitalize"
                onClick={() => setCategory(cat)}
              >
                {cat}
              </FilterChip>
            );
          })}
        </FilterChipGroup>
      </div>

      {/* Notifications list */}
      {filtered.length === 0 ? (
        <Card className="gap-0 p-8 text-center sm:p-10">
          <empty.icon className="mx-auto size-10 text-muted-foreground/60" />
          <p className="mt-3 text-sm font-medium text-muted-foreground">{empty.title}</p>
        </Card>
      ) : (
        <div className="space-y-5">
          {unreadFiltered.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  New
                </p>
                <Badge variant="outline" className="border-primary/40 py-0 text-[11px] text-primary">
                  {unreadFiltered.length}
                </Badge>
                <div className="h-px flex-1 bg-primary/20" />
              </div>
              <div className="overflow-hidden rounded-xl border border-border/60 bg-card divide-y divide-border/60">
                {unreadFiltered.map((n) => (
                  <NotifRow key={n.id} notif={n} />
                ))}
              </div>
            </div>
          )}
          {readFiltered.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Earlier
                </p>
                <div className="h-px flex-1 bg-border" />
              </div>
              <div className="overflow-hidden rounded-xl border border-border/60 bg-card divide-y divide-border/60">
                {readFiltered.map((n) => (
                  <NotifRow key={n.id} notif={n} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={clearAllOpen}
        onOpenChange={setClearAllOpen}
        title="Clear all?"
        description="This permanently removes all notifications."
        onConfirm={handleClearAll}
        confirmLabel="Clear all"
        variant="destructive"
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Remove?"
        description="Remove this notification."
        onConfirm={() => {
          if (deleteTarget) {
            deleteNotification(deleteTarget);
            toast.success("Removed");
            setDeleteTarget(null);
          }
        }}
        confirmLabel="Remove"
        variant="destructive"
      />
    </PageContainer>
  );
}
