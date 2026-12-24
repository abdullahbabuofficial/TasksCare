import { useState, useMemo, useEffect } from "react";
import {
  TrendingUp, TrendingDown, DollarSign, Users, Briefcase, Download,
  BarChart2, Activity, ArrowUpRight,
  ArrowDownRight, Target, Globe,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { StatCard } from "../../components/StatCard";
import { StatCardSkeleton } from "../../components/LoadingSkeletons";
import { Skeleton } from "../../components/ui/skeleton";
import { EmptyState } from "../../components/EmptyState";
import { ChartTooltip } from "@/app/components/ui/chart-tooltip";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { useIsMobile } from "../../components/ui/use-mobile";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line, PieChart as RechartsPieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import { datedCsvName, downloadCsv, type CsvRow } from "@/lib/exportCsv";
import { logAdminExportRemote } from "@/lib/api/mutationApi";
import {
  fetchAdminDailyVolumeRemote,
  fetchAdminOverviewStatsRemote,
  type AdminOverviewStats,
  type DailyVolumeRow,
} from "@/lib/api/remoteData";

const CHART_COLORS = [
  "var(--primary)",
  "var(--chart-4)",
  "var(--success)",
  "var(--warning)",
  "var(--info)",
];

const CHART_BG_CLASSES = [
  "bg-primary",
  "bg-chart-4",
  "bg-success",
  "bg-warning",
  "bg-info",
];

const formatCompactAxis = (v: number): string => {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(v / 1_000).toFixed(0)}k`;
  return String(v);
};

const formatCompactCurrencyAxis = (v: number): string => {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `$${(v / 1_000).toFixed(0)}k`;
  return `$${v}`;
};

// ─── Component ────────────────────────────────────────────────────────────────

export function AdminReports() {
  const { currency, profiles, tasks, transactions, dailyStats, submissions, isDataLoading, remoteDataEnabled } = useApp();
  const isMobile = useIsMobile();
  const [dateRange, setDateRange] = useState("7d");
  const [reportTab, setReportTab] = useState("overview");
  const [overviewStats, setOverviewStats] = useState<AdminOverviewStats | null>(null);
  const [dailyVolume, setDailyVolume] = useState<DailyVolumeRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [overview, volume] = await Promise.all([
        fetchAdminOverviewStatsRemote(),
        fetchAdminDailyVolumeRemote(365),
      ]);
      if (cancelled) return;
      if (overview) setOverviewStats(overview);
      if (volume) setDailyVolume(volume);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Live stats from real context data (lifetime KPIs from overviewStats RPC)
  const totalUsers = overviewStats?.totalUsers ?? profiles.filter((profile) => profile.role === "user").length;
  const totalAgents = overviewStats?.totalAgents ?? profiles.filter((profile) => profile.role === "agent").length;
  const totalDepositsUSD = overviewStats?.lifetimeDepositsUsd ?? transactions
    .filter((t) => t.type === "deposit" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const totalWithdrawalsUSD = overviewStats?.lifetimeWithdrawalsUsd ?? transactions
    .filter((t) => t.type === "withdrawal" && t.status !== "rejected")
    .reduce((s, t) => s + t.amountUSD, 0);
  const taskPayoutsUSD = overviewStats?.lifetimeEarningsUsd ?? transactions
    .filter((t) => t.type === "earning" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const netRevenue = totalDepositsUSD - totalWithdrawalsUSD - taskPayoutsUSD;
  const approvedSubmissions = submissions.filter((s) => s.status === "approved").length;
  const avgReward = tasks.length > 0
    ? tasks.reduce((s, t) => s + t.rewardUSD, 0) / tasks.length
    : 0;
  const completionRate = submissions.length > 0
    ? Math.round((approvedSubmissions / submissions.length) * 100)
    : 0;
  const kycVerified = profiles.filter((p) => p.kycStatus === "approved").length;

  // Days filter for dailyStats charts
  const sourceLength = dailyVolume.length > 0 ? dailyVolume.length : dailyStats.length;
  const daysFilter = dateRange === "7d" ? 7 : dateRange === "30d" ? 30 : dateRange === "90d" ? 90 : sourceLength;

  // Daily data from Supabase dailyStats RPC
  const dailyData = useMemo(
    () => dailyVolume.length > 0
      ? dailyVolume.slice(-daysFilter).map((s) => ({
        date: new Date(s.statDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        users: s.newUsers,
        tasks: s.taskSubmissions,
        revenue: Number(s.depositVolumeUsd.toFixed(2)),
        submissions: s.taskSubmissions,
      }))
      : dailyStats.slice(-daysFilter).map((s) => ({
        date: new Date(s.stat_date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        users: s.new_users,
        tasks: s.new_tasks,
        revenue: Number(s.revenue_usd.toFixed(2)),
        submissions: s.submissions,
      })),
    [dailyVolume, dailyStats, daysFilter],
  );

  // Monthly revenue aggregation from dailyStats
  const revenueData = useMemo(() => {
    const byMonth: Record<string, { month: string; deposits: number; withdrawals: number; taskPayouts: number; netRevenue: number }> = {};
    if (dailyVolume.length > 0) {
      dailyVolume.forEach((s) => {
        const month = new Date(s.statDate).toLocaleDateString("en-US", { month: "short" });
        if (!byMonth[month]) {
          byMonth[month] = { month, deposits: 0, withdrawals: 0, taskPayouts: 0, netRevenue: 0 };
        }
        byMonth[month].deposits += Number(s.depositVolumeUsd);
        byMonth[month].withdrawals += Number(s.withdrawalVolumeUsd);
        byMonth[month].taskPayouts += Number(s.earningVolumeUsd);
      });
    } else {
      dailyStats.forEach((s) => {
        const month = new Date(s.stat_date).toLocaleDateString("en-US", { month: "short" });
        if (!byMonth[month]) {
          byMonth[month] = { month, deposits: 0, withdrawals: 0, taskPayouts: 0, netRevenue: 0 };
        }
        byMonth[month].taskPayouts += Number(s.revenue_usd);
        byMonth[month].withdrawals += Number(s.withdrawals_usd);
      });
    }
    Object.values(byMonth).forEach((m) => {
      m.netRevenue = Number((m.deposits - m.withdrawals - m.taskPayouts).toFixed(2));
      m.deposits = Number(m.deposits.toFixed(2));
      m.taskPayouts = Number(m.taskPayouts.toFixed(2));
      m.withdrawals = Number(m.withdrawals.toFixed(2));
    });
    return Object.values(byMonth);
  }, [dailyVolume, dailyStats]);

  // Task type distribution from real tasks
  const taskTypeData = useMemo(() => {
    const byType: Record<string, { name: string; count: number; revenue: number; color: string; bgClass: string }> = {};
    let colorIdx = 0;
    tasks.forEach((t) => {
      const label = t.type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      if (!byType[t.type]) {
        const idx = colorIdx++ % CHART_COLORS.length;
        byType[t.type] = {
          name: label,
          count: 0,
          revenue: 0,
          color: CHART_COLORS[idx],
          bgClass: CHART_BG_CLASSES[idx],
        };
      }
      byType[t.type].count += 1;
      byType[t.type].revenue = Number((byType[t.type].revenue + t.rewardUSD).toFixed(2));
    });
    return Object.values(byType).sort((a, b) => b.count - a.count);
  }, [tasks]);

  // Agent performance from real profiles + transactions + tasks
  const agentPerformance = useMemo(() => {
    const agents = profiles.filter((p) => p.role === "agent");
    return agents.map((agent) => {
      const agentTasks = tasks.filter((t) => t.createdBy === agent.id);
      const tasksCreated = agentTasks.length;
      const completions = agentTasks.reduce((s, t) => s + (t.totalSlots - t.slotsAvailable), 0);
      const budget = transactions
        .filter((t) => t.userId === agent.id && t.type === "deposit" && t.status === "approved")
        .reduce((s, t) => s + t.amountUSD, 0);
      const earned = transactions
        .filter((t) => t.userId === agent.id && (t.type === "earning" || t.type === "commission") && t.status === "approved")
        .reduce((s, t) => s + t.amountUSD, 0);
      return { name: agent.name, tasksCreated, completions, budget: Number(budget.toFixed(2)), earned: Number(earned.toFixed(2)) };
    }).sort((a, b) => b.completions - a.completions);
  }, [profiles, tasks, transactions]);

  // Conversion funnel from real data
  const conversionFunnelData = useMemo(() => {
    const registered = profiles.length;
    const kycOk = kycVerified;
    const didTask = approvedSubmissions;
    const withdrew = transactions.filter((t) => t.type === "withdrawal" && (t.status === "approved" || t.status === "completed")).length;
    return [
      {
        stage: "Registered",
        value: registered,
        progressClass: "[&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary",
      },
      {
        stage: "KYC Verified",
        value: kycOk,
        progressClass: "[&::-webkit-progress-value]:bg-chart-4 [&::-moz-progress-bar]:bg-chart-4",
      },
      {
        stage: "Task Completed",
        value: didTask,
        progressClass: "[&::-webkit-progress-value]:bg-success [&::-moz-progress-bar]:bg-success",
      },
      {
        stage: "Withdrew",
        value: withdrew,
        progressClass: "[&::-webkit-progress-value]:bg-warning [&::-moz-progress-bar]:bg-warning",
      },
    ].filter((s) => s.value > 0);
  }, [profiles, transactions, kycVerified, approvedSubmissions]);

  const { topEarners, earningsMap } = useMemo(() => {
    const map = new Map<string, number>();
    transactions.forEach((t) => {
      if ((t.type === "earning" || t.type === "commission") && t.status === "approved") {
        map.set(t.userId, (map.get(t.userId) ?? 0) + t.amountUSD);
      }
    });
    const list = profiles
      .filter((profile) => profile.role === "user")
      .sort((a, b) => (map.get(b.id) ?? 0) - (map.get(a.id) ?? 0))
      .slice(0, 5);
    return { topEarners: list, earningsMap: map };
  }, [profiles, transactions]);

  const fmt = (val: number) =>
    currency === "USD" ? `$${val.toFixed(2)}` : `৳${convertCurrency(val, "USD", "BDT").toFixed(0)}`;

  const handleExport = (type: string) => {
    const normalized = type.toLowerCase();
    let rows: CsvRow[];

    if (normalized.includes("finance")) {
      rows = [
        { metric: "totalDepositsUSD", value: totalDepositsUSD },
        { metric: "totalWithdrawalsUSD", value: totalWithdrawalsUSD },
        { metric: "taskPayoutsUSD", value: taskPayoutsUSD },
        { metric: "netRevenueUSD", value: netRevenue },
        ...revenueData.map((row) => ({ section: "monthlyRevenue", ...row })),
      ];
    } else if (normalized.includes("leaderboard") || normalized.includes("agent")) {
      rows = agentPerformance.map((row, index) => ({
        rank: index + 1,
        ...row,
      }));
    } else {
      rows = [
        { metric: "totalUsers", value: totalUsers },
        { metric: "totalAgents", value: totalAgents },
        { metric: "totalTasks", value: tasks.length },
        { metric: "approvedSubmissions", value: approvedSubmissions },
        { metric: "completionRatePercent", value: completionRate },
        { metric: "kycVerified", value: kycVerified },
        { metric: "averageRewardUSD", value: avgReward },
        { metric: "totalDepositsUSD", value: totalDepositsUSD },
        { metric: "totalWithdrawalsUSD", value: totalWithdrawalsUSD },
        { metric: "taskPayoutsUSD", value: taskPayoutsUSD },
        { metric: "netRevenueUSD", value: netRevenue },
        ...dailyData.map((row) => ({ section: "daily", ...row })),
        ...taskTypeData.map((row) => ({ section: "taskType", ...row })),
        ...conversionFunnelData.map((row) => ({ section: "conversionFunnel", ...row })),
      ];
    }

    downloadCsv(datedCsvName(`admin_${normalized.replace(/[^a-z0-9]+/g, "_")}_report`), rows);
    void logAdminExportRemote("admin_reports", rows.length, {
      reportType: type,
      dateRange,
    });
    toast.success(`${type} report exported as CSV`);
  };

  if (remoteDataEnabled && isDataLoading && profiles.length === 0 && transactions.length === 0 && !overviewStats) {
    return (
      <PageContainer variant="dashboard">
        <PageHeader
          variant="hero"
          icon={BarChart2}
          eyebrow="Admin"
          title="Platform Analytics & Reports"
          description="Comprehensive performance insights and metrics"
        />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <Card className="gap-3 p-4">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      {/* Header */}
      <PageHeader
        variant="hero"
        icon={BarChart2}
        eyebrow="Admin"
        title="Platform Analytics & Reports"
        description="Comprehensive performance insights and metrics"
        action={
          <Select value={dateRange} onValueChange={setDateRange}>
            <SelectTrigger
              aria-label="Date range"
              className="w-full border-primary-foreground/25 bg-primary-foreground/15 text-sm text-primary-foreground hover:bg-primary-foreground/25 focus-visible:border-primary-foreground/50 focus-visible:ring-primary-foreground/40 dark:bg-primary-foreground/15 dark:hover:bg-primary-foreground/25 sm:w-40 [&_svg:not([class*='text-'])]:text-primary-foreground/90"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">Last 7 Days</SelectItem>
              <SelectItem value="30d">Last 30 Days</SelectItem>
              <SelectItem value="90d">Last 90 Days</SelectItem>
              <SelectItem value="ytd">Year to Date</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          icon={DollarSign}
          label="Gross Revenue"
          value={fmt(totalDepositsUSD)}
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
        <StatCard
          icon={Users}
          label="Total Members"
          value={(totalUsers + totalAgents).toString()}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={Briefcase}
          label="Task Completions"
          value={approvedSubmissions.toString()}
          iconColor="text-info"
          iconBgColor="bg-info/10"
        />
        <StatCard
          icon={Target}
          label="Completion Rate"
          value={`${completionRate}%`}
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
      </div>

      {/* Tab-based report sections */}
      <Tabs value={reportTab} onValueChange={setReportTab}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList variant="scrollable" className="min-w-0 flex-1 lg:grid lg:max-w-xl lg:grid-cols-5">
            <TabsTrigger value="overview" className="whitespace-nowrap">Overview</TabsTrigger>
            <TabsTrigger value="finance" className="whitespace-nowrap">Finance</TabsTrigger>
            <TabsTrigger value="tasks" className="whitespace-nowrap">Tasks</TabsTrigger>
            <TabsTrigger value="agents" className="whitespace-nowrap">Agents</TabsTrigger>
            <TabsTrigger value="retention" className="whitespace-nowrap">Retention</TabsTrigger>
          </TabsList>
          <Button variant="outline" className="w-full shrink-0 gap-2 sm:w-auto" onClick={() => handleExport("Full")}>
            <Download className="size-4" aria-hidden="true" />Export
          </Button>
        </div>

        {/* ── OVERVIEW TAB ── */}
        <TabsContent value="overview" className="mt-5 space-y-5">
          {/* Platform growth area chart */}
          <Card className="gap-0 p-4">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-medium">Platform Growth</h2>
              <Badge variant="outline" className="text-xs">Daily</Badge>
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={dailyData}>
                <defs>
                  <linearGradient id="rp-users" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="rp-revenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--success)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--success)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="rp-submissions" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--warning)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--warning)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis width={40} stroke="var(--muted-foreground)" fontSize={11} tickFormatter={formatCompactAxis} />
                <Tooltip content={<ChartTooltip />} />
                <Legend />
                <Area key="rp-a-users" type="monotone" dataKey="users" name="New Users" stroke="var(--primary)" strokeWidth={2} fill="url(#rp-users)" />
                <Area key="rp-a-revenue" type="monotone" dataKey="revenue" name="Revenue ($)" stroke="var(--success)" strokeWidth={2} fill="url(#rp-revenue)" />
                <Area key="rp-a-submissions" type="monotone" dataKey="submissions" name="Submissions" stroke="var(--warning)" strokeWidth={2} fill="url(#rp-submissions)" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          {/* Conversion Funnel */}
          <Card className="gap-0 p-4">
            <h2 className="mb-4 text-base font-medium">User Conversion Funnel</h2>
            {conversionFunnelData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No data available yet.</p>
            ) : (
              <div className="space-y-3">
                {conversionFunnelData.map((stage, i) => {
                  const pct = Math.round((stage.value / conversionFunnelData[0].value) * 100);
                  return (
                    <div key={`funnel-${i}`} className="space-y-1">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{stage.stage}</span>
                        <div className="flex items-center gap-3">
                          <span className="font-medium tabular-nums">{stage.value.toLocaleString()}</span>
                          <Badge variant="outline" className="w-14 justify-center text-xs tabular-nums">{pct}%</Badge>
                        </div>
                      </div>
                      <progress
                        value={pct}
                        max={100}
                        aria-label={`${stage.stage}: ${pct}%`}
                        className={`block h-6 w-full appearance-none overflow-hidden rounded-lg bg-muted [&::-webkit-progress-bar]:rounded-lg [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-lg [&::-webkit-progress-value]:transition-all [&::-webkit-progress-value]:duration-700 [&::-moz-progress-bar]:rounded-lg ${stage.progressClass}`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </TabsContent>

        {/* ── FINANCE TAB ── */}
        <TabsContent value="finance" className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Total Deposits", val: totalDepositsUSD, icon: ArrowDownRight, color: "text-success-text", bg: "bg-success/10" },
              { label: "Total Withdrawals", val: totalWithdrawalsUSD, icon: ArrowUpRight, color: "text-warning-text", bg: "bg-warning/10" },
              { label: "Task Payouts", val: taskPayoutsUSD, icon: TrendingUp, color: "text-primary", bg: "bg-primary/10" },
              { label: "Net Revenue", val: Math.max(0, netRevenue), icon: Activity, color: "text-success-text", bg: "bg-success/10" },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <Card key={`fin-stat-${i}`} className="gap-0 p-4">
                  <div className={`flex size-10 items-center justify-center rounded-xl ${item.bg}`}>
                    <Icon className={`size-5 ${item.color}`} />
                  </div>
                  <p className="mt-3 font-semibold tabular-nums">{fmt(item.val)}</p>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                </Card>
              );
            })}
          </div>

          {/* Monthly revenue bar chart */}
          <Card className="gap-0 p-4">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-medium">Monthly Financial Flow</h2>
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={() => handleExport("Finance")}>
                <Download className="size-3.5" aria-hidden="true" />CSV
              </Button>
            </div>
            {revenueData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No data available yet.</p>
            ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={revenueData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="month" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis width={40} stroke="var(--muted-foreground)" fontSize={11} tickFormatter={formatCompactCurrencyAxis} />
                <Tooltip content={<ChartTooltip prefix="$" />} />
                <Legend />
                <Bar key="rp-bar-withdrawals" dataKey="withdrawals" name="Withdrawals" fill="var(--warning)" radius={[4, 4, 0, 0]} />
                <Bar key="rp-bar-payouts" dataKey="taskPayouts" name="Task Payouts" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                <Bar key="rp-bar-net" dataKey="netRevenue" name="Net Revenue" fill="var(--chart-4)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            )}
          </Card>

          {/* Finance summary table */}
          <Card className="gap-0 overflow-hidden">
            <div className="border-b p-4">
              <h2 className="text-base font-medium">Monthly Summary</h2>
            </div>
            {revenueData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No data available yet.</p>
            ) : (
            <>
              {/* Mobile cards */}
              <div className="divide-y md:hidden">
                {revenueData.map((row, i) => (
                  <div key={`fin-card-${i}`} className="space-y-2 p-4">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">{row.month}</p>
                      <span className="text-sm font-semibold tabular-nums">
                        Net: ${row.netRevenue.toLocaleString()}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="text-muted-foreground">Withdrawals</p>
                        <p className="font-semibold text-warning-text">${row.withdrawals.toLocaleString()}</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="text-muted-foreground">Task Payouts</p>
                        <p className="font-semibold text-primary">${row.taskPayouts.toLocaleString()}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {/* Desktop & tablet table */}
              <div
                tabIndex={0}
                role="region"
                aria-label="Monthly financial summary table"
                className="hidden overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 md:block"
              >
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      {["Month", "Withdrawals", "Task Payouts", "Net Revenue"].map((h) => (
                        <th key={h} className="p-3 text-left font-medium text-muted-foreground">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {revenueData.map((row, i) => (
                      <tr key={`fin-row-${i}`} className="border-t transition-colors hover:bg-muted/30">
                        <td className="p-3 font-medium">{row.month}</td>
                        <td className="p-3 tabular-nums text-warning-text">${row.withdrawals.toLocaleString()}</td>
                        <td className="p-3 tabular-nums text-primary">${row.taskPayouts.toLocaleString()}</td>
                        <td className="p-3 font-semibold tabular-nums">${row.netRevenue.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
            )}
          </Card>
        </TabsContent>

        {/* ── TASKS TAB ── */}
        <TabsContent value="tasks" className="mt-5 space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Task type distribution */}
            <Card className="gap-0 p-4">
              <h2 className="mb-4 text-base font-medium">Tasks by Type</h2>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={taskTypeData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis dataKey="name" type="category" width={90} stroke="var(--muted-foreground)" fontSize={11} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar key="rp-bar-count" dataKey="count" name="Tasks" radius={[0, 4, 4, 0]}>
                    {taskTypeData.map((entry, index) => (
                      <Cell key={`cell-type-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>

            {/* Revenue per task type */}
            <Card className="gap-0 p-4">
              <h2 className="mb-4 text-base font-medium">Revenue by Task Type</h2>
              <ResponsiveContainer width="100%" height={220}>
                <RechartsPieChart>
                  <Pie
                    data={taskTypeData}
                    cx="50%"
                    cy="50%"
                    outerRadius={72}
                    dataKey="revenue"
                    nameKey="name"
                    label={isMobile ? false : ({ name, value }) => `${name}: $${value}`}
                    labelLine={false}
                  >
                    {taskTypeData.map((entry, index) => (
                      <Cell key={`cell-rev-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip prefix="$" />} />
                </RechartsPieChart>
              </ResponsiveContainer>
              <div className="mt-3 space-y-1.5 sm:grid sm:grid-cols-2 sm:gap-2 sm:space-y-0">
                {(() => {
                  const totalTaskRev = taskTypeData.reduce((sum, entry) => sum + entry.revenue, 0);
                  return taskTypeData.map((item, i) => {
                    const share = totalTaskRev > 0 ? Math.round((item.revenue / totalTaskRev) * 100) : 0;
                    return (
                      <div key={`tt-lg-${i}`} className="flex items-center gap-2 rounded-md bg-muted/40 px-2.5 py-1.5 text-xs">
                        <div className={`size-2.5 shrink-0 rounded-full ${item.bgClass}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">{item.name}</span>
                        <span className="shrink-0 font-medium tabular-nums">${item.revenue}</span>
                        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">({share}%)</span>
                      </div>
                    );
                  });
                })()}
              </div>
            </Card>
          </div>

          {/* Task metrics */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { label: "Total Tasks", value: tasks.length.toString(), sub: "All time", icon: Briefcase, color: "text-primary", bg: "bg-primary/10" },
              { label: "Avg Reward", value: `$${avgReward.toFixed(2)}`, sub: "Per task", icon: DollarSign, color: "text-success-text", bg: "bg-success/10" },
              { label: "Completion Rate", value: `${completionRate}%`, sub: "Approved submissions", icon: Activity, color: "text-success-text", bg: "bg-success/10" },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <Card key={`task-metric-${i}`} className="gap-0 p-4">
                  <div className={`flex size-10 items-center justify-center rounded-xl ${item.bg}`}>
                    <Icon className={`size-5 ${item.color}`} />
                  </div>
                  <p className="mt-3 font-semibold tabular-nums">{item.value}</p>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.sub}</p>
                </Card>
              );
            })}
          </div>

          {/* Task list performance */}
          <Card className="gap-0 overflow-hidden">
            <div className="border-b p-4">
              <h2 className="text-base font-medium">Top Performing Tasks</h2>
            </div>
            <div className="divide-y">
              {tasks.slice(0, 6).map((task, i) => {
                const fillPct = task.totalSlots > 0 ? Math.round(((task.totalSlots - task.slotsAvailable) / task.totalSlots) * 100) : 0;
                return (
                  <div key={`task-perf-${i}`} className="flex items-start gap-4 p-4 transition-colors hover:bg-muted/30 sm:items-center">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                      <span className="text-sm font-semibold tabular-nums text-primary">#{i + 1}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{task.title}</p>
                      <div className="mt-1.5 flex items-center gap-3">
                        <progress
                          value={fillPct}
                          max={100}
                          aria-label={`${task.title}: ${fillPct}% filled`}
                          className="h-1.5 flex-1 appearance-none overflow-hidden rounded-full bg-muted [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary"
                        />
                        <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">{fillPct}% filled</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold tabular-nums">${task.rewardUSD.toFixed(2)}</p>
                      <p className="text-xs tabular-nums text-muted-foreground">{task.totalSlots - task.slotsAvailable} completed</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </TabsContent>

        {/* ── AGENTS TAB ── */}
        <TabsContent value="agents" className="mt-5 space-y-5">
          {/* Agent performance bar chart */}
          <Card className="gap-0 p-4">
            <h2 className="mb-4 text-base font-medium">Agent Performance Comparison</h2>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={agentPerformance} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis width={40} stroke="var(--muted-foreground)" fontSize={11} tickFormatter={formatCompactAxis} />
                <Tooltip content={<ChartTooltip />} />
                <Legend />
                <Bar key="rp-agent-tasks" dataKey="tasksCreated" name="Tasks Created" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                <Bar key="rp-agent-completions" dataKey="completions" name="Completions" fill="var(--success)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          {/* Agent leaderboard cards */}
          <div className="space-y-3">
            {agentPerformance.map((agent, i) => {
              const roi = agent.budget > 0 ? Math.round((agent.earned / agent.budget) * 100) : 0;
              return (
                <Card key={`agent-lb-${i}`} className="gap-0 p-4">
                  <div className="flex items-start gap-4 sm:items-center">
                    <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${i === 0 ? "bg-warning text-warning-foreground" : i === 1 ? "bg-muted text-foreground" : "bg-warning/15 text-warning-text"}`}>
                      #{i + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{agent.name}</p>
                        {i === 0 && <Badge className="border-0 bg-warning text-xs text-warning-foreground">Top Agent</Badge>}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                          { label: "Tasks", val: agent.tasksCreated },
                          { label: "Completions", val: agent.completions },
                          { label: "Budget", val: `$${agent.budget.toLocaleString()}` },
                          { label: "ROI", val: `${roi}%` },
                        ].map((m, j) => (
                          <div key={`agent-m-${j}`} className="rounded-lg bg-muted/50 py-1.5 text-center">
                            <p className="text-sm font-semibold tabular-nums">{m.val}</p>
                            <p className="text-xs text-muted-foreground">{m.label}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Agent budget vs spent line */}
          <Card className="gap-0 p-4">
            <h2 className="mb-4 text-base font-medium">Budget Utilization vs Earned</h2>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={agentPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={11} />
                <YAxis width={40} stroke="var(--muted-foreground)" fontSize={11} tickFormatter={formatCompactCurrencyAxis} />
                <Tooltip content={<ChartTooltip prefix="$" />} />
                <Legend />
                <Bar key="rp-budget" dataKey="budget" name="Total Budget" fill="var(--muted-foreground)" radius={[4, 4, 0, 0]} opacity={0.4} />
                <Bar key="rp-earned" dataKey="earned" name="Earned" fill="var(--chart-4)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </TabsContent>

        {/* ── RETENTION TAB ── */}
        <TabsContent value="retention" className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { label: "Active Users", value: profiles.filter((p) => p.role === "user" && p.status === "active").length.toString(), icon: Activity, color: "text-primary", bg: "bg-primary/10" },
              { label: "KYC Verified", value: kycVerified.toString(), icon: Globe, color: "text-success-text", bg: "bg-success/10" },
              { label: "Suspended Users", value: profiles.filter((p) => p.role === "user" && p.status === "suspended").length.toString(), icon: TrendingDown, color: "text-destructive-text", bg: "bg-destructive/10" },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <Card key={`ret-stat-${i}`} className="gap-0 p-4">
                  <div className={`flex size-10 items-center justify-center rounded-xl ${item.bg}`}>
                    <Icon className={`size-5 ${item.color}`} />
                  </div>
                  <p className="mt-3 font-semibold tabular-nums">{item.value}</p>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                </Card>
              );
            })}
          </div>

          {/* Daily activity trend */}
          <Card className="gap-0 p-4">
            <h2 className="mb-4 text-base font-medium">Daily Activity Trend</h2>
            {dailyData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No activity data available yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} />
                  <YAxis width={40} stroke="var(--muted-foreground)" fontSize={11} tickFormatter={formatCompactAxis} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend />
                  <Line key="rp-new-users" type="monotone" dataKey="users" name="New Users" stroke="var(--primary)" strokeWidth={2.5} dot={{ fill: "var(--primary)", r: 4 }} />
                  <Line key="rp-submissions" type="monotone" dataKey="submissions" name="Submissions" stroke="var(--success)" strokeWidth={2} dot={{ fill: "var(--success)", r: 3 }} strokeDasharray="5 5" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </Card>

          {/* Top earners leaderboard */}
          <Card className="gap-0 overflow-hidden">
            <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-base font-medium">Top Earners (All Time)</h2>
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={() => handleExport("Leaderboard")}>
                <Download className="size-3.5" aria-hidden="true" />Export
              </Button>
            </div>
            {topEarners.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No earners yet"
                description="Top user earnings will appear here once approved task payouts or commissions are recorded."
              />
            ) : (
              <div className="divide-y">
                {topEarners.map((u, i) => {
                  const earned = earningsMap.get(u.id) ?? 0;
                  return (
                    <div key={`earner-${u.id}`} className="flex items-center gap-3 p-4 transition-colors hover:bg-muted/30">
                      <div className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${i === 0 ? "bg-warning/15 text-warning-text" : i === 1 ? "bg-muted text-foreground" : "bg-warning/10 text-warning-text"}`}>
                        {i + 1}
                      </div>
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                        {u.name.charAt(0)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{u.name}</p>
                        <p className="text-xs text-muted-foreground">Level {u.level ?? 1}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-semibold tabular-nums text-success-text">{fmt(earned)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* Export footer */}
      <Card className="gap-0 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-medium">Export Reports</p>
            <p className="text-sm text-muted-foreground">Download raw data for external analysis</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {["Users Report", "Finance Report", "Tasks Report", "Agent Report"].map((r) => (
              <Button key={r} variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => handleExport(r)}>
                <Download className="size-3.5" aria-hidden="true" />{r}
              </Button>
            ))}
            <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => handleExport("Full Platform")}>
              <Download className="size-3.5" aria-hidden="true" />Full Export
            </Button>
          </div>
        </div>
      </Card>
    </PageContainer>
  );
}
