import { ChevronRight, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import type { UserRole } from "./BottomNav";
import { roleLabel } from "@/lib/roles";
import { BrandLogo } from "./BrandLogo";
import {
  getNavSectionsForRole,
  NAV_ICON_TONE_CLASS,
  resolveSidebarActiveTab,
} from "./navSections";

interface DesktopSidebarProps {
  role: UserRole;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onLogout?: () => void;
}

export function DesktopSidebar({ role, activeTab, onTabChange, onLogout }: DesktopSidebarProps) {
  const sections = getNavSectionsForRole(role);
  const resolvedActiveTab = resolveSidebarActiveTab(role, activeTab);

  return (
    <aside className="hidden md:flex md:w-60 lg:w-64 flex-col border-r border-border/80 bg-card">
      <div className="flex h-14 shrink-0 items-center border-b border-border/80 px-4">
        <div className="min-w-0">
          <BrandLogo size="sm" loading="eager" />
          <p className="mt-0.5 truncate text-[11px] font-medium leading-none tracking-wide text-muted-foreground">
            {roleLabel(role)}
          </p>
        </div>
      </div>

      <nav
        aria-label="Sidebar navigation"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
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
                    onClick={() => onTabChange(item.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 transition-[background-color,color,box-shadow,transform] duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45",
                      isActive
                        ? "bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_color-mix(in_srgb,var(--primary)_55%,transparent),inset_0_1px_0_rgba(255,255,255,0.22)]"
                        : "text-foreground/85 hover:bg-muted/75 hover:text-foreground",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 group-hover:scale-105",
                        isActive
                          ? "bg-primary-foreground/15 text-primary-foreground ring-1 ring-primary-foreground/25 dark:bg-black/15 dark:ring-black/20"
                          : NAV_ICON_TONE_CLASS[item.tone],
                      )}
                    >
                      <Icon className="size-4 shrink-0" strokeWidth={isActive ? 2.2 : 2} aria-hidden="true" />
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
                    {isActive && <ChevronRight className="size-3.5 shrink-0 opacity-90" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-border/80 p-3">
        <Button
          type="button"
          variant="ghost"
          className="group h-10 w-full justify-start gap-2.5 rounded-xl px-2.5 text-sm font-medium tracking-[-0.01em] text-foreground/80 hover:bg-destructive/10 hover:text-destructive-text"
          onClick={onLogout}
        >
          <span
            aria-hidden="true"
            className={cn(
              "flex size-7 shrink-0 items-center justify-center rounded-lg transition-transform duration-150 group-hover:scale-105",
              NAV_ICON_TONE_CLASS.red,
            )}
          >
            <LogOut className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          </span>
          Sign Out
        </Button>
      </div>
    </aside>
  );
}
