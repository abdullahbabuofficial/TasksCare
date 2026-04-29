import {
  Users, Shield, Briefcase, FileText, DollarSign, TrendingUp, BarChart2,
  AlertTriangle, Globe, Lock, Settings, ChevronRight, Activity,
  Download, RefreshCw, Megaphone, Wallet, Send, ScanLine, Database,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import { demoToolsEnabled } from "@/lib/appConfig";
import { datedCsvName, downloadCsv } from "@/lib/exportCsv";
import { logAdminExportRemote } from "@/lib/api/mutationApi";

interface QuickLink {
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  color: string;
  badge?: string | number;
  badgeColor?: string;
}

const baseQuickLinks: QuickLink[] = [
  { id: "home", label: "Dashboard", description: "Platform overview", icon: Activity, color: "bg-primary/10 text-primary" },
  { id: "reports", label: "Reports & Analytics", description: "Revenue, user & task charts", icon: BarChart2, color: "bg-info/10 text-info" },
  { id: "users", label: "Users", description: "Manage all users", icon: Users, color: "bg-primary/10 text-primary" },
  { id: "agents", label: "Agents", description: "Manage agents", icon: Shield, color: "bg-secondary/10 text-secondary" },
  { id: "tasks", label: "Tasks", description: "All platform tasks", icon: Briefcase, color: "bg-info/10 text-info" },
  { id: "submissions", label: "Submissions", description: "Review task proofs", icon: FileText, color: "bg-warning/10 text-warning", badge: "2 pending" },
  { id: "kyc-review", label: "KYC Review", description: "Identity verification", icon: ScanLine, color: "bg-secondary/10 text-secondary", badge: "2 pending" },
  { id: "deposits", label: "Deposits", description: "Agent deposits", icon: DollarSign, color: "bg-success/10 text-success", badge: "3 pending" },
  { id: "withdrawals", label: "Withdrawals", description: "User withdrawals", icon: TrendingUp, color: "bg-destructive/10 text-destructive", badge: "5 pending" },
  { id: "transactions", label: "Transactions", description: "All transactions", icon: BarChart2, color: "bg-chart-4/10 text-chart-4" },
  { id: "wallet-adjust", label: "Wallet Adjust", description: "Manual balance adjustments", icon: Wallet, color: "bg-warning/10 text-warning" },
  { id: "referrals", label: "Referrals", description: "Commission settings", icon: Users, color: "bg-accent/10 text-accent-foreground" },
  { id: "fraud", label: "Fraud Monitor", description: "Security alerts", icon: AlertTriangle, color: "bg-destructive/10 text-destructive", badge: 3 },
  { id: "system-logs", label: "System Logs", description: "Platform audit trail", icon: Activity, color: "bg-muted text-muted-foreground" },
  { id: "announcements", label: "Announcements", description: "Platform broadcasts", icon: Megaphone, color: "bg-primary/10 text-primary" },
  { id: "broadcast", label: "Broadcast", description: "Multi-channel messaging", icon: Send, color: "bg-info/10 text-info" },
  { id: "currency", label: "Currency", description: "Exchange rate settings", icon: Globe, color: "bg-primary/10 text-primary" },
  { id: "role-access", label: "Permissions", description: "Role access control", icon: Lock, color: "bg-secondary/10 text-secondary" },
  { id: "settings", label: "Settings", description: "System configuration", icon: Settings, color: "bg-muted text-muted-foreground" },
];

const quickLinks: QuickLink[] = demoToolsEnabled
  ? [
      { id: "supabase-todo", label: "Supabase Integration", description: "Backend deployment roadmap", icon: Database, color: "bg-gradient-to-r from-blue-500 to-emerald-500 text-white", badge: "In Progress", badgeColor: "bg-blue-500/10 text-blue-600" },
      ...baseQuickLinks,
    ]
  : baseQuickLinks;

export function AdminMore() {
  const { setActiveTab, profiles, transactions, tasks, submissions } = useApp();

  // Live stats
  const pendingSubmissions = submissions.filter((submission) => submission.status === "pending").length;
  const pendingDeposits = transactions.filter((transaction) => transaction.type === "deposit" && transaction.status === "pending").length;
  const pendingWithdrawals = transactions.filter((transaction) => transaction.type === "withdrawal" && (transaction.status === "pending" || transaction.status === "processing")).length;
  const pendingKYC = profiles.filter((profile) => profile.kycStatus === "pending").length;
  const totalUsers = profiles.filter((profile) => profile.role === "user").length;
  const totalAgents = profiles.filter((profile) => profile.role === "agent").length;
  const activeTasks = tasks.filter((task) => task.status === "available").length;

  const handleExportReport = () => {
    downloadCsv(datedCsvName("admin_platform_summary"), [
      { metric: "totalUsers", value: totalUsers },
      { metric: "totalAgents", value: totalAgents },
      { metric: "activeTasks", value: activeTasks },
      { metric: "pendingSubmissions", value: pendingSubmissions },
      { metric: "pendingDeposits", value: pendingDeposits },
      { metric: "pendingWithdrawals", value: pendingWithdrawals },
      { metric: "pendingKyc", value: pendingKYC },
      {
        metric: "approvedDepositsUSD",
        value: transactions
          .filter((transaction) => transaction.type === "deposit" && transaction.status === "approved")
          .reduce((sum, transaction) => sum + transaction.amountUSD, 0),
      },
      {
        metric: "approvedWithdrawalsUSD",
        value: transactions
          .filter((transaction) => transaction.type === "withdrawal" && transaction.status === "approved")
          .reduce((sum, transaction) => sum + transaction.amountUSD, 0),
      },
    ]);
    void logAdminExportRemote("admin_platform_summary", 9);
    toast.success("Platform summary exported");
  };

  // Dynamic badge values
  const dynamicLinks = quickLinks.map((link) => {
    if (link.id === "submissions") return { ...link, badge: `${pendingSubmissions} pending` };
    if (link.id === "deposits") return { ...link, badge: `${pendingDeposits} pending` };
    if (link.id === "withdrawals") return { ...link, badge: `${pendingWithdrawals} pending` };
    if (link.id === "kyc-review") return { ...link, badge: pendingKYC > 0 ? `${pendingKYC} pending` : undefined };
    return link;
  });

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-secondary p-5 text-white">
          <h2 className="font-semibold">Admin Control Center</h2>
          <p className="mt-1 text-sm opacity-90">Quick access to all management sections</p>
          <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm">
            <div className="text-center">
              <p className="text-lg font-semibold">{totalUsers}</p>
              <p className="text-xs opacity-80">Users</p>
            </div>
            <div className="text-center border-x border-white/20">
              <p className="text-lg font-semibold">{totalAgents}</p>
              <p className="text-xs opacity-80">Agents</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold">{activeTasks}</p>
              <p className="text-xs opacity-80">Tasks</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Urgent Actions */}
      {(pendingSubmissions > 0 || pendingDeposits > 0 || pendingWithdrawals > 0) && (
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="size-4 text-destructive" />
            <h3 className="font-medium text-destructive">Requires Attention</h3>
          </div>
          <div className="space-y-2">
            {pendingSubmissions > 0 && (
              <button
                onClick={() => setActiveTab("submissions")}
                className="flex w-full items-center justify-between rounded-lg border border-warning/30 bg-warning/5 p-3 text-left transition-colors hover:bg-warning/10"
              >
                <div className="flex items-center gap-2">
                  <FileText className="size-4 text-warning" />
                  <span className="text-sm font-medium">{pendingSubmissions} Pending Submissions</span>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            )}
            {pendingDeposits > 0 && (
              <button
                onClick={() => setActiveTab("deposits")}
                className="flex w-full items-center justify-between rounded-lg border border-success/30 bg-success/5 p-3 text-left transition-colors hover:bg-success/10"
              >
                <div className="flex items-center gap-2">
                  <DollarSign className="size-4 text-success" />
                  <span className="text-sm font-medium">{pendingDeposits} Pending Deposits</span>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            )}
            {pendingWithdrawals > 0 && (
              <button
                onClick={() => setActiveTab("withdrawals")}
                className="flex w-full items-center justify-between rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-left transition-colors hover:bg-destructive/10"
              >
                <div className="flex items-center gap-2">
                  <TrendingUp className="size-4 text-destructive" />
                  <span className="text-sm font-medium">{pendingWithdrawals} Pending Withdrawals</span>
                </div>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            )}
          </div>
        </Card>
      )}

      {/* Quick Actions */}
      <div className="flex gap-3">
        <Button variant="outline" className="flex-1 gap-2" onClick={handleExportReport}>
          <Download className="size-4" />
          Export Report
        </Button>
        <Button variant="outline" className="flex-1 gap-2" onClick={() => toast.success("Platform data refreshed")}>
          <RefreshCw className="size-4" />
          Refresh Data
        </Button>
      </div>

      {/* All Sections Grid */}
      <Card className="p-4">
        <h3 className="mb-4 font-medium">All Sections</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {dynamicLinks.map((link) => {
            const Icon = link.icon;
            return (
              <button
                key={link.id}
                onClick={() => setActiveTab(link.id)}
                className="flex items-center gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-muted/50 active:scale-[0.98]"
              >
                <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${link.color}`}>
                  <Icon className="size-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium">{link.label}</p>
                    {link.badge && (
                      <Badge
                        variant="outline"
                        className={`py-0 text-xs ${
                          typeof link.badge === "number" || String(link.badge).includes("pending")
                            ? "border-warning/40 text-warning"
                            : ""
                        }`}
                      >
                        {link.badge}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{link.description}</p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
