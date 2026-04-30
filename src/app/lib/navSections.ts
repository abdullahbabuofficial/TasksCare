import {
  Home,
  Users,
  Briefcase,
  DollarSign,
  Settings,
  Shield,
  TrendingUp,
  FileText,
  AlertTriangle,
  Globe,
  Trophy,
  HelpCircle,
  Gift,
  Megaphone,
  Wallet,
  Clock,
  Send,
  ScanLine,
  BarChart2,
  Activity,
  BookOpen,
  User,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export const adminSections: NavSection[] = [
  {
    title: "Overview",
    items: [
      { id: "home", label: "Dashboard", icon: Home },
      { id: "reports", label: "Reports & Analytics", icon: BarChart2 },
    ],
  },
  {
    title: "Management",
    items: [
      { id: "users", label: "Users", icon: Users },
      { id: "agents", label: "Agents", icon: Shield },
      { id: "tasks", label: "Tasks", icon: Briefcase },
      { id: "submissions", label: "Submissions", icon: FileText },
      { id: "kyc-review", label: "KYC Review", icon: ScanLine },
    ],
  },
  {
    title: "Finance",
    items: [
      { id: "deposits", label: "Deposits", icon: DollarSign },
      { id: "withdrawals", label: "Withdrawals", icon: TrendingUp },
      { id: "transactions", label: "Transactions", icon: FileText },
      { id: "wallet-adjust", label: "Wallet Adjust", icon: Wallet },
    ],
  },
  {
    title: "System",
    items: [
      { id: "referrals", label: "Referrals", icon: Users },
      { id: "fraud", label: "Fraud Monitor", icon: AlertTriangle, badge: 3 },
      { id: "system-logs", label: "System Logs", icon: Activity },
      { id: "announcements", label: "Announcements", icon: Megaphone },
      { id: "broadcast", label: "Broadcast", icon: Send },
      { id: "post", label: "Blog Posts", icon: BookOpen },
      { id: "currency", label: "Currency", icon: Globe },
      { id: "role-access", label: "Permissions", icon: Shield },
      { id: "settings", label: "Settings", icon: Settings },
    ],
  },
];

export const agentSections: NavSection[] = [
  {
    items: [
      { id: "home", label: "Dashboard", icon: Home },
      { id: "tasks", label: "My Tasks", icon: Briefcase },
      { id: "deposit", label: "Deposit", icon: DollarSign },
      { id: "reviews", label: "Reviews", icon: FileText },
      { id: "wallet", label: "Wallet", icon: DollarSign },
      { id: "reports", label: "Reports", icon: TrendingUp },
      { id: "settings", label: "Settings", icon: Settings },
    ],
  },
];

export const userSections: NavSection[] = [
  {
    items: [
      { id: "home",        label: "Home",        icon: Home },
      { id: "tasks",       label: "Tasks",       icon: Briefcase },
      { id: "earnings",    label: "Earnings",    icon: TrendingUp },
      { id: "wallet",      label: "Wallet",      icon: DollarSign },
      { id: "referral",    label: "Referral",    icon: Gift },
      { id: "leaderboard", label: "Leaderboard", icon: Trophy },
      { id: "activity",    label: "Activity",    icon: Clock },
      { id: "blogs",       label: "Blog",        icon: BookOpen },
      { id: "help",        label: "Help & FAQ",  icon: HelpCircle },
      { id: "profile",     label: "Profile",     icon: User },
      { id: "settings",    label: "Settings",    icon: Settings },
    ],
  },
];
