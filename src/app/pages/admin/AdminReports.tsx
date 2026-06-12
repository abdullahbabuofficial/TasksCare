import { useState, useMemo, useEffect } from "react";
import {
  TrendingUp, TrendingDown, DollarSign, Users, Briefcase, Download,
  RefreshCw, BarChart2, Activity, ArrowUpRight,
  ArrowDownRight, Target, Globe,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { StatCard } from "../../components/StatCard";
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
  "hsl(var(--primary))",
  "hsl(var(--secondary))",
  "hsl(var(--success))",
  "hsl(var(--warning))",
  "hsl(var(--info))",
];

const tooltipStyle = {
  contentStyle: {
    backgroundColor: "hsl(var(--card))",
    border: "1px solid hsl(var(--border))",
    borderRadius: "8px",
    fontSize: "12px",
  },
};

// ─── Component ────────────────────────────────────────────────────────────────

export function AdminReports() {
  const { currency, profiles, tasks, transactions, dailyStats, submissions } = useApp();
  const [dateRange, setDateRange] = useState("7d");
  const [reportTab, setReportTab] = useState("overview");
  const [overviewStats, setOverviewStats] = useState<AdminOverviewStats | null>(null);
  const [dailyVolume, setDailyVolume] = useState<DailyVolumeRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [overview, volume] = await Promise.all([
        fetchAdminOverviewStatsRemote(),
        fetchAdminDailyVolumeRemote(3650),
      ]);
      if (cancelled) return;
      if (overview) setOverviewStats(overview);
      if (volume) setDailyVolume(volume);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Live stats from real context data
  const totalUsers = overviewStats?.totalUsers ?? profiles.filter((profile) => profile.role === "user").length;
  const totalAgents = overviewStats?.totalAgents ?? profiles.filter((profile) => profile.role === "agent").length;
  const totalDepositsUSD = dailyVolume.length > 0
    ? dailyVolume.reduce((s, row) => s + row.depositVolumeUsd, 0)
    : transactions
      .filter((t) => t.type === "deposit" && t.status === "approved")
      .reduce((s, t) => s + t.amountUSD, 0);
  const totalWithdrawalsUSD = dailyVolume.length > 0
    ? dailyVolume.reduce((s, row) => s + row.withdrawalVolumeUsd, 0)
    : transactions
      .filter((t) => t.type === "withdrawal" && t.status !== "rejected")
      .reduce((s, t) => s + t.amountUSD, 0);
  const taskPayoutsUSD = dailyVolume.length > 0
    ? dailyVolume.reduce((s, row) => s + row.earningVolumeUsd, 0)
    : transactions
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
    const byType: Record<string, { name: string; count: number; revenue: number; color: string }> = {};
    const colorList = CHART_COLORS;
    let colorIdx = 0;
    tasks.forEach((t) => {
      const label = t.type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
      if (!byType[t.type]) {
        byType[t.type] = { name: label, count: 0, revenue: 0, color: colorList[colorIdx++ % colorList.length] };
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
      { stage: "Registered", value: registered, fill: "hsl(var(--primary))" },
      { stage: "KYC Verified", value: kycOk, fill: "hsl(var(--secondary))" },
      { stage: "Task Completed", value: didTask, fill: "hsl(var(--success))" },
      { stage: "Withdrew", value: withdrew, fill: "hsl(var(--warning))" },
    ].filter((s) => s.value > 0);
  }, [profiles, transactions, kycVerified, approvedSubmissions]);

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

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary via-primary-dark to-secondary p-5 text-white">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <BarChart2 className="size-6" />
              </div>
              <div>
                <h2 className="font-semibold">Platform Analytics & Reports</h2>
                <p className="text-sm opacity-90">Comprehensive performance insights and metrics</p>
              </div>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Select value={dateRange} onValueChange={setDateRange}>
                <SelectTrigger className="w-full border-white/20 bg-white/10 text-xs text-white sm:w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7d">Last 7 Days</SelectItem>
                  <SelectItem value="30d">Last 30 Days</SelectItem>
                  <SelectItem value="90d">Last 90 Days</SelectItem>
                  <SelectItem value="ytd">Year to Date</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Quick summary strip */}
          <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-white/15 p-4 backdrop-blur-sm xl:grid-cols-4">
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-xl font-semibold">{fmt(totalDepositsUSD)}</p>
              <p className="text-xs opacity-80">Total Deposits</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-xl font-semibold">{fmt(netRevenue > 0 ? netRevenue : 0)}</p>
              <p className="text-xs opacity-80">Net Revenue</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-xl font-semibold">{totalUsers + totalAgents}</p>
              <p className="text-xs opacity-80">Total Members</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
                <p className="text-xl font-semibold">{tasks.length}</p>
              <p className="text-xs opacity-80">Active Tasks</p>
            </div>
          </div>
        </div>
      </Card>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={DollarSign}
          label="Gross Revenue"
          value={fmt(totalDepositsUSD)}
          iconColor="text-success"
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
          iconColor="text-secondary"
          iconBgColor="bg-secondary/10"
        />
      </div>

      {/* Tab-based report sections */}
      <Tabs value={reportTab} onValueChange={setReportTab}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/50 p-1 lg:grid lg:grid-cols-5">
            <TabsTrigger value="overview" className="whitespace-nowrap">Overview</TabsTrigger>
            <TabsTrigger value="finance" className="whitespace-nowrap">Finance</TabsTrigger>
            <TabsTrigger value="tasks" className="whitespace-nowrap">Tasks</TabsTrigger>
            <TabsTrigger value="agents" className="whitespace-nowrap">Agents</TabsTrigger>
            <TabsTrigger value="retention" className="whitespace-nowrap">Retention</TabsTrigger>
          </TabsList>
          <Button variant="outline" size="sm" className="w-full gap-2 sm:w-auto" onClick={() => handleExport("Full")}>
            <Download className="size-4" />Export
          </Button>
        </div>

        {/* ── OVERVIEW TAB ── */}
        <TabsContent value="overview" className="mt-5 space-y-5">
          {/* Platform growth area chart */}
          <Card className="p-4">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-medium">Platform Growth</h3>
              <Badge variant="outline" className="text-xs">Daily</Badge>
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={dailyData}>
                <defs>
                  <linearGradient id="rp-users" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="rp-revenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--success))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--success))" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="rp-submissions" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--warning))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--warning))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip {...tooltipStyle} />
                <Legend />
                <Area key="rp-a-users" type="monotone" dataKey="users" name="New Users" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#rp-users)" />
                <Area key="rp-a-revenue" type="monotone" dataKey="revenue" name="Revenue ($)" stroke="hsl(var(--success))" strokeWidth={2} fill="url(#rp-revenue)" />
                <Area key="rp-a-submissions" type="monotone" dataKey="submissions" name="Submissions" stroke="hsl(var(--warning))" strokeWidth={2} fill="url(#rp-submissions)" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          {/* Conversion Funnel */}
          <Card className="p-4">
            <h3 className="mb-4 font-medium">User Conversion Funnel</h3>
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
                          <span className="font-medium">{stage.value.toLocaleString()}</span>
                          <Badge variant="outline" className="text-xs w-14 justify-center">{pct}%</Badge>
                        </div>
                      </div>
                      <div className="relative h-6 overflow-hidden rounded-lg bg-muted">
                        <div
                          className="h-full rounded-lg transition-all duration-700"
                          style={{ width: `${pct}%`, backgroundColor: stage.fill }}
                        />
                      </div>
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
              { label: "Total Deposits", val: totalDepositsUSD, icon: ArrowDownRight, color: "text-success", bg: "bg-success/10" },
              { label: "Total Withdrawals", val: totalWithdrawalsUSD, icon: ArrowUpRight, color: "text-warning", bg: "bg-warning/10" },
              { label: "Task Payouts", val: taskPayoutsUSD, icon: TrendingUp, color: "text-primary", bg: "bg-primary/10" },
              { label: "Net Revenue", val: Math.max(0, netRevenue), icon: Activity, color: "text-secondary", bg: "bg-secondary/10" },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <Card key={`fin-stat-${i}`} className="p-4">
                  <div className={`flex size-10 items-center justify-center rounded-xl ${item.bg}`}>
                    <Icon className={`size-5 ${item.color}`} />
                  </div>
                  <p className="mt-3 font-semibold">{fmt(item.val)}</p>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                </Card>
              );
            })}
          </div>

          {/* Monthly revenue bar chart */}
          <Card className="p-4">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-medium">Monthly Financial Flow</h3>
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={() => handleExport("Finance")}>
                <Download className="size-3.5" />CSV
              </Button>
            </div>
            {revenueData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No data available yet.</p>
            ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={revenueData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip {...tooltipStyle} formatter={(v) => `$${v}`} />
                <Legend />
                <Bar key="rp-bar-withdrawals" dataKey="withdrawals" name="Withdrawals" fill="hsl(var(--warning))" radius={[4, 4, 0, 0]} />
                <Bar key="rp-bar-payouts" dataKey="taskPayouts" name="Task Payouts" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                <Bar key="rp-bar-net" dataKey="netRevenue" name="Net Revenue" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            )}
          </Card>

          {/* Finance summary table */}
          <Card className="overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="font-medium">Monthly Summary</h3>
            </div>
            {revenueData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No data available yet.</p>
            ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    {["Month", "Withdrawals", "Task Payouts", "Net Revenue"].map((h) => (
                      <th key={h} className="p-3 text-left font-medium text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {revenueData.map((row, i) => (
                    <tr key={`fin-row-${i}`} className="border-t hover:bg-muted/30 transition-colors">
                      <td className="p-3 font-medium">{row.month}</td>
                      <td className="p-3 text-warning">${row.withdrawals.toLocaleString()}</td>
                      <td className="p-3 text-primary">${row.taskPayouts.toLocaleString()}</td>
                      <td className="p-3 font-semibold">${row.netRevenue.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            )}
          </Card>
        </TabsContent>

        {/* ── TASKS TAB ── */}
        <TabsContent value="tasks" className="mt-5 space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Task type distribution */}
            <Card className="p-4">
              <h3 className="mb-4 font-medium">Tasks by Type</h3>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={taskTypeData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis dataKey="name" type="category" width={90} stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <Tooltip {...tooltipStyle} />
                  <Bar key="rp-bar-count" dataKey="count" name="Tasks" radius={[0, 4, 4, 0]}>
                    {taskTypeData.map((entry, index) => (
                      <Cell key={`cell-type-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>

            {/* Revenue per task type */}
            <Card className="p-4">
              <h3 className="mb-4 font-medium">Revenue by Task Type</h3>
              <ResponsiveContainer width="100%" height={180}>
                <RechartsPieChart>
                  <Pie
                    data={taskTypeData}
                    cx="50%"
                    cy="50%"
                    outerRadius={72}
                    dataKey="revenue"
                    nameKey="name"
                    label={({ name, value }) => `${name}: $${value}`}
                    labelLine={false}
                  >
                    {taskTypeData.map((entry, index) => (
                      <Cell key={`cell-rev-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip {...tooltipStyle} formatter={(v) => `$${v}`} />
                </RechartsPieChart>
              </ResponsiveContainer>
              <div className="mt-2 grid gap-1 sm:grid-cols-2">
                {taskTypeData.map((item, i) => (
                  <div key={`tt-lg-${i}`} className="flex items-center gap-1.5 text-xs">
                    <div className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-muted-foreground truncate">{item.name}</span>
                    <span className="ml-auto font-medium">${item.revenue}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Task metrics */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { label: "Total Tasks", value: tasks.length.toString(), sub: "All time", icon: Briefcase, color: "text-primary", bg: "bg-primary/10" },
              { label: "Avg Reward", value: `$${avgReward.toFixed(2)}`, sub: "Per task", icon: DollarSign, color: "text-success", bg: "bg-success/10" },
              { label: "Completion Rate", value: `${completionRate}%`, sub: "Approved submissions", icon: Activity, color: "text-secondary", bg: "bg-secondary/10" },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <Card key={`task-metric-${i}`} className="p-4">
                  <div className={`flex size-10 items-center justify-center rounded-xl ${item.bg}`}>
                    <Icon className={`size-5 ${item.color}`} />
                  </div>
                  <p className="mt-3 font-semibold">{item.value}</p>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.sub}</p>
                </Card>
              );
            })}
          </div>

          {/* Task list performance */}
          <Card className="overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="font-medium">Top Performing Tasks</h3>
            </div>
            <div className="divide-y">
              {tasks.slice(0, 6).map((task, i) => {
                const fillPct = Math.round(((task.totalSlots - task.slotsAvailable) / task.totalSlots) * 100);
                return (
                  <div key={`task-perf-${i}`} className="flex items-start gap-4 p-4 transition-colors hover:bg-muted/30 sm:items-center">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                      <span className="text-sm font-semibold text-primary">#{i + 1}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{task.title}</p>
                      <div className="mt-1.5 flex items-center gap-3">
                        <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${fillPct}%` }} />
                        </div>
                        <span className="text-xs text-muted-foreground whitespace-nowrap">{fillPct}% filled</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-semibold">${task.rewardUSD.toFixed(2)}</p>
                      <p className="text-xs text-muted-foreground">{task.totalSlots - task.slotsAvailable} completed</p>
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
          <Card className="p-4">
            <h3 className="mb-4 font-medium">Agent Performance Comparison</h3>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={agentPerformance} barGap={6}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip {...tooltipStyle} />
                <Legend />
                <Bar key="rp-agent-tasks" dataKey="tasksCreated" name="Tasks Created" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                <Bar key="rp-agent-completions" dataKey="completions" name="Completions" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          {/* Agent leaderboard cards */}
          <div className="space-y-3">
            {agentPerformance.map((agent, i) => {
              const roi = agent.budget > 0 ? Math.round((agent.earned / agent.budget) * 100) : 0;
              return (
                <Card key={`agent-lb-${i}`} className="p-4">
                  <div className="flex items-start gap-4 sm:items-center">
                    <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-white font-semibold text-sm ${i === 0 ? "bg-yellow-500" : i === 1 ? "bg-gray-400" : "bg-amber-700"}`}>
                      #{i + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{agent.name}</p>
                        {i === 0 && <Badge className="bg-yellow-500 text-white border-0 text-xs">Top Agent</Badge>}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {[
                          { label: "Tasks", val: agent.tasksCreated },
                          { label: "Completions", val: agent.completions },
                          { label: "Budget", val: `$${agent.budget.toLocaleString()}` },
                          { label: "ROI", val: `${roi}%` },
                        ].map((m, j) => (
                          <div key={`agent-m-${j}`} className="text-center rounded-lg bg-muted/50 py-1.5">
                            <p className="text-sm font-semibold">{m.val}</p>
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
          <Card className="p-4">
            <h3 className="mb-4 font-medium">Budget Utilization vs Earned</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={agentPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip {...tooltipStyle} formatter={(v) => `$${v}`} />
                <Legend />
                <Bar key="rp-budget" dataKey="budget" name="Total Budget" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} opacity={0.4} />
                <Bar key="rp-earned" dataKey="earned" name="Earned" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </TabsContent>

        {/* ── RETENTION TAB ── */}
        <TabsContent value="retention" className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { label: "Active Users", value: profiles.filter((p) => p.role === "user" && p.status === "active").length.toString(), icon: Activity, color: "text-primary", bg: "bg-primary/10" },
              { label: "KYC Verified", value: kycVerified.toString(), icon: Globe, color: "text-success", bg: "bg-success/10" },
              { label: "Suspended Users", value: profiles.filter((p) => p.role === "user" && p.status === "suspended").length.toString(), icon: TrendingDown, color: "text-destructive", bg: "bg-destructive/10" },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <Card key={`ret-stat-${i}`} className="p-4">
                  <div className={`flex size-10 items-center justify-center rounded-xl ${item.bg}`}>
                    <Icon className={`size-5 ${item.color}`} />
                  </div>
                  <p className="mt-3 font-semibold">{item.value}</p>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                </Card>
              );
            })}
          </div>

          {/* Daily activity trend */}
          <Card className="p-4">
            <h3 className="mb-4 font-medium">Daily Activity Trend</h3>
            {dailyData.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No activity data available yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip {...tooltipStyle} />
                  <Legend />
                  <Line key="rp-new-users" type="monotone" dataKey="users" name="New Users" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ fill: "hsl(var(--primary))", r: 4 }} />
                  <Line key="rp-submissions" type="monotone" dataKey="submissions" name="Submissions" stroke="hsl(var(--success))" strokeWidth={2} dot={{ fill: "hsl(var(--success))", r: 3 }} strokeDasharray="5 5" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </Card>

          {/* Top earners leaderboard */}
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="font-medium">Top Earners (All Time)</h3>
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={() => handleExport("Leaderboard")}>
                <Download className="size-3.5" />Export
              </Button>
            </div>
            <div className="divide-y">
              {(() => {
                // Pre-compute earned amount per user for O(n) sort
                const earningsMap = new Map<string, number>();
                transactions.forEach((t) => {
                  if ((t.type === "earning" || t.type === "commission") && t.status === "approved") {
                    earningsMap.set(t.userId, (earningsMap.get(t.userId) ?? 0) + t.amountUSD);
                  }
                });
                return profiles
                  .filter((profile) => profile.role === "user")
                  .sort((a, b) => (earningsMap.get(b.id) ?? 0) - (earningsMap.get(a.id) ?? 0))
                  .slice(0, 5)
                  .map((u, i) => {
                    const earned = earningsMap.get(u.id) ?? 0;
                    return (
                      <div key={`earner-${i}`} className="flex items-center gap-3 p-4 hover:bg-muted/30 transition-colors">
                        <div className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${i === 0 ? "bg-yellow-100 text-yellow-700" : i === 1 ? "bg-gray-100 text-gray-600" : "bg-orange-50 text-orange-600"}`}>
                          {i + 1}
                        </div>
                        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-sm font-semibold">
                          {u.name.charAt(0)}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-medium">{u.name}</p>
                          <p className="text-xs text-muted-foreground">Level {u.level ?? 1}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-success">{fmt(earned)}</p>
                        </div>
                      </div>
                    );
                  });
              })()}
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Export footer */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-medium">Export Reports</p>
            <p className="text-sm text-muted-foreground">Download raw data for external analysis</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {["Users Report", "Finance Report", "Tasks Report", "Agent Report"].map((r) => (
              <Button key={r} variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => handleExport(r)}>
                <Download className="size-3.5" />{r}
              </Button>
            ))}
            <Button size="sm" className="gap-1.5 text-xs" onClick={() => handleExport("Full Platform")}>
              <RefreshCw className="size-3.5" />Full Export
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
