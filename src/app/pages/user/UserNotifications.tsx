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
import { PageContainer } from "../../components/ui/page-container";
import { useApp, AppNotification } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type NotifCategory = "all" | "tasks" | "earnings" | "referrals" | "system";

function getTypeStyle(type: AppNotification["type"]) {
  switch (type) {
    case "task":
      return { icon: Briefcase, iconBg: "bg-primary/10", iconColor: "text-primary" };
    case "earning":
      return { icon: DollarSign, iconBg: "bg-success/10", iconColor: "text-success" };
    case "referral":
      return { icon: UserPlus, iconBg: "bg-accent/15", iconColor: "text-accent-foreground" };
    case "withdrawal":
      return { icon: ArrowUpRight, iconBg: "bg-warning/10", iconColor: "text-warning" };
    case "announcement":
      return { icon: Megaphone, iconBg: "bg-primary/10", iconColor: "text-primary" };
    case "system":
      return { icon: AlertTriangle, iconBg: "bg-warning/10", iconColor: "text-warning" };
    case "promotion":
      return { icon: Star, iconBg: "bg-accent/15", iconColor: "text-accent-foreground" };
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
  earning: "text-success border-success/30",
  referral: "text-accent-foreground border-accent/30",
  withdrawal: "text-warning border-warning/30",
  announcement: "text-primary border-primary/30",
  system: "text-muted-foreground",
  promotion: "text-accent-foreground border-accent/30",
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
  } = useApp();
  const [category, setCategory] = useState<NotifCategory>("all");
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const filtered = notifications.filter(categoryFilter[category]);
  const unreadFiltered = filtered.filter((n) => !n.read);
  const readFiltered = filtered.filter((n) => n.read);

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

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
      <button
        type="button"
        className={cn(
          "group flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40",
          !notif.read && "bg-primary/[0.04]",
        )}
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
            <Badge variant="outline" className={cn("py-0 text-[10px]", tc)}>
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
                  notif.type === "withdrawal" ? "text-warning" : "text-success",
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
        <div className="flex shrink-0 items-start gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          {!notif.read && (
            <span
              role="button"
              tabIndex={0}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={(e) => {
                e.stopPropagation();
                handleMarkRead(notif.id);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  handleMarkRead(notif.id);
                }
              }}
              aria-label="Mark read"
            >
              <Check className="size-3.5" />
            </span>
          )}
          <span
            role="button"
            tabIndex={0}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={(e) => {
              e.stopPropagation();
              setDeleteTarget(notif.id);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                setDeleteTarget(notif.id);
              }
            }}
            aria-label="Remove"
          >
            <X className="size-3.5" />
          </span>
        </div>
      </button>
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

  return (
    <PageContainer variant="dashboard">
      {/* Action bar — pills + icons, no text band */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(["all", "tasks", "earnings", "referrals", "system"] as NotifCategory[]).map((cat) => {
          const count = notifications.filter(categoryFilter[cat]).filter((n) => !n.read).length;
          const isActive = category === cat;
          return (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium capitalize transition-colors",
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border/60 bg-card text-muted-foreground hover:bg-muted/40",
              )}
            >
              {cat}
              {count > 0 && (
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full text-[10px] font-bold tabular-nums",
                    isActive ? "bg-card text-primary" : "bg-primary text-primary-foreground",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
        </div>
        {notifications.length > 0 && (
          <div className="flex shrink-0 gap-1">
            {unreadCount > 0 && (
              <Button
                size="icon"
                variant="outline"
                className="size-9"
                onClick={handleMarkAllRead}
                aria-label="Mark all read"
                title="Mark all read"
              >
                <CheckCheck className="size-3.5" />
              </Button>
            )}
            <Button
              size="icon"
              variant="outline"
              className="size-9 text-destructive hover:bg-destructive/10"
              onClick={() => setClearAllOpen(true)}
              aria-label="Clear all"
              title="Clear all"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        )}
      </div>

      {/* Notifications list */}
      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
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
                <Badge variant="outline" className="border-primary/40 py-0 text-[10px] text-primary">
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
