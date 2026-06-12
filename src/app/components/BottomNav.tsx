import { Home, Briefcase, Gift, User, Users, DollarSign, ClipboardList, TrendingUp, Trophy, FileText, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type UserRole = "user" | "agent" | "admin";

interface NavItem { id: string; label: string; icon: LucideIcon; }
interface BottomNavProps { role: UserRole; activeTab: string; onTabChange: (tab: string) => void; }

// User bottom nav: Home, Tasks, Earn, Leaderboard, Refer
const userNavItems: NavItem[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "tasks", label: "Tasks", icon: Briefcase },
  { id: "earnings", label: "Earn", icon: TrendingUp },
  { id: "leaderboard", label: "Rank", icon: Trophy },
  { id: "referral", label: "Refer", icon: Gift },
];

const agentNavItems: NavItem[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "tasks", label: "Tasks", icon: Briefcase },
  { id: "deposit", label: "Deposit", icon: DollarSign },
  { id: "reviews", label: "Reviews", icon: ClipboardList },
  { id: "profile", label: "Profile", icon: User },
];

const adminNavItems: NavItem[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "users", label: "Users", icon: Users },
  { id: "tasks", label: "Tasks", icon: Briefcase },
  { id: "submissions", label: "Reviews", icon: FileText },
  { id: "money", label: "Finance", icon: DollarSign },
];

export function BottomNav({ role, activeTab, onTabChange }: BottomNavProps) {
  const navItems = role === "user" ? userNavItems : role === "agent" ? agentNavItems : adminNavItems;

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-card/95 backdrop-blur-md md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <div className="flex h-14 items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              aria-label={item.label}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 py-1.5 transition-colors",
                isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className={cn("size-[1.125rem]", isActive && "fill-primary/20")} strokeWidth={isActive ? 2.5 : 2} />
              <span className="max-w-full truncate text-[10px] font-medium leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
