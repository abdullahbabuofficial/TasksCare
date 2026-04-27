import { useState } from "react";
import {
  Bell, Check, DollarSign, Briefcase, UserPlus, Trash2, CheckCheck,
  Gift, AlertTriangle, Megaphone, ArrowUpRight, Star, Info, X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { ConfirmDialog } from "../../components/ConfirmDialog";
// ✅ FIX #36: Use shared AppContext notification state (synced with dropdown)
import { useApp, AppNotification } from "../../contexts/AppContext";
import { toast } from "sonner";

type NotifCategory = "all" | "tasks" | "earnings" | "referrals" | "system";

// Map type → icon/bg/color for display
function getTypeStyle(type: AppNotification["type"]) {
  switch (type) {
    case "task":         return { icon: Briefcase,    iconBg: "bg-primary/10",    iconColor: "text-primary" };
    case "earning":      return { icon: DollarSign,   iconBg: "bg-success/10",    iconColor: "text-success" };
    case "referral":     return { icon: UserPlus,     iconBg: "bg-accent/10",     iconColor: "text-accent-foreground" };
    case "withdrawal":   return { icon: ArrowUpRight, iconBg: "bg-warning/10",    iconColor: "text-warning" };
    case "announcement": return { icon: Megaphone,    iconBg: "bg-primary/10",    iconColor: "text-primary" };
    case "system":       return { icon: AlertTriangle,iconBg: "bg-warning/10",    iconColor: "text-warning" };
    case "promotion":    return { icon: Star,         iconBg: "bg-accent/10",     iconColor: "text-accent-foreground" };
    default:             return { icon: Bell,         iconBg: "bg-muted",         iconColor: "text-muted-foreground" };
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
  task:         "text-primary border-primary/30",
  earning:      "text-success border-success/30",
  referral:     "text-accent-foreground border-accent/30",
  withdrawal:   "text-warning border-warning/30",
  announcement: "text-primary border-primary/30",
  system:       "text-muted-foreground",
  promotion:    "text-accent-foreground border-accent/30",
};

const categoryFilter: Record<NotifCategory, (n: AppNotification) => boolean> = {
  all:       () => true,
  tasks:     (n) => n.type === "task",
  earnings:  (n) => n.type === "earning" || n.type === "withdrawal",
  referrals: (n) => n.type === "referral",
  system:    (n) => n.type === "system" || n.type === "announcement" || n.type === "promotion",
};

export function UserNotifications() {
  // ✅ FIX #36: All state lives in context — dropdown and this page are in sync
  const { setActiveTab, notifications, unreadCount, markNotificationRead, markAllNotificationsRead, deleteNotification, clearAllNotifications } = useApp();
  const [category, setCategory] = useState<NotifCategory>("all");
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const filtered = notifications.filter(categoryFilter[category]);
  const unreadFiltered = filtered.filter((n) => !n.read);
  const readFiltered = filtered.filter((n) => n.read);

  const handleMarkRead = (id: string) => {
    markNotificationRead(id);
  };

  const handleMarkAllRead = () => {
    markAllNotificationsRead();
    toast.success("All notifications marked as read");
  };

  const handleClearAll = () => {
    clearAllNotifications();
    setClearAllOpen(false);
    toast.success("All notifications cleared");
  };

  const NotifCard = ({ notif }: { notif: AppNotification }) => {
    const { icon: Icon, iconBg, iconColor } = getTypeStyle(notif.type);
    const tc = typeLabelColor[notif.type];
    const label = typeLabel[notif.type];
    return (
      <Card
        className={`relative p-4 transition-all hover:shadow-sm cursor-pointer ${!notif.read ? "border-primary/30 bg-primary/[0.02]" : ""}`}
        onClick={() => {
          if (!notif.read) handleMarkRead(notif.id);
          if (notif.actionTab) setActiveTab(notif.actionTab);
        }}
      >
        {!notif.read && (
          <div className="absolute right-4 top-4 size-2 rounded-full bg-primary" />
        )}
        <div className="flex items-start gap-3">
          <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
            <Icon className={`size-5 ${iconColor}`} />
          </div>
          <div className="flex-1 min-w-0 pr-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className={`text-sm ${!notif.read ? "font-semibold" : "font-medium"}`}>{notif.title}</p>
                  <Badge variant="outline" className={`py-0 text-xs ${tc}`}>{label}</Badge>
                </div>
                <p className="mt-0.5 text-sm text-muted-foreground line-clamp-2">{notif.message}</p>
                <div className="mt-2 flex items-center gap-3 flex-wrap">
                  <span className="text-xs text-muted-foreground">{notif.timeAgo}</span>
                  {notif.amount !== undefined && (
                    <span className={`text-xs font-semibold ${notif.type === "withdrawal" ? "text-warning" : "text-success"}`}>
                      {notif.type === "withdrawal" ? "-" : "+"}${notif.amount.toFixed(2)}
                    </span>
                  )}
                  {notif.actionLabel && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!notif.read) handleMarkRead(notif.id);
                        if (notif.actionTab) setActiveTab(notif.actionTab);
                      }}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      {notif.actionLabel} →
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          {!notif.read && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 gap-1.5 text-xs"
              onClick={(e) => { e.stopPropagation(); handleMarkRead(notif.id); }}
            >
              <Check className="size-3" />Mark read
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-7 text-muted-foreground hover:text-destructive"
            onClick={(e) => { e.stopPropagation(); setDeleteTarget(notif.id); }}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </Card>
    );
  };

  const emptyCopy: Record<NotifCategory, { icon: LucideIcon; title: string; desc: string }> = {
    all:       { icon: Bell,     title: "No Notifications",      desc: "You're all caught up! New notifications will appear here." },
    tasks:     { icon: Briefcase,title: "No Task Alerts",        desc: "Task availability and submission updates will appear here." },
    earnings:  { icon: DollarSign,title: "No Earnings Notifications", desc: "Payment approvals and withdrawal updates will appear here." },
    referrals: { icon: UserPlus, title: "No Referral Alerts",    desc: "New referral joins and commission credits will appear here." },
    system:    { icon: Info,     title: "No System Alerts",      desc: "Announcements, maintenance notices and platform updates." },
  };

  const empty = emptyCopy[category];

  return (
    <div className="space-y-4 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-secondary p-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Bell className="size-6" />
              </div>
              <div>
                <h2 className="font-semibold">Notifications</h2>
                <p className="text-sm opacity-90">
                  {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount > 1 ? "s" : ""}` : "All caught up!"}
                </p>
              </div>
            </div>
            {notifications.length > 0 && (
              <div className="flex gap-2 flex-wrap">
                {unreadCount > 0 && (
                  <Button size="sm" variant="outline" className="gap-1.5 border-white/30 bg-white/10 text-white hover:bg-white/20" onClick={handleMarkAllRead}>
                    <CheckCheck className="size-3.5" />Mark All Read
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-white/30 bg-white/10 text-white hover:bg-white/20"
                  onClick={() => setClearAllOpen(true)}
                >
                  <Trash2 className="size-3.5" />Clear All
                </Button>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Category Pills */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(["all", "tasks", "earnings", "referrals", "system"] as NotifCategory[]).map((cat) => {
          const count = notifications.filter(categoryFilter[cat]).filter((n) => !n.read).length;
          return (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-sm transition-colors capitalize ${category === cat ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              {cat === "all" ? "All" : cat.charAt(0).toUpperCase() + cat.slice(1)}
              {count > 0 && (
                <span className={`flex size-5 items-center justify-center rounded-full text-xs ${category === cat ? "bg-white text-primary" : "bg-primary text-primary-foreground"}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Notifications */}
      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <empty.icon className="mx-auto size-12 text-muted-foreground" />
          <p className="mt-4 font-medium">{empty.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{empty.desc}</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {unreadFiltered.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-2">
                <p className="text-sm font-medium text-primary">New ({unreadFiltered.length})</p>
                <div className="h-px flex-1 bg-primary/20" />
              </div>
              <div className="space-y-2">
                {unreadFiltered.map((n) => <NotifCard key={n.id} notif={n} />)}
              </div>
            </div>
          )}
          {readFiltered.length > 0 && (
            <div>
              {unreadFiltered.length > 0 && (
                <div className="mb-2 flex items-center gap-2">
                  <p className="text-sm font-medium text-muted-foreground">Earlier</p>
                  <div className="h-px flex-1 bg-border" />
                </div>
              )}
              <div className="space-y-2">
                {readFiltered.map((n) => <NotifCard key={n.id} notif={n} />)}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={clearAllOpen}
        onOpenChange={setClearAllOpen}
        title="Clear All Notifications"
        description="This will permanently remove all notifications. This action cannot be undone."
        onConfirm={handleClearAll}
        confirmLabel="Clear All"
        variant="destructive"
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title="Remove Notification"
        description="Remove this notification from your list?"
        onConfirm={() => {
          if (deleteTarget) {
            deleteNotification(deleteTarget);
            toast.success("Notification removed");
            setDeleteTarget(null);
          }
        }}
        confirmLabel="Remove"
        variant="destructive"
      />
    </div>
  );
}