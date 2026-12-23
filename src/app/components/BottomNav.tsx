import {
  House,
  BriefcaseBusiness,
  Gift,
  User,
  Users,
  WalletCards,
  ClipboardCheck,
  ChartNoAxesCombined,
  Crown,
  ShieldCheck,
  BadgeDollarSign,
  LayoutDashboard,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Icon3DVariant } from "./ui/icon-3d";
import { resolveBottomNavActiveTab } from "./navSections";

export type UserRole = "user" | "agent" | "admin";

type NavAccent = Extract<Icon3DVariant, "primary" | "info" | "success" | "accent" | "warning">;

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  accent: NavAccent;
}

interface BottomNavProps {
  role: UserRole;
  activeTab: string;
  onTabChange: (tab: string) => void;
}

const ACTIVE_TRAY: Record<NavAccent, string> = {
  primary: "bg-primary/[0.09] ring-1 ring-primary/20 dark:bg-primary/[0.14] dark:ring-primary/30",
  info: "bg-info/[0.09] ring-1 ring-info/20 dark:bg-info/[0.14] dark:ring-info/30",
  success: "bg-success/[0.09] ring-1 ring-success/20 dark:bg-success/[0.14] dark:ring-success/30",
  accent: "bg-accent/[0.16] ring-1 ring-accent/35 dark:bg-accent/[0.14] dark:ring-accent/30",
  warning: "bg-warning/[0.09] ring-1 ring-warning/20 dark:bg-warning/[0.14] dark:ring-warning/30",
};

const ACTIVE_LABEL: Record<NavAccent, string> = {
  primary: "text-primary",
  info: "text-info",
  success: "text-success-text",
  accent: "text-accent-text",
  warning: "text-warning-text",
};

const ACTIVE_DOT: Record<NavAccent, string> = {
  primary: "bg-primary",
  info: "bg-info",
  success: "bg-success",
  accent: "bg-accent-text dark:bg-accent",
  warning: "bg-warning",
};

const ICON_3D_CLASS: Record<NavAccent, string> = {
  primary: "icon-3d icon-3d-primary",
  info: "icon-3d icon-3d-info",
  success: "icon-3d icon-3d-success",
  accent: "icon-3d icon-3d-accent",
  warning: "icon-3d icon-3d-warning",
};

// User bottom nav: Home, Tasks, Earn, Rank, Refer
const userNavItems: NavItem[] = [
  { id: "home", label: "Home", icon: House, accent: "primary" },
  { id: "tasks", label: "Tasks", icon: BriefcaseBusiness, accent: "info" },
  { id: "earnings", label: "Earn", icon: ChartNoAxesCombined, accent: "success" },
  { id: "leaderboard", label: "Rank", icon: Crown, accent: "accent" },
  { id: "referral", label: "Refer", icon: Gift, accent: "warning" },
];

const agentNavItems: NavItem[] = [
  { id: "home", label: "Home", icon: House, accent: "primary" },
  { id: "tasks", label: "Tasks", icon: BriefcaseBusiness, accent: "info" },
  { id: "deposit", label: "Deposit", icon: WalletCards, accent: "success" },
  { id: "reviews", label: "Reviews", icon: ClipboardCheck, accent: "warning" },
  { id: "profile", label: "Profile", icon: User, accent: "accent" },
];

const adminNavItems: NavItem[] = [
  { id: "home", label: "Home", icon: LayoutDashboard, accent: "primary" },
  { id: "users", label: "Users", icon: Users, accent: "info" },
  { id: "tasks", label: "Tasks", icon: BriefcaseBusiness, accent: "warning" },
  { id: "submissions", label: "Reviews", icon: ShieldCheck, accent: "accent" },
  { id: "money", label: "Finance", icon: BadgeDollarSign, accent: "success" },
];

export function BottomNav({ role, activeTab, onTabChange }: BottomNavProps) {
  const navItems =
    role === "user" ? userNavItems : role === "agent" ? agentNavItems : adminNavItems;
  const resolvedActiveTab = resolveBottomNavActiveTab(role, activeTab);

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] pl-[max(0.75rem,env(safe-area-inset-left,0px))] pr-[max(0.75rem,env(safe-area-inset-right,0px))] [@media(max-height:440px)]:hidden md:hidden"
    >
      <div className="pointer-events-auto mx-auto grid max-w-md grid-cols-5 gap-1 rounded-[22px] border border-slate-900/[0.07] bg-white/82 p-1.5 backdrop-blur-xl shadow-[0_14px_34px_-10px_rgba(15,23,42,0.22),0_2px_8px_-2px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.92)] dark:border-white/[0.11] dark:bg-[#0f1729]/86 dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.09)]">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = resolvedActiveTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "group relative flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1.5 transition-[background-color,box-shadow,transform,color] duration-200 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45 focus-visible:ring-offset-0",
                isActive
                  ? ACTIVE_TRAY[item.accent]
                  : "hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.05]",
              )}
            >
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-[11px] transition-[transform,background-color,box-shadow] duration-200",
                  isActive
                    ? cn(ICON_3D_CLASS[item.accent], "-translate-y-0.5 scale-[1.04]")
                    : "bg-slate-100/90 text-muted-foreground ring-1 ring-slate-900/[0.05] group-hover:text-foreground dark:bg-white/[0.06] dark:ring-white/[0.07]",
                )}
              >
                <Icon
                  className={cn("size-[17px] shrink-0", isActive && "icon-3d-glyph")}
                  strokeWidth={isActive ? 2.25 : 1.9}
                  aria-hidden="true"
                />
              </span>
              <span
                className={cn(
                  "max-w-full truncate whitespace-nowrap text-[11px] leading-none tracking-[-0.01em]",
                  isActive
                    ? cn("font-semibold", ACTIVE_LABEL[item.accent])
                    : "font-medium text-muted-foreground group-hover:text-foreground",
                )}
              >
                {item.label}
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "h-0.5 rounded-full transition-all duration-200",
                  isActive ? cn("w-3.5 opacity-100", ACTIVE_DOT[item.accent]) : "w-0 opacity-0",
                )}
              />
            </button>
          );
        })}
      </div>
    </nav>
  );
}
