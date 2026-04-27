import { useState } from "react";
import {
  TrendingUp, TrendingDown, DollarSign, Users, Briefcase, Download,
  RefreshCw, BarChart2, Activity, ArrowUpRight,
  ArrowDownRight, Target, Award, Zap, Globe,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { StatCard } from "../../components/StatCard";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line, PieChart as RechartsPieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, RadarChart,
  PolarGrid, PolarAngleAxis, Radar,
} from "recharts";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";

// ─── Mock Analytics Data ──────────────────────────────────────────────────────

const revenueData = [
  { month: "Jan", deposits: 2800, withdrawals: 1200, taskPayouts: 800, netRevenue: 800 },
  { month: "Feb", deposits: 4200, withdrawals: 1800, taskPayouts: 1200, netRevenue: 1200 },
  { month: "Mar", deposits: 5600, withdrawals: 2400, taskPayouts: 1600, netRevenue: 1600 },
  { month: "Apr", deposits: 7800, withdrawals: 3200, taskPayouts: 2100, netRevenue: 2500 },
];

const dailyData = [
  { date: "Apr 20", users: 45, tasks: 12, revenue: 85, submissions: 28 },
  { date: "Apr 21", users: 52, tasks: 18, revenue: 120, submissions: 35 },
  { date: "Apr 22", users: 68, tasks: 24, revenue: 165, submissions: 42 },
  { date: "Apr 23", users: 71, tasks: 28, revenue: 185, submissions: 50 },
  { date: "Apr 24", users: 83, tasks: 35, revenue: 220, submissions: 61 },
  { date: "Apr 25", users: 94, tasks: 42, revenue: 275, submissions: 78 },
  { date: "Apr 26", users: 102, tasks: 48, revenue: 310, submissions: 89 },
];

const taskTypeData = [
  { name: "Social Follow", count: 5, revenue: 1.1, color: "hsl(var(--primary))" },
  { name: "App Install", count: 2, revenue: 5.5, color: "hsl(var(--secondary))" },
  { name: "Survey", count: 2, revenue: 4.0, color: "hsl(var(--success))" },
  { name: "Review", count: 2, revenue: 3.0, color: "hsl(var(--warning))" },
  { name: "Data Entry", count: 1, revenue: 3.5, color: "hsl(var(--info))" },
  { name: "CPA Offer", count: 1, revenue: 5.0, color: "hsl(var(--destructive))" },
  { name: "Screenshot", count: 2, revenue: 0.95, color: "hsl(var(--accent))" },
];

const agentPerformance = [
  { name: "Digital Task Hub", tasksCreated: 6, completions: 85, budget: 3200, earned: 2800 },
  { name: "Agent One BD", tasksCreated: 5, completions: 72, budget: 1250, earned: 980 },
  { name: "PromoWave BD", tasksCreated: 4, completions: 43, budget: 980, earned: 720 },
];

const retentionData = [
  { week: "W1", retained: 100, churned: 0 },
  { week: "W2", retained: 88, churned: 12 },
  { week: "W3", retained: 79, churned: 9 },
  { week: "W4", retained: 71, churned: 8 },
  { week: "W5", retained: 66, churned: 5 },
  { week: "W6", retained: 62, churned: 4 },
];

const conversionFunnelData = [
  { stage: "Registered", value: 3200, fill: "hsl(var(--primary))" },
  { stage: "KYC Verified", value: 2100, fill: "hsl(var(--secondary))" },
  { stage: "First Task", value: 1450, fill: "hsl(var(--success))" },
  { stage: "Withdrew", value: 680, fill: "hsl(var(--warning))" },
  { stage: "Retained 30d", value: 320, fill: "hsl(var(--info))" },
];

const paymentMethodData = [
  { name: "bKash", value: 42, color: "hsl(var(--primary))" },
  { name: "Nagad", value: 28, color: "hsl(var(--secondary))" },
  { name: "Bank Transfer", value: 22, color: "hsl(var(--success))" },
  { name: "Rocket", value: 8, color: "hsl(var(--warning))" },
];

