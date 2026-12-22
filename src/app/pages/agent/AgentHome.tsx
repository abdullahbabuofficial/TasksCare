import {
  DollarSign, Briefcase, Users, CheckCircle, CheckCircle2, XCircle, ArrowRight,
  Clock, AlertTriangle, Plus, BarChart2
} from "lucide-react";
import { WalletCard } from "../../components/WalletCard";
import { StatCard } from "../../components/StatCard";
import { TaskCard } from "../../components/TaskCard";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Progress } from "../../components/ui/progress";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { PageContainer } from "../../components/ui/page-container";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";

function transactionKind(transaction: { meta?: Record<string, unknown> }) {
  return typeof transaction.meta?.kind === "string" ? transaction.meta.kind : null;
}

function isFinalMoneyStatus(status: string) {
  return status === "approved" || status === "completed";
}

function isTaskHoldingUnspentBudget(task: {
  status: string;
  slotsAvailable: number;
  expiresAt: string;
  createdAt: string;
}) {
  const expiresAt = task.expiresAt?.trim();
  const expiresAtMs = expiresAt && expiresAt !== task.createdAt ? Date.parse(expiresAt) : Number.NaN;
  const isExpired = Number.isFinite(expiresAtMs) && expiresAtMs <= Date.now();
  return (
    ["available", "pending_review", "paused"].includes(task.status) &&
    task.slotsAvailable > 0 &&
    !isExpired
  );
}

