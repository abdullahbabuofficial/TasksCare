import { useEffect, useState } from "react";
import { Users, Shield, DollarSign, Briefcase, TrendingUp, TrendingDown, AlertTriangle, CheckCircle, Activity, ScanLine, ArrowRight, FileText, Zap, UserPlus, LifeBuoy, Mail, LayoutDashboard } from "lucide-react";
import { StatCard } from "../../components/StatCard";
import { EmptyState } from "../../components/EmptyState";
import { ChartTooltip } from "@/app/components/ui/chart-tooltip";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { useApp } from "../../contexts/AppContext";
import { StatCardSkeleton } from "../../components/LoadingSkeletons";
import { Skeleton } from "../../components/ui/skeleton";
import { convertCurrency } from "@/lib/money";
import { Progress } from "../../components/ui/progress";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { fetchAgentUpgradeRequestsRemote } from "@/lib/api/mutationApi";
import {
  fetchAdminDailyVolumeRemote,
  fetchAdminOverviewStatsRemote,
  type AdminOverviewStats,
  type DailyVolumeRow,
} from "@/lib/api/remoteData";

export function AdminHome() {
  const { currency, setActiveTab, profiles, tasks, transactions, submissions, dailyStats, isDataLoading, remoteDataEnabled } = useApp();
  const [pendingAgentUpgrades, setPendingAgentUpgrades] = useState(0);
  const [overviewStats, setOverviewStats] = useState<AdminOverviewStats | null>(null);
  const [dailyVolume, setDailyVolume] = useState<DailyVolumeRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const rows = await fetchAgentUpgradeRequestsRemote();
        if (!cancelled) setPendingAgentUpgrades(Array.isArray(rows) ? rows.length : 0);
      } catch {
        // RPC already swallows errors; keep count at 0 to avoid blocking the dashboard.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [overview, volume] = await Promise.all([
          fetchAdminOverviewStatsRemote(),
          fetchAdminDailyVolumeRemote(30),
        ]);
        if (cancelled) return;
        if (overview) setOverviewStats(overview);
        if (volume) setDailyVolume(volume);
      } catch (err) {
        // Non-fatal: the dashboard falls back to context-derived numbers.
        console.error("[AdminHome] overview/volume load failed:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const totalUsers = overviewStats?.totalUsers ?? profiles.filter((profile) => profile.role === "user").length;
  const totalAgents = overviewStats?.totalAgents ?? profiles.filter((profile) => profile.role === "agent").length;
  const totalDeposits = overviewStats?.lifetimeDepositsUsd ?? transactions
    .filter((t) => t.type === "deposit" && t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const totalWithdrawals = overviewStats?.lifetimeWithdrawalsUsd ?? transactions
    .filter((t) => t.type === "withdrawal" && t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const totalTaskVolume = tasks.length;
  const taskPayouts = overviewStats?.lifetimeEarningsUsd ?? transactions
    .filter((t) => t.type === "earning" && t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const systemBalance = overviewStats?.systemBalanceUsd ?? (totalDeposits - totalWithdrawals - taskPayouts);

  const pendingDeposits = overviewStats?.pendingDeposits ?? transactions.filter(
    (t) => t.type === "deposit" && t.status === "pending"
  ).length;

  const pendingWithdrawals = overviewStats?.pendingWithdrawals ?? transactions.filter(
    (t) => t.type === "withdrawal" && (t.status === "pending" || t.status === "processing")
  ).length;

  const pendingSubmissions = submissions.filter((s) => s.status === "pending").length;
  const flaggedSubmissions = submissions.filter((s) => s.status === "flagged").length;
  const pendingKYC = overviewStats?.kycPending ?? profiles.filter((profile) => profile.kycStatus === "pending").length;
  const activeUsers = overviewStats?.activeUsers30d ?? profiles.filter((profile) => profile.role === "user" && profile.status === "active").length;
  const totalActionItems =
    pendingDeposits +
    pendingWithdrawals +
    pendingSubmissions +
    pendingKYC +
    pendingAgentUpgrades +
    flaggedSubmissions;

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  function computeTrend(values: number[], days = 7): { value: string; positive: boolean } | undefined {
    const recent = values.slice(-days).reduce((s, v) => s + v, 0);
    const prev = values.slice(-days * 2, -days).reduce((s, v) => s + v, 0);
    if (prev === 0) return undefined;
    const pct = Math.round(((recent - prev) / prev) * 100);
    return { value: `${Math.abs(pct)}%`, positive: pct >= 0 };
  }

  const userTrend = computeTrend((dailyVolume.length > 0 ? dailyVolume.map((s) => s.newUsers) : dailyStats.map((s) => s.new_users)));
  const agentTrend = computeTrend((dailyVolume.length > 0 ? dailyVolume.map((s) => s.newAgents) : dailyStats.map((s) => s.new_agents)));

  // Financial overview progress bars (relative to the highest value)
  const maxTx = Math.max(totalDeposits, totalWithdrawals, taskPayouts, 1);
  const depositPct = Math.round((totalDeposits / maxTx) * 100);
  const withdrawalPct = Math.round((totalWithdrawals / maxTx) * 100);
  const payoutPct = Math.round((taskPayouts / maxTx) * 100);

  // Platform health score (simple calculation)
  const healthScore = Math.round(
    (activeUsers / Math.max(1, totalUsers)) * 40 +
    (flaggedSubmissions === 0 ? 30 : Math.max(0, 30 - flaggedSubmissions * 10)) +
    (pendingDeposits < 5 ? 20 : 10) +
    10
  );

  // Build last-7-days platform growth chart from dailyStats (last 7 entries)
  const platformGrowth = (dailyVolume.length > 0 ? dailyVolume.slice(-7).map((s) => ({
    date: new Date(s.statDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    users: s.newUsers,
    agents: s.newAgents,
    tasks: s.taskSubmissions,
    revenue: Number(s.depositVolumeUsd.toFixed(2)),
  })) : dailyStats.slice(-7).map((s) => ({
    date: new Date(s.stat_date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    users: s.new_users,
    agents: s.new_agents,
    tasks: s.new_tasks,
    revenue: Number(s.revenue_usd.toFixed(2)),
  })));

  if (remoteDataEnabled && isDataLoading && profiles.length === 0 && transactions.length === 0 && !overviewStats) {
    return (
      <PageContainer variant="dashboard">
        <PageHeader
          eyebrow="Admin"
          icon={LayoutDashboard}
          title="Dashboard"
          description="Action items and recent activity at a glance."
        />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <Card className="gap-4 p-5">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="mx-auto h-14 w-28" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-20 w-full" />
          </Card>
          <Card className="gap-3 p-5 lg:col-span-2">
            <Skeleton className="h-6 w-44" />
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </Card>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={LayoutDashboard}
        title="Dashboard"
        description="Action items and recent activity at a glance."
      />

      {/* ── KPI Stats Row ── */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          icon={Users}
          label="Total Users"
          value={totalUsers.toString()}
          trend={userTrend}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={Shield}
          label="Total Agents"
          value={totalAgents.toString()}
          trend={agentTrend}
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
        <StatCard
          icon={Briefcase}
          label="Active Tasks"
          value={totalTaskVolume.toString()}
          iconColor="text-info"
          iconBgColor="bg-info/10"
        />
        <StatCard
          icon={DollarSign}
          label="System Balance"
          value={fmt(systemBalance)}
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
      </div>

      {/* ── Platform Health + Action Items ── */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Activity Snapshot (heuristic score) */}
        <Card className="gap-0 p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10">
              <Activity className="size-5 text-primary" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">Activity Snapshot</p>
              <p className="truncate text-xs text-muted-foreground">Heuristic activity score</p>
            </div>
            <Badge
              variant="outline"
              className={`ml-auto shrink-0 text-xs font-semibold ${healthScore >= 80 ? "text-success-text border-success/30" :
                  healthScore >= 60 ? "text-warning-text border-warning/30" :
                    "text-destructive-text border-destructive/30"
                }`}
            >
              {healthScore >= 80 ? "Healthy" : healthScore >= 60 ? "Fair" : "Warning"}
            </Badge>
          </div>
          <div className="text-center">
            <span className="text-5xl font-semibold text-primary">{healthScore}</span>
            <span className="text-xl text-muted-foreground">/100</span>
          </div>
          <Progress
            value={healthScore}
            className={`mt-3 h-3 ${healthScore >= 80 ? "[&>div]:bg-success" :
                healthScore >= 60 ? "[&>div]:bg-warning" :
                  "[&>div]:bg-destructive"
              }`}
          />
          <div className="mt-4 space-y-2">
            {[
              { label: "Active Users", value: `${activeUsers}/${totalUsers}`, ok: activeUsers === totalUsers },
              { label: "Fraud Alerts", value: flaggedSubmissions > 0 ? `${flaggedSubmissions} flagged` : "Clean", ok: flaggedSubmissions === 0 },
              { label: "KYC Pending", value: `${pendingKYC} users`, ok: pendingKYC === 0 },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{item.label}</span>
                <span className={item.ok ? "text-success-text font-medium" : "text-warning-text font-medium"}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Action Required Items */}
        <Card className="gap-0 p-4 sm:p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-warning/10">
                <Zap className="size-5 text-warning-text" />
              </div>
              <p className="font-medium">Action Required</p>
            </div>
            <Badge
              variant="outline"
              className={
                totalActionItems === 0
                  ? "w-fit border-success/30 bg-success/5 text-xs text-success-text"
                  : "w-fit border-destructive/30 text-xs text-destructive-text"
              }
            >
              {totalActionItems === 0 ? "All clear" : `${totalActionItems} pending`}
            </Badge>
          </div>
          <div className="space-y-2">
            {[
              {
                icon: DollarSign, label: "Pending Deposits",
                count: pendingDeposits, tab: "deposits",
                color: "border-success/40 bg-success/5",
                iconColor: "text-success-text bg-success/10",
              },
              {
                icon: TrendingUp, label: "Withdrawal Requests",
                count: pendingWithdrawals, tab: "withdrawals",
                color: "border-warning/40 bg-warning/5",
                iconColor: "text-warning-text bg-warning/10",
              },
              {
                icon: FileText, label: "Submissions to Review",
                count: pendingSubmissions, tab: "submissions",
                color: "border-primary/30 bg-primary/5",
                iconColor: "text-primary bg-primary/10",
              },
              {
                icon: ScanLine, label: "KYC Reviews",
                count: pendingKYC, tab: "kyc-review",
                color: "border-info/40 bg-info/5",
                iconColor: "text-info bg-info/10",
              },
              {
                icon: UserPlus, label: "Agent Upgrade Requests",
                count: pendingAgentUpgrades, tab: "agents",
                color: "border-accent/40 bg-accent/[0.06]",
                iconColor: "text-accent-text bg-accent/15",
              },
              {
                icon: AlertTriangle, label: "Fraud Flags",
                count: flaggedSubmissions, tab: "fraud",
                color: "border-destructive/40 bg-destructive/5",
                iconColor: "text-destructive-text bg-destructive/10",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.tab}
                  type="button"
                  onClick={() => setActiveTab(item.tab)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition-all hover:shadow-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${item.color}`}
                >
                  <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${item.iconColor}`}>
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.label}</span>
                  <Badge variant="outline" className="shrink-0 font-semibold tabular-nums">
                    {item.count}
                  </Badge>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      {/* ── Platform Growth Chart ── */}
      <Card className="gap-0 p-4">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-medium">Platform Growth (Last 7 Days)</h2>
          <Button size="sm" variant="ghost" onClick={() => setActiveTab("reports")}>
            Full Report <ArrowRight className="ml-1 size-3.5" />
          </Button>
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={platformGrowth}>
            <defs>
              <linearGradient id="ah-colorUsers" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="ah-colorRevenue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--success)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--success)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="ah-colorTasks" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.25} />
                <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} />
            <YAxis
              width={40}
              stroke="var(--muted-foreground)"
              fontSize={11}
              tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : `${v}`)}
            />
            <Tooltip content={<ChartTooltip />} />
            <Legend />
            <Area key="area-users" type="monotone" dataKey="users" name="Users" stroke="var(--primary)" strokeWidth={2} fill="url(#ah-colorUsers)" />
            <Area key="area-tasks" type="monotone" dataKey="tasks" name="Tasks" stroke="var(--accent)" strokeWidth={2} fill="url(#ah-colorTasks)" />
            <Area key="area-revenue" type="monotone" dataKey="revenue" name="Revenue ($)" stroke="var(--success)" strokeWidth={2} fill="url(#ah-colorRevenue)" />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      {/* ── Financial Overview + Recent Activity ── */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="gap-0 p-4">
          <h2 className="mb-4 text-base font-medium">Financial Overview</h2>
          <div className="space-y-4">
            {[
              { icon: TrendingDown, label: "Total Deposits", value: fmt(totalDeposits), pct: depositPct, iconColor: "text-success-text" },
              { icon: TrendingUp, label: "Total Withdrawals", value: fmt(totalWithdrawals), pct: withdrawalPct, iconColor: "text-warning-text" },
              { icon: CheckCircle, label: "Task Payouts", value: fmt(taskPayouts), pct: payoutPct, iconColor: "text-primary" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <Icon className={`size-4 ${item.iconColor}`} />
                      {item.label}
                    </span>
                    <span className="font-semibold">{item.value}</span>
                  </div>
                  <Progress value={item.pct} className="mt-2" />
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="gap-0 p-4">
          <h2 className="mb-4 text-base font-medium">Recent Activity</h2>
          {transactions.length === 0 ? (
            <EmptyState
              compact
              icon={Activity}
              title="No recent activity"
              description="New deposits, payouts, and withdrawals will appear here."
            />
          ) : (
          <div className="space-y-3">
            {transactions.slice(0, 5).map((transaction) => {
              const txUser = profiles.find((profile) => profile.id === transaction.userId);
              const getActivityLabel = () => {
                switch (transaction.type) {
                  case "earning": return { action: "completed task", color: "text-success-text" };
                  case "withdrawal": return { action: "requested withdrawal", color: "text-warning-text" };
                  case "deposit": return { action: "made deposit", color: "text-primary" };
                  case "commission": return { action: "earned commission", color: "text-accent-text" };
                  default: return { action: "performed action", color: "text-muted-foreground" };
                }
              };
              const { action, color } = getActivityLabel();
              return (
                <div key={transaction.id} className="flex items-start gap-3 rounded-lg border p-3 sm:items-center">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-sm font-semibold">
                    {txUser ? txUser.name.charAt(0) : "U"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm">
                      <span className="font-medium">{txUser ? txUser.name : "Unknown"}</span>{" "}
                      <span className={`text-xs ${color}`}>{action}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">{transaction.date}</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-success-text">
                    {fmt(transaction.amountUSD)}
                  </span>
                </div>
              );
            })}
          </div>
          )}
        </Card>
      </div>

      {/* ── Quick Admin Actions ── */}
      <Card className="gap-0 p-4">
        <h2 className="mb-3 text-base font-medium">Quick Admin Actions</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            { icon: Users, label: "Manage Users", tab: "users", bg: "bg-primary/10 text-primary" },
            { icon: Shield, label: "Manage Agents", tab: "agents", bg: "bg-success/10 text-success-text" },
            { icon: AlertTriangle, label: "Fraud Monitor", tab: "fraud", bg: "bg-destructive/10 text-destructive-text" },
            { icon: ScanLine, label: "KYC Review", tab: "kyc-review", bg: "bg-info/10 text-info" },
            { icon: LifeBuoy, label: "Support Desk", tab: "support", bg: "bg-accent/15 text-accent-text" },
            { icon: Mail, label: "Mailbox", tab: "mailbox", bg: "bg-primary/10 text-primary" },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.tab}
                type="button"
                onClick={() => setActiveTab(action.tab)}
                className="flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all hover:border-primary/20 hover:shadow-sm sm:p-4"
              >
                <div className={`flex size-10 items-center justify-center rounded-xl ${action.bg}`}>
                  <Icon className="size-5" aria-hidden="true" />
                </div>
                <span className="text-xs font-medium">{action.label}</span>
              </button>
            );
          })}
        </div>
      </Card>
    </PageContainer>
  );
}