const radarData = [
  { metric: "Task Completion", this: 82, last: 68 },
  { metric: "Deposit Rate", this: 74, last: 61 },
  { metric: "KYC Approval", this: 91, last: 85 },
  { metric: "Referral Active", this: 58, last: 45 },
  { metric: "Retention", this: 66, last: 52 },
  { metric: "Satisfaction", this: 79, last: 73 },
];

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
  const { currency, profiles, tasks, transactions } = useApp();
  const [dateRange, setDateRange] = useState("7d");
  const [reportTab, setReportTab] = useState("overview");

  // Live stats from mock data
  const totalUsers = profiles.filter((profile) => profile.role === "user").length;
  const totalAgents = profiles.filter((profile) => profile.role === "agent").length;
  const totalDepositsUSD = transactions
    .filter((t) => t.type === "deposit" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const totalWithdrawalsUSD = transactions
    .filter((t) => t.type === "withdrawal" && t.status !== "rejected")
    .reduce((s, t) => s + t.amountUSD, 0);
  const taskPayoutsUSD = transactions
    .filter((t) => t.type === "earning" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const netRevenue = totalDepositsUSD - totalWithdrawalsUSD - taskPayoutsUSD;

  const fmt = (val: number) =>
    currency === "USD" ? `$${val.toFixed(2)}` : `৳${convertCurrency(val, "USD", "BDT").toFixed(0)}`;

  const handleExport = (type: string) => toast.success(`${type} report exported as CSV`);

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
          trend={{ value: "18.3%", positive: true }}
          iconColor="text-success"
          iconBgColor="bg-success/10"
        />
        <StatCard
          icon={Users}
          label="New Users"
          value="102"
          trend={{ value: "12.5%", positive: true }}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={Briefcase}
          label="Task Completions"
          value="312"
          trend={{ value: "8.7%", positive: true }}
          iconColor="text-info"
          iconBgColor="bg-info/10"
        />
        <StatCard
          icon={Target}
          label="Avg Conversion"
          value="45.3%"
          trend={{ value: "3.2%", positive: true }}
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
                <Area key="rp-a-users" type="monotone" dataKey="users" name="Users" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#rp-users)" />
                <Area key="rp-a-revenue" type="monotone" dataKey="revenue" name="Revenue ($)" stroke="hsl(var(--success))" strokeWidth={2} fill="url(#rp-revenue)" />
                <Area key="rp-a-submissions" type="monotone" dataKey="submissions" name="Submissions" stroke="hsl(var(--warning))" strokeWidth={2} fill="url(#rp-submissions)" />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          {/* Radar chart + payment methods */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-4">
              <h3 className="mb-4 font-medium">Platform Health Score</h3>
              <ResponsiveContainer width="100%" height={260}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="hsl(var(--border))" />
                  <PolarAngleAxis dataKey="metric" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <Radar key="rp-radar-this" name="This Period" dataKey="this" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.25} strokeWidth={2} />
                  <Radar key="rp-radar-last" name="Last Period" dataKey="last" stroke="hsl(var(--muted-foreground))" fill="hsl(var(--muted-foreground))" fillOpacity={0.1} strokeWidth={1.5} strokeDasharray="4 4" />
                  <Legend />
                  <Tooltip {...tooltipStyle} />
                </RadarChart>
              </ResponsiveContainer>
            </Card>

            <Card className="p-4">
              <h3 className="mb-4 font-medium">Payment Methods</h3>
              <ResponsiveContainer width="100%" height={180}>
                <RechartsPieChart>
                  <Pie
                    data={paymentMethodData}
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {paymentMethodData.map((entry, index) => (
                      <Cell key={`pm-cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip {...tooltipStyle} formatter={(v) => `${v}%`} />
                </RechartsPieChart>
              </ResponsiveContainer>
              <div className="mt-2 space-y-2">
                {paymentMethodData.map((item, i) => (
                  <div key={`pm-legend-${i}`} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className="size-3 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="text-muted-foreground">{item.name}</span>
                    </div>
                    <span className="font-medium">{item.value}%</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Conversion Funnel */}
          <Card className="p-4">
            <h3 className="mb-4 font-medium">User Conversion Funnel</h3>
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
          </Card>
        </TabsContent>

        {/* ── FINANCE TAB ── */}
        <TabsContent value="finance" className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Total Deposits", val: totalDepositsUSD, icon: ArrowDownRight, color: "text-success", bg: "bg-success/10", trend: "+18%" },
              { label: "Total Withdrawals", val: totalWithdrawalsUSD, icon: ArrowUpRight, color: "text-warning", bg: "bg-warning/10", trend: "+12%" },
              { label: "Task Payouts", val: taskPayoutsUSD, icon: Zap, color: "text-primary", bg: "bg-primary/10", trend: "+22%" },
              { label: "Net Revenue", val: Math.max(0, netRevenue), icon: TrendingUp, color: "text-secondary", bg: "bg-secondary/10", trend: "+9%" },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <Card key={`fin-stat-${i}`} className="p-4">
                  <div className="flex items-center justify-between">
                    <div className={`flex size-10 items-center justify-center rounded-xl ${item.bg}`}>
                      <Icon className={`size-5 ${item.color}`} />
                    </div>
                    <Badge variant="outline" className="text-xs text-success border-success/30">{item.trend}</Badge>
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
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={revenueData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="month" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip {...tooltipStyle} formatter={(v) => `$${v}`} />
                <Legend />
                <Bar key="rp-bar-deposits" dataKey="deposits" name="Deposits" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} />
                <Bar key="rp-bar-withdrawals" dataKey="withdrawals" name="Withdrawals" fill="hsl(var(--warning))" radius={[4, 4, 0, 0]} />
                <Bar key="rp-bar-payouts" dataKey="taskPayouts" name="Task Payouts" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                <Bar key="rp-bar-net" dataKey="netRevenue" name="Net Revenue" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          {/* Finance summary table */}
          <Card className="overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="font-medium">Monthly Summary</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    {["Month", "Deposits", "Withdrawals", "Task Payouts", "Net Revenue", "Growth"].map((h) => (
                      <th key={h} className="p-3 text-left font-medium text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {revenueData.map((row, i) => (
                    <tr key={`fin-row-${i}`} className="border-t hover:bg-muted/30 transition-colors">
                      <td className="p-3 font-medium">{row.month}</td>
                      <td className="p-3 text-success">${row.deposits.toLocaleString()}</td>
                      <td className="p-3 text-warning">${row.withdrawals.toLocaleString()}</td>
                      <td className="p-3 text-primary">${row.taskPayouts.toLocaleString()}</td>
                      <td className="p-3 font-semibold">${row.netRevenue.toLocaleString()}</td>
                      <td className="p-3">
                        <Badge variant="outline" className="text-success border-success/30 text-xs">
                          {i === 0 ? "—" : `+${Math.round(((row.netRevenue - revenueData[i - 1].netRevenue) / revenueData[i - 1].netRevenue) * 100)}%`}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
              { label: "Avg Reward", value: "$1.29", sub: "Per task", icon: DollarSign, color: "text-success", bg: "bg-success/10" },
              { label: "Completion Rate", value: "76%", sub: "Approved submissions", icon: Activity, color: "text-secondary", bg: "bg-secondary/10" },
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
              const roi = Math.round(((agent.earned / agent.budget) * 100));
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
              { label: "30-Day Retention", value: "62%", trend: "+4%", icon: Activity, color: "text-primary", bg: "bg-primary/10", positive: true },
              { label: "Avg Sessions/Week", value: "4.2", trend: "+0.8", icon: Globe, color: "text-success", bg: "bg-success/10", positive: true },
              { label: "Churn Rate", value: "8.1%", trend: "-1.2%", icon: TrendingDown, color: "text-destructive", bg: "bg-destructive/10", positive: true },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <Card key={`ret-stat-${i}`} className="p-4">
                  <div className={`flex size-10 items-center justify-center rounded-xl ${item.bg}`}>
                    <Icon className={`size-5 ${item.color}`} />
                  </div>
                  <p className="mt-3 font-semibold">{item.value}</p>
                  <p className="text-xs text-muted-foreground">{item.label}</p>
                  <Badge variant="outline" className="mt-2 text-xs text-success border-success/30">{item.trend}</Badge>
                </Card>
              );
            })}
          </div>

          {/* Retention curve */}
          <Card className="p-4">
            <h3 className="mb-4 font-medium">User Retention Curve (Cohort)</h3>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={retentionData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="week" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} unit="%" />
                <Tooltip {...tooltipStyle} formatter={(v) => `${v}%`} />
                <Legend />
                <Line key="rp-retained" type="monotone" dataKey="retained" name="Retained %" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ fill: "hsl(var(--primary))", r: 4 }} />
                <Line key="rp-churned" type="monotone" dataKey="churned" name="Churned %" stroke="hsl(var(--destructive))" strokeWidth={2} dot={{ fill: "hsl(var(--destructive))", r: 3 }} strokeDasharray="5 5" />
              </LineChart>
            </ResponsiveContainer>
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
              {profiles
                .filter((profile) => profile.role === "user" && profile.totalEarnings)
                .sort((a, b) => (b.totalEarnings ?? 0) - (a.totalEarnings ?? 0))
                .slice(0, 5)
                .map((u, i) => (
                  <div key={`earner-${i}`} className="flex items-center gap-3 p-4 hover:bg-muted/30 transition-colors">
                    <div className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${i === 0 ? "bg-yellow-100 text-yellow-700" : i === 1 ? "bg-gray-100 text-gray-600" : "bg-orange-50 text-orange-600"}`}>
                      {i + 1}
                    </div>
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-sm font-semibold">
                      {u.name.charAt(0)}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium">{u.name}</p>
                      <p className="text-xs text-muted-foreground">{u.completedTasks} tasks · Level {u.level}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-success">{fmt(u.totalEarnings ?? 0)}</p>
                      <p className="text-xs text-muted-foreground">{u.totalReferrals} referrals</p>
                    </div>
                  </div>
                ))}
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
