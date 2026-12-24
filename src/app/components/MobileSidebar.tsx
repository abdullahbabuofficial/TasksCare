import { ChevronRight, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import type { UserRole } from "./BottomNav";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./ui/sheet";
import { roleLabel } from "@/lib/roles";
import { BrandLogo } from "./BrandLogo";
import { ThemeToggleButton } from "./ThemeToggleButton";
import { UserAvatar } from "./UserAvatar";
import {
  getNavSectionsForRole,
  NAV_ICON_TONE_CLASS,
  resolveSidebarActiveTab,
} from "./navSections";

interface MobileSidebarProps {
  role: UserRole;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onLogout?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userName?: string;
  userEmail?: string;
  userAvatar?: string;
}

export function MobileSidebar({
  role,
  activeTab,
  onTabChange,
  onLogout,
  open,
  onOpenChange,
  userName = "User",
  userEmail = "",
  userAvatar,
}: MobileSidebarProps) {
  const sections = getNavSectionsForRole(role);
  const resolvedActiveTab = resolveSidebarActiveTab(role, activeTab);

  const handleTabChange = (tab: string) => {
    onTabChange(tab);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="flex w-[min(84vw,19rem)] flex-col gap-0 p-0 pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pb-0"
      >
        <SheetHeader className="shrink-0 border-b border-border/80 p-0 px-4 pr-14">
          <div className="flex h-16 items-center">
            <SheetTitle className="flex min-w-0 items-center leading-none">
              <BrandLogo size="sm" loading="eager" />
            </SheetTitle>
          </div>
          <SheetDescription className="sr-only">
            {roleLabel(role)} navigation menu and account controls
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {/* Identity card inside scrollable area so landscape viewports can scroll nav cleanly */}
          <div className="px-3 pt-3 pb-1">
            {(() => {
              const hasProfile = role !== "admin";
              const Wrapper = hasProfile ? "button" : "div";
              const roleBadgeClass =
                role === "admin"
                  ? "border-amber-500/25 bg-amber-400/18 text-amber-800 dark:border-amber-300/30 dark:bg-amber-300/18 dark:text-amber-200"
                  : role === "agent"
                    ? "border-violet-500/25 bg-violet-500/12 text-violet-700 dark:border-violet-400/30 dark:bg-violet-400/18 dark:text-violet-300"
                    : "border-primary/25 bg-primary/12 text-primary dark:border-primary/35 dark:bg-primary/20 dark:text-[#60a5ff]";

              return (
                <Wrapper
                  {...(hasProfile
                    ? {
                        type: "button" as const,
                        onClick: () => handleTabChange("profile"),
                        "aria-label": `Open profile for ${userName}`,
                      }
                    : {})}
                  className={cn(
                    "group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl border border-border/80 bg-gradient-to-br from-primary/[0.08] via-card to-muted/40 p-3 text-left shadow-[0_4px_14px_-6px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.8)] min-[360px]:p-3.5 dark:border-white/[0.1] dark:from-primary/[0.18] dark:via-white/[0.04] dark:to-white/[0.015] dark:shadow-[0_6px_18px_-8px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)]",
                    hasProfile &&
                      "cursor-pointer transition-[border-color,box-shadow,transform] duration-150 hover:border-primary/35 hover:shadow-md active:scale-[0.99] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45",
                  )}
                >
                  <div className="relative shrink-0">
                    <UserAvatar
                      name={userName}
                      avatarUrl={userAvatar}
                      className="size-11 ring-2 ring-primary/25 ring-offset-2 ring-offset-card shadow-sm min-[360px]:size-12"
                      fallbackClassName="bg-gradient-to-br from-[#2563eb] via-[#0b57d0] to-[#003b9d] text-base font-bold text-white"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute right-0 bottom-0 size-3 rounded-full bg-success ring-2 ring-card"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 min-[360px]:flex-nowrap min-[360px]:gap-x-2">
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
                        {roleLabel(role)}
                      </Badge>
                    </div>
                    {userEmail && (
                      <p
                        className="mt-1 truncate text-xs leading-tight text-muted-foreground"
                        title={userEmail}
                      >
                        {userEmail}
                      </p>
                    )}
                  </div>
                  {hasProfile && (
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground/60 transition-[transform,color] duration-150 group-hover:translate-x-0.5 group-hover:text-foreground"
                      aria-hidden="true"
                    />
                  )}
                </Wrapper>
              );
            })()}
          </div>

          <nav
            aria-label="Sidebar navigation"
            className="scroll-fade-y space-y-5 px-3 py-4 pb-6"
          >
            {sections.map((section, idx) => (
              <div key={section.title ?? idx}>
                {section.title && (
                  <p className="mb-2 px-2.5 font-[family-name:var(--font-display)] text-[11px] font-semibold uppercase tracking-[0.09em] text-muted-foreground/85">
                    {section.title}
                  </p>
                )}
                <div className="space-y-1">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = resolvedActiveTab === item.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleTabChange(item.id)}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_color-mix(in_srgb,var(--primary)_55%,transparent),inset_0_1px_0_rgba(255,255,255,0.22)] dark:bg-gradient-to-r dark:from-[#1d4ed8] dark:to-[#2563eb] dark:text-white dark:shadow-[0_6px_18px_-6px_rgba(37,99,235,0.55),inset_0_1px_0_rgba(255,255,255,0.18)]"
                          : "text-foreground/85 hover:bg-muted/75 hover:text-foreground",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-lg",
                          isActive
                            ? "bg-primary-foreground/15 text-primary-foreground ring-1 ring-primary-foreground/25 dark:bg-white/15 dark:text-white dark:ring-white/25"
                            : NAV_ICON_TONE_CLASS[item.tone],
                        )}
                      >
                        <Icon
                          className="size-4 shrink-0"
                          strokeWidth={isActive ? 2.2 : 2}
                          aria-hidden="true"
                        />
                      </span>
                      <span
                        className={cn(
                          "flex-1 truncate text-left text-sm leading-snug tracking-[-0.01em]",
                          isActive ? "font-semibold" : "font-medium",
                        )}
                      >
                        {item.label}
                      </span>
                      {item.badge ? (
                        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-semibold text-destructive-foreground tabular-nums">
                          {item.badge}
                        </span>
                      ) : null}
                      {isActive && (
                        <ChevronRight className="size-4 shrink-0 opacity-90" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            ))}
          </nav>
        </div>

        <div className="shrink-0 space-y-2 border-t border-border/80 bg-card px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
          <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/35 px-3 py-1.5">
            <span className="text-xs font-medium text-muted-foreground">Appearance</span>
            <ThemeToggleButton variant="ghost" className="size-9" />
          </div>
          <Button
            type="button"
            variant="ghost"
            className="group h-11 w-full justify-start gap-3 rounded-xl px-2.5 text-sm font-medium tracking-[-0.01em] text-foreground/80 hover:bg-destructive/10 hover:text-destructive-text"
            onClick={() => {
              onOpenChange(false);
              onLogout?.();
            }}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-lg",
                NAV_ICON_TONE_CLASS.red,
              )}
            >
              <LogOut className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            </span>
            Sign out
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
