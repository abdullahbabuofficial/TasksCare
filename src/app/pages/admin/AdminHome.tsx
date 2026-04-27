import { Users, Shield, DollarSign, Briefcase, TrendingUp, TrendingDown, AlertTriangle, CheckCircle, Activity, ScanLine, ArrowRight, FileText, Zap } from "lucide-react";
import { StatCard } from "../../components/StatCard";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { useApp } from "../../contexts/AppContext";
import { mockUsers, mockTasks, mockTransactions, mockSubmissions, convertCurrency } from "../../lib/mockData";
import { Progress } from "../../components/ui/progress";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

export function AdminHome() {
  const { currency, setActiveTab } = useApp();

  const totalUsers = mockUsers.filter((u) => u.role === "user").length;
  const totalAgents = mockUsers.filter((u) => u.role === "agent").length;
  const totalDeposits = mockTransactions
    .filter((t) => t.type === "deposit")
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const totalWithdrawals = mockTransactions
    .filter((t) => t.type === "withdrawal")
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const totalTaskVolume = mockTasks.length;

  const adminUser = mockUsers.find((u) => u.role === "admin");
  const systemBalance = adminUser ? adminUser.walletUSD : 0;

  const taskPayouts = mockTransactions
    .filter((t) => t.type === "earning" && t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const pendingDeposits = mockTransactions.filter(
    (t) => t.type === "deposit" && t.status === "pending"
  ).length;

  const pendingWithdrawals = mockTransactions.filter(
    (t) => t.type === "withdrawal" && (t.status === "pending" || t.status === "processing")
  ).length;

  const pendingSubmissions = mockSubmissions.filter((s) => s.status === "pending").length;
  const flaggedSubmissions = mockSubmissions.filter((s) => s.status === "flagged").length;
  const pendingKYC = mockUsers.filter((u) => u.kycStatus === "pending").length;
  const suspendedUsers = mockUsers.filter((u) => u.status === "suspended").length;
  const activeUsers = mockUsers.filter((u) => u.role === "user" && u.status === "active").length;

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  // Platform health score (simple calculation)
  const healthScore = Math.round(
    (activeUsers / Math.max(1, totalUsers)) * 40 +
    (flaggedSubmissions === 0 ? 30 : Math.max(0, 30 - flaggedSubmissions * 10)) +
    (pendingDeposits < 5 ? 20 : 10) +
    10
  );

  const platformGrowth = [
    { date: "Apr 20", users: 45, agents: 3, tasks: 12, revenue: 85 },
    { date: "Apr 21", users: 52, agents: 4, tasks: 18, revenue: 120 },
    { date: "Apr 22", users: 68, agents: 5, tasks: 24, revenue: 165 },
    { date: "Apr 23", users: 71, agents: 5, tasks: 28, revenue: 185 },
    { date: "Apr 24", users: 83, agents: 6, tasks: 35, revenue: 220 },
    { date: "Apr 25", users: 94, agents: 7, tasks: 42, revenue: 275 },
    { date: "Apr 26", users: 102, agents: 8, tasks: 48, revenue: 310 },
  ];

  return (
    <div className="space-y-6 pb-20 md:pb-6">

      {/* ── KPI Stats Row ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Users}
          label="Total Users"
          value={totalUsers.toString()}
          trend={{ value: "12%", positive: true }}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={Shield}
          label="Total Agents"
          value={totalAgents.toString()}
          trend={{ value: "8%", positive: true }}
          iconColor="text-secondary"
          iconBgColor="bg-secondary/10"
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
          iconColor="text-success"
          iconBgColor="bg-success/10"
        />
      </div>

      {/* ── Platform Health + Action Items ── */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Platform Health Score */}
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10">
              <Activity className="size-5 text-primary" />
            </div>
            <div>
              <p className="font-medium">Platform Health</p>
              <p className="text-xs text-muted-foreground">Live system status</p>
            </div>
            <Badge
              variant="outline"
              className={`ml-auto text-xs font-semibold ${
                healthScore >= 80 ? "text-success border-success/30" :
                healthScore >= 60 ? "text-warning border-warning/30" :
                "text-destructive border-destructive/30"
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
            className={`mt-3 h-3 ${
              healthScore >= 80 ? "[&>div]:bg-success" :
              healthScore >= 60 ? "[&>div]:bg-warning" :
              "[&>div]:bg-destructive"
            }`}
          />
          <div className="mt-4 space-y-2">
            {[
              { label: "Active Users",     value: `${activeUsers}/${totalUsers}`,  ok: activeUsers === totalUsers },
              { label: "Fraud Alerts",     value: flaggedSubmissions > 0 ? `${flaggedSubmissions} flagged` : "Clean",  ok: flaggedSubmissions === 0 },
              { label: "KYC Pending",      value: `${pendingKYC} users`,            ok: pendingKYC === 0 },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{item.label}</span>
                <span className={item.ok ? "text-success font-medium" : "text-warning font-medium"}>
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </Card>

        {/* Action Required Items */}
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-xl bg-warning/10">
                <Zap className="size-5 text-warning" />
              </div>
              <p className="font-medium">Action Required</p>
            </div>
            <Badge variant="outline" className="text-xs text-destructive border-destructive/30">
              {pendingDeposits + pendingWithdrawals + pendingSubmissions + pendingKYC} pending
            </Badge>
          </div>
          <div className="space-y-2">
            {[
              {
                icon: DollarSign, label: "Pending Deposits",
                count: pendingDeposits, tab: "deposits",
                color: "border-success/40 bg-success/5",
                iconColor: "text-success bg-success/10",
              },
              {
                icon: TrendingUp, label: "Withdrawal Requests",
                count: pendingWithdrawals, tab: "withdrawals",
                color: "border-warning/40 bg-warning/5",
                iconColor: "text-warning bg-warning/10",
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
                icon: AlertTriangle, label: "Fraud Flags",
                count: flaggedSubmissions, tab: "fraud",
                color: "border-destructive/40 bg-destructive/5",
                iconColor: "text-destructive bg-destructive/10",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.tab}
                  onClick={() => setActiveTab(item.tab)}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-all hover:shadow-sm ${item.color}`}
                >
                  <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${item.iconColor}`}>
                    <Icon className="size-4" />
                  </div>
                  <p className="flex-1 text-sm font-medium">{item.label}</p>
                  <Badge variant="outline" className="font-semibold">
                    {item.count}
                  </Badge>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* ── Platform Growth Chart ── */}
      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-medium">Platform Growth (Last 7 Days)</h3>
          <Button size="sm" variant="ghost" onClick={() => setActiveTab("reports")}>
            Full Report <ArrowRight className="ml-1 size-3.5" />
          </Button>
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={platformGrowth}>
            <defs>
              <linearGradient id="ah-colorUsers" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.25} />
                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="ah-colorRevenue" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--success))" stopOpacity={0.25} />
                <stop offset="95%" stopColor="hsl(var(--success))" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="ah-colorTasks" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--accent))" stopOpacity={0.25} />
                <stop offset="95%" stopColor="hsl(var(--accent))" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
              }}
            />
            <Legend />
            <Area key="area-users"   type="monotone" dataKey="users"   name="Users"       stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#ah-colorUsers)" />
            <Area key="area-tasks"   type="monotone" dataKey="tasks"   name="Tasks"       stroke="hsl(var(--accent))"  strokeWidth={2} fill="url(#ah-colorTasks)" />
            <Area key="area-revenue" type="monotone" dataKey="revenue" name="Revenue ($)" stroke="hsl(var(--success))" strokeWidth={2} fill="url(#ah-colorRevenue)" />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      {/* ── Financial Overview + Recent Activity ── */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="mb-4 font-medium">Financial Overview</h3>
          <div className="space-y-4">
            {[
              { icon: TrendingDown, label: "Total Deposits",    value: fmt(totalDeposits),   pct: 75, iconColor: "text-success" },
              { icon: TrendingUp,   label: "Total Withdrawals", value: fmt(totalWithdrawals), pct: 45, iconColor: "text-warning" },
              { icon: CheckCircle,  label: "Task Payouts",      value: fmt(taskPayouts),      pct: 60, iconColor: "text-primary" },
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

        <Card className="p-4">
          <h3 className="mb-4 font-medium">Recent Activity</h3>
          <div className="space-y-3">
            {mockTransactions.slice(0, 5).map((transaction) => {
              const txUser = mockUsers.find((u) => u.id === transaction.userId);
              const getActivityLabel = () => {
                switch (transaction.type) {
                  case "earning":    return { action: "completed task",  color: "text-success" };
                  case "withdrawal": return { action: "requested withdrawal", color: "text-warning" };
                  case "deposit":    return { action: "made deposit",    color: "text-primary" };
                  case "commission": return { action: "earned commission", color: "text-accent-foreground" };
                  default:           return { action: "performed action", color: "text-muted-foreground" };
                }
              };
              const { action, color } = getActivityLabel();
              return (
                <div key={transaction.id} className="flex items-center gap-3 rounded-lg border p-3">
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
                  <span className="shrink-0 text-sm font-semibold text-success">
                    {fmt(transaction.amountUSD)}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* ── Quick Admin Actions ── */}
      <Card className="p-4">
        <h3 className="mb-3 font-medium">Quick Admin Actions</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { icon: Users,        label: "Manage Users",    tab: "users",       bg: "bg-primary/10 text-primary" },
            { icon: Shield,       label: "Manage Agents",   tab: "agents",      bg: "bg-secondary/10 text-secondary" },
            { icon: AlertTriangle,label: "Fraud Monitor",   tab: "fraud",       bg: "bg-destructive/10 text-destructive" },
            { icon: ScanLine,     label: "KYC Review",      tab: "kyc-review",  bg: "bg-info/10 text-info" },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.tab}
                onClick={() => setActiveTab(action.tab)}
                className="flex flex-col items-center gap-2 rounded-xl border p-4 text-center transition-all hover:shadow-sm hover:border-primary/20"
              >
                <div className={`flex size-10 items-center justify-center rounded-xl ${action.bg}`}>
                  <Icon className="size-5" />
                </div>
                <span className="text-xs font-medium">{action.label}</span>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}