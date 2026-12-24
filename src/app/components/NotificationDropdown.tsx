import {
  Bell,
  DollarSign,
  Briefcase,
  UserPlus,
  Megaphone,
  Star,
  AlertTriangle,
  CheckCheck,
  Check,
  type LucideIcon,
} from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Badge } from "./ui/badge";
import { useApp, type AppNotification } from "../contexts/AppContext";
import { cn } from "@/lib/utils";

const typeIconMap: Record<AppNotification["type"], LucideIcon> = {
  task: Briefcase,
  earning: DollarSign,
  referral: UserPlus,
  system: AlertTriangle,
  withdrawal: DollarSign,
  announcement: Megaphone,
  promotion: Star,
};

const typeBgMap: Record<AppNotification["type"], string> = {
  task: "bg-primary/10 text-primary",
  earning: "bg-success/10 text-success-text",
  referral: "bg-accent/15 text-accent-text",
  system: "bg-warning/10 text-warning-text",
  withdrawal: "bg-warning/10 text-warning-text",
  announcement: "bg-primary/10 text-primary",
  promotion: "bg-accent/15 text-accent-text",
};

export function NotificationDropdown() {
  const {
    setActiveTab,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useApp();

  const handleViewAll = () => {
    setActiveTab("notifications");
  };

  // Show only the 5 most recent in the dropdown
  const recent = notifications.slice(0, 5);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="relative size-10 rounded-xl md:size-9 [@media(pointer:coarse)]:size-11"
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        >
          <Bell className="size-[18px]" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-semibold leading-none text-destructive-foreground tabular-nums ring-2 ring-card md:top-0.5 md:right-0.5">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        collisionPadding={12}
        className="flex max-h-[min(75dvh,26rem)] w-[min(calc(100vw-1.5rem),22rem)] flex-col overflow-hidden rounded-2xl border-border/80 bg-card p-0 shadow-[0_20px_50px_-14px_rgba(15,23,42,0.22)] dark:border-white/[0.1] dark:shadow-[0_22px_56px_-14px_rgba(0,0,0,0.72)]"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-sm font-semibold">Notifications</h3>
            {unreadCount > 0 && (
              <Badge variant="secondary" className="h-5 px-1.5 text-[11px] tabular-nums">
                {unreadCount} new
              </Badge>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8"
              title="Mark all as read"
            >
              <CheckCheck className="size-3.5" aria-hidden="true" />
              All read
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {recent.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Bell className="size-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-foreground">All caught up</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Task updates and earnings alerts will show up here.
              </p>
            </div>
          ) : (
            recent.map((n) => {
              const Icon = typeIconMap[n.type] ?? Briefcase;
              return (
                <div
                  key={n.id}
                  className={cn(
                    "group flex items-start border-b last:border-b-0 transition-colors hover:bg-muted/60",
                    !n.read && "bg-primary/[0.04]",
                  )}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    onClick={() => {
                      if (!n.read) markNotificationRead(n.id);
                      if (n.actionTab) setActiveTab(n.actionTab);
                    }}
                  >
                    <div
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-lg",
                        typeBgMap[n.type],
                      )}
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-medium">{n.title}</p>
                        {!n.read && (
                          <>
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full bg-primary"
                            />
                            <span className="sr-only">Unread</span>
                          </>
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                        {n.message}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">{n.timeAgo}</p>
                    </div>
                  </button>
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(n.id)}
                      aria-label={`Mark "${n.title}" as read`}
                      title="Mark read"
                      className="mr-2 mt-2.5 flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-100 transition-[opacity,background-color,color] hover:bg-muted hover:text-primary focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                    >
                      <Check className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="shrink-0 border-t bg-muted/20 p-2">
          <Button
            type="button"
            variant="ghost"
            className="h-10 w-full text-sm font-medium md:h-9"
            onClick={handleViewAll}
          >
            View All Notifications{notifications.length > 5 ? ` (+${notifications.length - 5})` : ""}
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
