import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  BarChart2,
  BookOpen,
  Briefcase,
  Clock,
  FileText,
  Gift,
  Globe,
  HelpCircle,
  Home,
  KeyRound,
  LifeBuoy,
  Mail,
  Megaphone,
  Receipt,
  Rocket,
  ScanLine,
  Send,
  Settings,
  Share2,
  Shield,
  Sparkles,
  TrendingUp,
  Trophy,
  User,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { UserRole } from "./BottomNav";

export type NavIconTone =
  | "blue"
  | "sky"
  | "indigo"
  | "violet"
  | "emerald"
  | "teal"
  | "amber"
  | "gold"
  | "orange"
  | "rose"
  | "cyan"
  | "red"
  | "slate";

/** Soft, accessible colorful 2D icon pod classes (light + dark adaptive). */
export const NAV_ICON_TONE_CLASS: Record<NavIconTone, string> = {
  blue: "bg-primary/12 text-primary ring-1 ring-primary/15 dark:bg-primary/20 dark:text-[#60a5ff] dark:ring-primary/25",
  sky: "bg-sky-500/12 text-sky-700 ring-1 ring-sky-500/15 dark:bg-sky-400/18 dark:text-sky-300 dark:ring-sky-400/25",
  indigo: "bg-indigo-500/12 text-indigo-700 ring-1 ring-indigo-500/15 dark:bg-indigo-400/18 dark:text-indigo-300 dark:ring-indigo-400/25",
  violet: "bg-violet-500/12 text-violet-700 ring-1 ring-violet-500/15 dark:bg-violet-400/18 dark:text-violet-300 dark:ring-violet-400/25",
  emerald: "bg-success/12 text-success-text ring-1 ring-success/18 dark:bg-emerald-400/18 dark:text-emerald-300 dark:ring-emerald-400/25",
  teal: "bg-teal-500/12 text-teal-700 ring-1 ring-teal-500/18 dark:bg-teal-400/18 dark:text-teal-300 dark:ring-teal-400/25",
  amber: "bg-warning/14 text-warning-text ring-1 ring-warning/20 dark:bg-amber-400/18 dark:text-amber-300 dark:ring-amber-400/25",
  gold: "bg-accent/20 text-accent-text ring-1 ring-accent/30 dark:bg-amber-300/18 dark:text-amber-200 dark:ring-amber-300/25",
  orange: "bg-orange-500/12 text-orange-700 ring-1 ring-orange-500/18 dark:bg-orange-400/18 dark:text-orange-300 dark:ring-orange-400/25",
  rose: "bg-pink-500/12 text-pink-700 ring-1 ring-pink-500/18 dark:bg-pink-400/18 dark:text-pink-300 dark:ring-pink-400/25",
  cyan: "bg-cyan-500/12 text-cyan-700 ring-1 ring-cyan-500/18 dark:bg-cyan-400/18 dark:text-cyan-300 dark:ring-cyan-400/25",
  red: "bg-destructive/12 text-destructive-text ring-1 ring-destructive/18 dark:bg-rose-400/18 dark:text-rose-300 dark:ring-rose-400/25",
  slate: "bg-slate-500/12 text-slate-700 ring-1 ring-slate-500/18 dark:bg-slate-400/15 dark:text-slate-300 dark:ring-slate-400/22",
};

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  tone: NavIconTone;
  badge?: number;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const ADMIN_NAV_SECTIONS: NavSection[] = [
  {
    title: "Overview",
    items: [
      { id: "home", label: "Dashboard", icon: Home, tone: "blue" },
      { id: "reports", label: "Reports & Analytics", icon: BarChart2, tone: "indigo" },
    ],
  },
  {
    title: "Management",
    items: [
      { id: "users", label: "Users", icon: Users, tone: "sky" },
      { id: "agents", label: "Agents", icon: Shield, tone: "violet" },
      { id: "tasks", label: "Tasks", icon: Briefcase, tone: "blue" },
      { id: "submissions", label: "Submissions", icon: FileText, tone: "indigo" },
      { id: "kyc-review", label: "KYC Review", icon: ScanLine, tone: "teal" },
      { id: "events", label: "Events", icon: Sparkles, tone: "gold" },
      { id: "support", label: "Support Desk", icon: LifeBuoy, tone: "cyan" },
      { id: "mailbox", label: "Mailbox", icon: Mail, tone: "rose" },
    ],
  },
  {
    title: "Finance",
    items: [
      { id: "deposits", label: "Deposits", icon: ArrowDownToLine, tone: "emerald" },
      { id: "withdrawals", label: "Withdrawals", icon: ArrowUpFromLine, tone: "orange" },
      { id: "transactions", label: "Transactions", icon: Receipt, tone: "teal" },
      { id: "wallet-adjust", label: "Wallet Adjust", icon: Wallet, tone: "amber" },
    ],
  },
  {
    title: "System",
    items: [
      { id: "referrals", label: "Referrals", icon: Share2, tone: "rose" },
      { id: "fraud", label: "Fraud Monitor", icon: AlertTriangle, tone: "red" },
      { id: "system-logs", label: "System Logs", icon: Activity, tone: "indigo" },
      { id: "announcements", label: "Announcements", icon: Megaphone, tone: "orange" },
      { id: "broadcast", label: "Broadcast", icon: Send, tone: "sky" },
      { id: "post", label: "Blog Posts", icon: BookOpen, tone: "cyan" },
      { id: "currency", label: "Currency Mgmt", icon: Globe, tone: "emerald" },
      { id: "role-access", label: "Permissions", icon: KeyRound, tone: "violet" },
      { id: "settings", label: "Settings", icon: Settings, tone: "slate" },
    ],
  },
];