export function AgentHome() {
  const { user, currency, setActiveTab, tasks, transactions, submissions } = useApp();

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  // Agent's tasks from real data
  const allAgentTasks = tasks.filter((t) => t.createdBy === user.id);
  const agentTasks = allAgentTasks.slice(0, 3);
  const activeTasks = allAgentTasks.filter((t) => t.status === "available").length;

  // Submissions for this agent's tasks
  const agentTaskIds = allAgentTasks.map((t) => t.id);
  const agentSubmissions = submissions.filter((s) => agentTaskIds.includes(s.taskId));
  const pendingSubmissions = agentSubmissions.filter((s) => s.status === "pending");
  const approvedSubmissions = agentSubmissions.filter((s) => s.status === "approved");
  const rejectedSubmissions = agentSubmissions.filter((s) => s.status === "rejected");
  const flaggedSubmissions = agentSubmissions.filter((s) => s.status === "flagged");

  const approvedPayoutsUSD = approvedSubmissions.reduce((sum, sub) => sum + sub.rewardUSD, 0);
  const lockedUnspentUSD = allAgentTasks
    .filter(isTaskHoldingUnspentBudget)
    .reduce((sum, task) => sum + task.rewardUSD * task.slotsAvailable, 0);
  const reservedFromLedgerUSD = transactions
    .filter(
      (t) =>
        t.userId === user.id &&
        transactionKind(t) === "task_budget_reserved" &&
        isFinalMoneyStatus(t.status),
    )
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const reservedFromTasksUSD = allAgentTasks.reduce(
    (sum, task) => sum + task.rewardUSD * task.totalSlots,
    0,
  );
  const totalBudgetAllocated = reservedFromLedgerUSD > 0 ? reservedFromLedgerUSD : reservedFromTasksUSD;
  const budgetUtilPct = totalBudgetAllocated > 0
    ? Math.round((approvedPayoutsUSD / totalBudgetAllocated) * 100)
    : 0;

  const uniqueWorkerCount = new Set(agentSubmissions.map((submission) => submission.userId).filter(Boolean)).size;
  const totalUsersWorked = uniqueWorkerCount || agentSubmissions.length;

  // Approval rate
  const reviewed = approvedSubmissions.length + rejectedSubmissions.length;
  const approvalRate = reviewed > 0 ? Math.round((approvedSubmissions.length / reviewed) * 100) : 0;

  // Deposits from real data
  const agentDeposits = transactions.filter(
    (t) => t.userId === user.id && t.type === "deposit"
  );

  return (
    <PageContainer variant="dashboard">

      {/* ── Wallet Card ── */}
      <WalletCard
        totalBalance={currency === "USD" ? user.walletUSD : user.walletBDT}
        availableBalance={
          currency === "USD"
            ? user.walletUSD
            : user.walletBDT
        }
        lockedBalance={
          currency === "USD" ? lockedUnspentUSD : convertCurrency(lockedUnspentUSD, "USD", "BDT")
        }
        currency={currency}
        onDeposit={() => setActiveTab("deposit")}
        variant="default"
      />

      {/* ── Stats Grid ── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Briefcase}
          label="Active Tasks"
          value={activeTasks.toString()}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
          trend={{ value: `${allAgentTasks.length} total`, positive: true }}
        />
        <StatCard
          icon={Users}
          label="Total Workers"
          value={totalUsersWorked.toString()}
          iconColor="text-success"
          iconBgColor="bg-success/10"
        />
        <StatCard
          icon={Clock}
          label="Pending Reviews"
          value={pendingSubmissions.length.toString()}
          iconColor="text-warning"
          iconBgColor="bg-warning/10"
        />
        <StatCard
          icon={DollarSign}
          label="Approved Payouts"
          value={fmt(approvedPayoutsUSD)}
          iconColor="text-info"
          iconBgColor="bg-info/10"
        />
      </div>

      {/* ── Performance Overview ── */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary/5 via-card to-secondary/5 p-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10">
              <BarChart2 className="size-5 text-primary" />
            </div>
            <div>
              <p className="font-medium">Campaign Performance</p>
              <p className="text-xs text-muted-foreground">Real-time analytics from your tasks</p>
            </div>
            <Badge
              variant="outline"
              className="ml-auto shrink-0 border-info/30 text-xs tabular-nums text-info"
            >
              {budgetUtilPct}% used
            </Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {/* Budget Utilization */}
            <div className="rounded-xl border bg-card/70 p-4 backdrop-blur">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-muted-foreground">Approved Payout Utilization</span>
                <span className="shrink-0 font-medium tabular-nums">{budgetUtilPct}%</span>
              </div>
              <Progress value={budgetUtilPct} className="mt-2 h-2" />
              <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs tabular-nums text-muted-foreground">
                <span>Approved: {fmt(approvedPayoutsUSD)}</span>
                <span>Reserved: {fmt(totalBudgetAllocated)}</span>
              </div>
            </div>

            {/* Approval Rate */}
            <div className="rounded-xl border bg-card/70 p-4 backdrop-blur">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-muted-foreground">Approval Rate</span>
                <span className={`shrink-0 font-medium tabular-nums ${approvalRate >= 70 ? "text-success-text" : approvalRate >= 50 ? "text-warning-text" : "text-destructive-text"}`}>
                  {approvalRate}%
                </span>
              </div>
              <Progress
                value={approvalRate}
                className={`mt-2 h-2 ${approvalRate >= 70 ? "[&>div]:bg-success" : approvalRate >= 50 ? "[&>div]:bg-warning" : "[&>div]:bg-destructive"}`}
              />
              <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs tabular-nums text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="size-3.5 text-success-text" aria-hidden="true" />
                  {approvedSubmissions.length} approved
                </span>
                <span className="inline-flex items-center gap-1">
                  <XCircle className="size-3.5 text-destructive-text" aria-hidden="true" />
                  {rejectedSubmissions.length} rejected
                </span>
              </div>
            </div>
          </div>

          {/* Submission Status Row */}
          <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {[
              { label: "Pending", count: pendingSubmissions.length, color: "text-info", bg: "border-info/20 bg-info/10" },
              { label: "Approved", count: approvedSubmissions.length, color: "text-success-text", bg: "border-success/20 bg-success/10" },
              { label: "Rejected", count: rejectedSubmissions.length, color: "text-destructive-text", bg: "border-destructive/20 bg-destructive/10" },
              { label: "Flagged", count: flaggedSubmissions.length, color: "text-warning-text", bg: "border-warning/30 bg-warning/10" },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                className={`cursor-pointer rounded-xl border ${item.bg} p-3 text-center transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50`}
                onClick={() => setActiveTab("reviews")}
              >
                <p className={`text-lg font-semibold tabular-nums ${item.color}`}>{item.count}</p>
                <p className="text-xs text-muted-foreground">{item.label}</p>
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* ── Pending Submissions Quick Review ── */}
      {pendingSubmissions.length > 0 && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-warning" />
              <h3 className="font-medium">Pending Reviews ({pendingSubmissions.length})</h3>
            </div>
            <Button size="sm" variant="outline" onClick={() => setActiveTab("reviews")}>
              Review All
              <ArrowRight className="ml-1 size-3.5" />
            </Button>
          </div>
          <div className="space-y-2">
            {pendingSubmissions.slice(0, 3).map((sub) => (
              <div
                key={sub.id}
                className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors hover:bg-muted"
                onClick={() => setActiveTab("reviews")}
              >
                <Avatar className="size-9 shrink-0">
                  <AvatarFallback className="bg-primary/10 text-primary text-sm">
                    {sub.userAvatar}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{sub.userName}</p>
                  <p className="text-xs text-muted-foreground truncate">{sub.taskTitle}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold tabular-nums text-success-text">{fmt(sub.rewardUSD)}</p>
                  <Badge
                    variant="outline"
                    className={`text-xs ${sub.fraudRisk === "high" ? "border-destructive/30 text-destructive-text" : sub.fraudRisk === "medium" ? "border-warning/30 text-warning-text" : "border-success/30 text-success-text"}`}
                  >
                    {sub.fraudRisk} risk
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* ── Active Tasks ── */}
      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-medium">My Active Tasks</h3>
          <Button size="sm" variant="ghost" onClick={() => setActiveTab("tasks")}>
            View All <ArrowRight className="ml-1 size-3.5" />
          </Button>
        </div>
        {agentTasks.length === 0 ? (
          <div className="py-8 text-center">
            <Briefcase className="mx-auto size-10 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">No tasks yet. Create your first task!</p>
            <Button className="mt-4 gap-2" onClick={() => setActiveTab("create-task")}>
              <Plus className="size-4" />Create Task
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {agentTasks.map((task) => (
              <TaskCard
                key={task.id}
                {...task}
                reward={currency === "USD" ? task.rewardUSD : convertCurrency(task.rewardUSD, "USD", "BDT")}
                currency={currency}
              />
            ))}
          </div>
        )}
      </Card>

      {/* ── Quick Actions ── */}
      <Card className="p-4">
        <h3 className="mb-3 font-medium">Quick Actions</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { icon: Plus, label: "Create Task", tab: "create-task", bg: "bg-primary/10 text-primary" },
            { icon: CheckCircle, label: "Reviews", tab: "reviews", bg: "bg-success/10 text-success" },
            { icon: DollarSign, label: "Deposit", tab: "deposit", bg: "bg-warning/10 text-warning" },
            { icon: BarChart2, label: "Reports", tab: "reports", bg: "bg-info/10 text-info" },
          ].map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.tab}
                type="button"
                onClick={() => setActiveTab(action.tab)}
                className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-4 text-center transition-all hover:border-primary/20 hover:shadow-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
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

      {/* ── Recent Deposits ── */}
      {agentDeposits.length > 0 && (
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium">Recent Deposits</h3>
            <Button size="sm" variant="ghost" onClick={() => setActiveTab("wallet")}>
              View All
            </Button>
          </div>
          <div className="space-y-2">
            {agentDeposits.slice(0, 3).map((dep) => (
              <div key={dep.id} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{dep.description}</p>
                  <p className="text-xs text-muted-foreground">{dep.date}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold tabular-nums text-success-text">{fmt(dep.amountUSD)}</p>
                  <Badge
                    variant="outline"
                    className={`text-xs capitalize ${dep.status === "approved" ? "border-success/30 text-success-text" :
                        dep.status === "pending" ? "border-warning/30 text-warning-text" :
                          "text-muted-foreground"
                      }`}
                  >
                    {dep.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </PageContainer>
  );
}
