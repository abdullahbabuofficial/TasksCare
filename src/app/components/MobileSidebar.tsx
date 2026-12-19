import {
  Home,
  Users,
  Briefcase,
  DollarSign,
  Settings,
  LogOut,
  Shield,
  TrendingUp,
  FileText,
  AlertTriangle,
  Globe,
  ChevronRight,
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
  LifeBuoy,
  Mail,
  User,
  Sparkles,
  Rocket,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { UserRole } from "./BottomNav";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "./ui/sheet";
import { roleLabel } from "@/lib/roles";
import { BrandLogo } from "./BrandLogo";

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

interface MobileSidebarProps {
  role: UserRole;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onLogout?: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const adminSections: NavSection[] = [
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
      { id: "events", label: "Events", icon: Sparkles },
      { id: "support", label: "Support Desk", icon: LifeBuoy },
      { id: "mailbox", label: "Mailbox", icon: Mail },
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
      { id: "fraud", label: "Fraud Monitor", icon: AlertTriangle },
      { id: "system-logs", label: "System Logs", icon: Activity },
      { id: "announcements", label: "Announcements", icon: Megaphone },
      { id: "broadcast", label: "Broadcast", icon: Send },
      { id: "post", label: "Blog Posts", icon: BookOpen },
      { id: "currency", label: "Currency Mgmt", icon: Globe },
      { id: "role-access", label: "Permissions", icon: Shield },
      { id: "settings", label: "Settings", icon: Settings },
    ],
  },
];

const agentSections: NavSection[] = [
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

const userSections: NavSection[] = [
  {
    items: [
      { id: "home",        label: "Home",        icon: Home },
      { id: "tasks",       label: "Tasks",       icon: Briefcase },
      { id: "earnings",    label: "Earnings",    icon: TrendingUp },
      { id: "wallet",      label: "Wallet",      icon: DollarSign },
      { id: "events",      label: "Events",      icon: Sparkles },
      { id: "referral",    label: "Referral",    icon: Gift },
      { id: "leaderboard", label: "Leaderboard", icon: Trophy },
      { id: "activity",    label: "Activity",    icon: Clock },
      { id: "blogs",       label: "Blog",        icon: BookOpen },
      { id: "agent-upgrade", label: "Become an Agent", icon: Rocket },
      { id: "help",        label: "Help & FAQ",  icon: HelpCircle },
      { id: "profile",     label: "Profile",     icon: User },
      { id: "settings",    label: "Settings",    icon: Settings },
    ],
  },
];

export function MobileSidebar({
  role,
  activeTab,
  onTabChange,
  onLogout,
  open,
  onOpenChange,
}: MobileSidebarProps) {
  const sections =
    role === "admin" ? adminSections : role === "agent" ? agentSections : userSections;

  const handleTabChange = (tab: string) => {
    onTabChange(tab);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="flex w-64 flex-col p-0">
        <SheetHeader className="flex h-16 shrink-0 flex-row items-center border-b p-0 px-4">
          <div className="min-w-0">
            <SheetTitle className="leading-none">
              <BrandLogo size="md" loading="eager" />
            </SheetTitle>
            <p className="mt-1 truncate text-xs text-muted-foreground">{roleLabel(role)}</p>
          </div>
        </SheetHeader>

        <nav className="flex-1 overflow-y-auto space-y-6 px-3 py-4">
          {sections.map((section, idx) => (
            <div key={idx}>
              {section.title && (
                <p className="px-3 text-xs font-medium text-muted-foreground mb-2">
                  {section.title}
                </p>
              )}
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;

                  return (
                    <button
                      key={item.id}
                      onClick={() => handleTabChange(item.id)}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-accent hover:text-foreground"
                      )}
                    >
                      <Icon className="size-5" />
                      <span className="flex-1 text-left">{item.label}</span>
                      {item.badge && (
                        <span className="flex size-5 items-center justify-center rounded-full bg-destructive text-xs text-destructive-foreground">
                          {item.badge}
                        </span>
                      )}
                      {isActive && <ChevronRight className="size-4" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
          <Button
            variant="ghost"
            className="w-full justify-start gap-3 text-muted-foreground"
            onClick={onLogout}
          >
            <LogOut className="size-5" />
            Logout
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
