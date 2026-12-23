import {
  DollarSign, Briefcase, Users, CheckCircle, CheckCircle2, XCircle, ArrowRight,
  Clock, AlertTriangle, Plus, BarChart2
} from "lucide-react";
import { WalletCard } from "../../components/WalletCard";
import { StatCard } from "../../components/StatCard";
import { TaskCard } from "../../components/TaskCard";
import {
  WalletCardSkeleton,
  StatCardSkeleton,
  TaskCardSkeleton,
} from "../../components/LoadingSkeletons";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Progress } from "../../components/ui/progress";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { PageContainer } from "../../components/ui/page-container";
import { Icon3D, type Icon3DVariant } from "../../components/ui/icon-3d";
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
  const {
    user,
    currency,
    setActiveTab,
    tasks,
    transactions,
    submissions,
    remoteDataEnabled,
    isDataLoading,
  } = useApp();

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  // Agent's tasks from real data
  const allAgentTasks = tasks.filter((t) => t.createdBy === user.id);
  const agentTasks = allAgentTasks.slice(0, 3);
  const activeTasks = allAgentTasks.filter((t) => t.status === "available").length;
  const showInitialLoading =
    remoteDataEnabled &&
    isDataLoading &&
    allAgentTasks.length === 0 &&
    transactions.length === 0 &&
    submissions.length === 0;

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

  if (showInitialLoading) {
    return (
      <PageContainer variant="dashboard">
        <h1 className="sr-only">Agent Dashboard</h1>
        <div className="space-y-4 sm:space-y-6" role="status" aria-label="Loading agent dashboard">
          <WalletCardSkeleton />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <div className="space-y-3">
            <TaskCardSkeleton />
            <TaskCardSkeleton />
          </div>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      <h1 className="sr-only">Agent Dashboard</h1>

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
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard
          icon={Briefcase}
          label="Active Tasks"
          value={activeTasks.toString()}
          subtitle={`${allAgentTasks.length} total`}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={Users}
          label="Total Workers"
          value={totalUsersWorked.toString()}
          subtitle={`${agentSubmissions.length} submissions`}
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
        <StatCard
          icon={Clock}
          label="Pending Reviews"
          value={pendingSubmissions.length.toString()}
          subtitle={`${flaggedSubmissions.length} flagged`}
          iconColor="text-warning-text"
          iconBgColor="bg-warning/10"
        />
        <StatCard
          icon={DollarSign}
          label="Approved Payouts"
          value={fmt(approvedPayoutsUSD)}
          subtitle={`${budgetUtilPct}% utilized`}
          iconColor="text-info"
          iconBgColor="bg-info/10"
        />
      </div>

      {/* ── Performance Overview ── */}
      <Card className="gap-0 overflow-hidden">
        <div className="bg-gradient-to-br from-primary/5 via-card to-secondary/5 p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2.5">
              <Icon3D icon={BarChart2} variant="primary" size="md" className="shrink-0" />
              <div className="min-w-0">
                <h2 className="text-base font-semibold leading-snug sm:text-lg">Campaign Performance</h2>
                <p className="text-xs text-muted-foreground">Real-time analytics from your tasks</p>
              </div>
            </div>
            <Badge
              variant="outline"
              className="shrink-0 border-info/30 text-xs tabular-nums text-info"
            >
              {budgetUtilPct}% used
            </Badge>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {/* Budget Utilization */}
            <div className="rounded-xl border bg-card/70 p-3.5 backdrop-blur sm:p-4 dark:border-white/[0.08] dark:bg-muted/35">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate text-muted-foreground">Payout Utilization</span>
                <span className="shrink-0 font-medium tabular-nums">{budgetUtilPct}%</span>
              </div>
              <Progress value={budgetUtilPct} className="mt-2 h-2" />
              <div className="mt-2 flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">
                <span>Approved: {fmt(approvedPayoutsUSD)}</span>
                <span>Reserved: {fmt(totalBudgetAllocated)}</span>
              </div>
            </div>

            {/* Approval Rate */}
            <div className="rounded-xl border bg-card/70 p-3.5 backdrop-blur sm:p-4 dark:border-white/[0.08] dark:bg-muted/35">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate text-muted-foreground">Approval Rate</span>
                <span
                  className={`shrink-0 font-medium tabular-nums ${
                    reviewed === 0
                      ? "text-muted-foreground"
                      : approvalRate >= 70
                        ? "text-success-text"
                        : approvalRate >= 50
                          ? "text-warning-text"
                          : "text-destructive-text"
                  }`}
                >
                  {reviewed === 0 ? "—" : `${approvalRate}%`}
                </span>
              </div>
              <Progress
                value={reviewed === 0 ? 0 : approvalRate}
                className={`mt-2 h-2 ${
                  reviewed === 0
                    ? ""
                    : approvalRate >= 70
                      ? "[&>div]:bg-success"
                      : approvalRate >= 50
                        ? "[&>div]:bg-warning"
                        : "[&>div]:bg-destructive"
                }`}
              />
              <div className="mt-2 flex flex-wrap justify-between gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground">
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
                className={`min-h-11 cursor-pointer touch-manipulation rounded-xl border ${item.bg} p-3 text-center transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50`}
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
        <Card className="gap-0 p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-warning-text" aria-hidden="true" />
              <h2 className="truncate text-base font-semibold sm:text-lg">Pending Reviews ({pendingSubmissions.length})</h2>
            </div>
            <Button size="sm" variant="outline" className="shrink-0" onClick={() => setActiveTab("reviews")}>
              Review All
              <ArrowRight className="ml-1 size-3.5" aria-hidden="true" />
            </Button>
          </div>
          <div className="space-y-2">
            {pendingSubmissions.slice(0, 3).map((sub) => (
              <button
                key={sub.id}
                type="button"
                className="flex w-full cursor-pointer touch-manipulation items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                onClick={() => setActiveTab("reviews")}
              >
                <Avatar className="size-9 shrink-0">
                  <AvatarFallback className="bg-primary/10 text-sm text-primary">
                    {sub.userAvatar}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{sub.userName}</p>
                  <p className="truncate text-xs text-muted-foreground">{sub.taskTitle}</p>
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
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* ── Active Tasks ── */}
      <Card className="gap-0 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
          <h2 className="truncate text-base font-semibold sm:text-lg">My Active Tasks</h2>
          <Button size="sm" variant="ghost" className="shrink-0" onClick={() => setActiveTab("tasks")}>
            View All <ArrowRight className="ml-1 size-3.5" aria-hidden="true" />
          </Button>
        </div>
        {agentTasks.length === 0 ? (
          <div className="py-8 text-center">
            <Briefcase className="mx-auto size-10 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 text-sm text-muted-foreground">No tasks yet. Create your first task!</p>
            <Button className="mt-4 gap-2" onClick={() => setActiveTab("create-task")}>
              <Plus className="size-4" aria-hidden="true" />Create Task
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
      <Card className="gap-0 p-4 sm:p-5">
        <h2 className="mb-3 text-base font-semibold sm:text-lg">Quick Actions</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              { icon: Plus, label: "Create Task", tab: "create-task", variant: "primary" },
              { icon: CheckCircle, label: "Reviews", tab: "reviews", variant: "success" },
              { icon: DollarSign, label: "Deposit", tab: "deposit", variant: "warning" },
              { icon: BarChart2, label: "Reports", tab: "reports", variant: "info" },
            ] as const satisfies ReadonlyArray<{
              icon: typeof Plus;
              label: string;
              tab: string;
              variant: Icon3DVariant;
            }>
          ).map((action) => (
            <button
              key={action.tab}
              type="button"
              onClick={() => setActiveTab(action.tab)}
              className="group flex min-h-11 cursor-pointer touch-manipulation flex-col items-center gap-2 rounded-xl border p-3.5 text-center transition-all hover:border-primary/20 hover:shadow-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:p-4"
            >
              <Icon3D
                icon={action.icon}
                variant={action.variant}
                size="md"
                interactive
                className="size-10 rounded-xl"
                iconClassName="size-5"
              />
              <span className="text-xs font-medium">{action.label}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* ── Recent Deposits ── */}
      {agentDeposits.length > 0 && (
        <Card className="gap-0 p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="truncate text-base font-semibold sm:text-lg">Recent Deposits</h2>
            <Button size="sm" variant="ghost" className="shrink-0" onClick={() => setActiveTab("wallet")}>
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
