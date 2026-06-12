import { Bell, DollarSign, Briefcase, UserPlus, Megaphone, Star, AlertTriangle, CheckCheck } from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { ScrollArea } from "./ui/scroll-area";
import { Badge } from "./ui/badge";
import { useApp, AppNotification } from "../contexts/AppContext";
import { cn } from "@/lib/utils";

// ✅ FIX #36: NotificationDropdown now reads from shared context state
// Marking notifications read here also reflects on the full UserNotifications page

const typeIconMap: Record<AppNotification["type"], typeof import('lucide-react').Briefcase> = {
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
  earning: "bg-success/10 text-success",
  referral: "bg-accent/10 text-accent-foreground",
  system: "bg-warning/10 text-warning",
  withdrawal: "bg-warning/10 text-warning",
  announcement: "bg-primary/10 text-primary",
  promotion: "bg-accent/10 text-accent-foreground",
};

export function NotificationDropdown() {
  const { setActiveTab, notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useApp();

  const handleViewAll = () => {
    setActiveTab("notifications");
  };

  const handleMarkRead = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    markNotificationRead(id);
  };

  // Show only the 5 most recent in the dropdown
  const recent = notifications.slice(0, 5);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        >
          <Bell className="size-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] text-destructive-foreground font-medium">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between border-b p-3">
          <h3 className="font-semibold">Notifications</h3>
          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <>
                <Badge variant="secondary">{unreadCount} new</Badge>
                <button
                  onClick={markAllNotificationsRead}
                  className="flex items-center gap-1 text-xs text-primary hover:underline"
                  title="Mark all as read"
                >
                  <CheckCheck className="size-3" />
                  All read
                </button>
              </>
            )}
          </div>
        </div>

        <ScrollArea className="h-[380px]">
          {recent.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
              <Bell className="size-8 opacity-30 mb-2" />
              <p className="text-sm">No notifications</p>
            </div>
          ) : (
            recent.map((n) => {
              const Icon = typeIconMap[n.type] ?? Briefcase;
              return (
                <div
                  key={n.id}
                  className={cn(
                    "flex gap-3 border-b p-3 transition-colors hover:bg-accent cursor-pointer group",
                    !n.read && "bg-primary/5"
                  )}
                  onClick={() => markNotificationRead(n.id)}
                >
                  <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", typeBgMap[n.type])}>
                    <Icon className="size-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{n.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                      {n.message}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{n.timeAgo}</p>
                  </div>
                  {!n.read && (
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <div className="size-2 rounded-full bg-primary" />
                      <button
                        onClick={(e) => handleMarkRead(n.id, e)}
                        className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity hover:text-primary"
                      >
                        read
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </ScrollArea>

        <div className="border-t p-3">
          <Button variant="ghost" className="w-full" onClick={handleViewAll}>
            View All Notifications {notifications.length > 5 && `(+${notifications.length - 5})`}
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