export const AGENT_NAV_SECTIONS: NavSection[] = [
  {
    title: "Overview",
    items: [
      { id: "home", label: "Dashboard", icon: Home, tone: "blue" },
      { id: "tasks", label: "My Tasks", icon: Briefcase, tone: "sky" },
      { id: "reviews", label: "Reviews", icon: FileText, tone: "indigo" },
      { id: "reports", label: "Reports", icon: BarChart2, tone: "violet" },
    ],
  },
  {
    title: "Finance",
    items: [
      { id: "deposit", label: "Deposit", icon: ArrowDownToLine, tone: "emerald" },
      { id: "wallet", label: "Wallet", icon: Wallet, tone: "teal" },
    ],
  },
  {
    title: "Account",
    items: [
      { id: "blogs", label: "Blog", icon: BookOpen, tone: "cyan" },
      { id: "profile", label: "Profile", icon: User, tone: "blue" },
      { id: "settings", label: "Settings", icon: Settings, tone: "slate" },
    ],
  },
];

export const USER_NAV_SECTIONS: NavSection[] = [
  {
    title: "Overview",
    items: [
      { id: "home", label: "Home", icon: Home, tone: "blue" },
      { id: "tasks", label: "Tasks", icon: Briefcase, tone: "sky" },
      { id: "activity", label: "Activity", icon: Clock, tone: "indigo" },
    ],
  },
  {
    title: "Earn & Wallet",
    items: [
      { id: "earnings", label: "Earnings", icon: TrendingUp, tone: "emerald" },
      { id: "wallet", label: "Wallet", icon: Wallet, tone: "teal" },
      { id: "events", label: "Events", icon: Sparkles, tone: "gold" },
      { id: "referral", label: "Referral", icon: Gift, tone: "rose" },
      { id: "leaderboard", label: "Leaderboard", icon: Trophy, tone: "amber" },
    ],
  },
  {
    title: "Account",
    items: [
      { id: "blogs", label: "Blog", icon: BookOpen, tone: "cyan" },
      { id: "agent-upgrade", label: "Become an Agent", icon: Rocket, tone: "violet" },
      { id: "help", label: "Help & FAQ", icon: HelpCircle, tone: "sky" },
      { id: "profile", label: "Profile", icon: User, tone: "blue" },
      { id: "settings", label: "Settings", icon: Settings, tone: "slate" },
    ],
  },
];

export function getNavSectionsForRole(role: UserRole): NavSection[] {
  if (role === "admin") return ADMIN_NAV_SECTIONS;
  if (role === "agent") return AGENT_NAV_SECTIONS;
  return USER_NAV_SECTIONS;
}

const SIDEBAR_PARENT_TAB: Record<string, string> = {
  "task-details": "tasks",
  "create-task": "tasks",
  withdraw: "wallet",
};

const ADMIN_FINANCE_TABS = new Set([
  "deposits",
  "withdrawals",
  "transactions",
  "wallet-adjust",
]);

/** Maps child/sub-route tabs to their parent sidebar nav item so active state persists. */
export function resolveSidebarActiveTab(role: UserRole, activeTab: string): string {
  if (role === "admin" && activeTab === "withdraw") return activeTab;
  return SIDEBAR_PARENT_TAB[activeTab] ?? activeTab;
}

/** Maps child/sub-route tabs to their parent BottomNav item so active state persists. */
export function resolveBottomNavActiveTab(role: UserRole, activeTab: string): string {
  if (role === "admin" && ADMIN_FINANCE_TABS.has(activeTab)) {
    return "money";
  }
  return resolveSidebarActiveTab(role, activeTab);
}
