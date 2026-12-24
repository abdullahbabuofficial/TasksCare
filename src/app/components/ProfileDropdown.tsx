import { User, Settings, LogOut, Headset, Sun, Moon } from "lucide-react";
import { useTheme } from "next-themes";
import { UserAvatar } from "./UserAvatar";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Badge } from "./ui/badge";
import { roleLabel } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { NAV_ICON_TONE_CLASS } from "./navSections";

interface ProfileDropdownProps {
  userName: string;
  userEmail: string;
  userRole: string;
  userAvatarUrl?: string;
  onLogout?: () => void;
  onNavigateToProfile?: () => void;
  onNavigateToSettings?: () => void;
  onOpenConsultantDesk?: () => void;
}

export function ProfileDropdown({
  userName,
  userEmail,
  userRole,
  userAvatarUrl,
  onLogout,
  onNavigateToProfile,
  onNavigateToSettings,
  onOpenConsultantDesk,
}: ProfileDropdownProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const roleBadgeClass =
    userRole === "admin"
      ? "border-amber-500/25 bg-amber-400/18 text-amber-800 dark:border-amber-300/30 dark:bg-amber-300/18 dark:text-amber-200"
      : userRole === "agent"
        ? "border-violet-500/25 bg-violet-500/12 text-violet-700 dark:border-violet-400/30 dark:bg-violet-400/18 dark:text-violet-300"
        : "border-primary/25 bg-primary/12 text-primary dark:border-primary/35 dark:bg-primary/20 dark:text-[#60a5ff]";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="relative -mr-0.5 size-10 rounded-full p-0 md:size-9 [@media(pointer:coarse)]:size-11"
          aria-label="Account menu"
        >
          <UserAvatar
            name={userName}
            avatarUrl={userAvatarUrl}
            className="size-8 ring-1 ring-border/70 dark:ring-white/15"
            fallbackClassName="bg-gradient-to-br from-[#2563eb] via-[#0b57d0] to-[#003b9d] text-xs font-bold text-white sm:text-sm"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="max-h-[min(80dvh,28rem)] w-[min(calc(100vw-1.5rem),18rem)] overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border-border/80 bg-card p-0 shadow-[0_20px_50px_-14px_rgba(15,23,42,0.22)] dark:border-white/[0.1] dark:shadow-[0_22px_56px_-14px_rgba(0,0,0,0.72)]"
        align="end"
        sideOffset={8}
        collisionPadding={12}
      >
        {/* Sequential account identity header (matches MobileSidebar) */}
        <div className="border-b border-border/80 bg-gradient-to-br from-primary/[0.08] via-card to-muted/40 p-3.5 dark:border-white/[0.08] dark:from-primary/[0.18] dark:via-white/[0.03] dark:to-white/[0.01]">
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              <UserAvatar
                name={userName}
                avatarUrl={userAvatarUrl}
                className="size-11 ring-2 ring-primary/25 ring-offset-2 ring-offset-card shadow-sm"
                fallbackClassName="bg-gradient-to-br from-[#2563eb] via-[#0b57d0] to-[#003b9d] text-sm font-bold text-white"
              />
              <span
                aria-hidden="true"
                className="absolute right-0 bottom-0 size-3 rounded-full bg-success ring-2 ring-card"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <p className="truncate font-[family-name:var(--font-display)] text-sm font-bold leading-tight tracking-tight text-foreground">
                  {userName}
                </p>
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 shrink-0 rounded-full px-2 py-0 text-[11px] font-semibold leading-none",
                    roleBadgeClass,
                  )}
                >
                  {roleLabel(userRole)}
                </Badge>
              </div>
              <p
                className="mt-1 truncate text-xs leading-tight text-muted-foreground"
                title={userEmail}
              >
                {userEmail}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-0.5 p-1.5">
          {userRole !== "admin" && (
            <DropdownMenuItem
              className="min-h-11 gap-2.5 rounded-xl px-2.5 text-sm font-medium md:min-h-9"
              onClick={onNavigateToProfile}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-lg",
                  NAV_ICON_TONE_CLASS.blue,
                )}
              >
                <User className="size-4" strokeWidth={2} aria-hidden="true" />
              </span>
              Profile
            </DropdownMenuItem>
          )}

          <DropdownMenuItem
            className="min-h-11 gap-2.5 rounded-xl px-2.5 text-sm font-medium md:min-h-9"
            onClick={onNavigateToSettings}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-lg",
                NAV_ICON_TONE_CLASS.slate,
              )}
            >
              <Settings className="size-4" strokeWidth={2} aria-hidden="true" />
            </span>
            Settings
          </DropdownMenuItem>

          <DropdownMenuItem
            className="min-h-11 gap-2.5 rounded-xl px-2.5 text-sm font-medium md:min-h-9"
            onClick={() => setTheme(isDark ? "light" : "dark")}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-lg",
                isDark ? NAV_ICON_TONE_CLASS.gold : NAV_ICON_TONE_CLASS.indigo,
              )}
            >
              {isDark ? (
                <Sun className="size-4" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Moon className="size-4" strokeWidth={2} aria-hidden="true" />
              )}
            </span>
            {isDark ? "Light mode" : "Dark mode"}
          </DropdownMenuItem>

          {onOpenConsultantDesk && userRole === "admin" && (
            <DropdownMenuItem
              className="min-h-11 gap-2.5 rounded-xl px-2.5 text-sm font-medium md:min-h-9"
              onClick={onOpenConsultantDesk}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-lg",
                  NAV_ICON_TONE_CLASS.cyan,
                )}
              >
                <Headset className="size-4" strokeWidth={2} aria-hidden="true" />
              </span>
              Open Consultant Desk
            </DropdownMenuItem>
          )}
        </div>

        <DropdownMenuSeparator className="my-0" />

        <div className="p-1.5">
          <DropdownMenuItem
            variant="destructive"
            onClick={onLogout}
            className="min-h-11 gap-2.5 rounded-xl px-2.5 text-sm font-medium md:min-h-9"
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-lg",
                NAV_ICON_TONE_CLASS.red,
              )}
            >
              <LogOut className="size-4" strokeWidth={2} aria-hidden="true" />
            </span>
            Sign out
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
