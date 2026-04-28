import { TrendingUp, Briefcase, Users, ArrowRight, Flame, Star, Target, Zap, Trophy, Crown, ChevronRight } from "lucide-react";
import { WalletCard } from "../../components/WalletCard";
import { StatCard } from "../../components/StatCard";
import { TaskCard } from "../../components/TaskCard";
import { TransactionItem } from "../../components/TransactionItem";
import { Button } from "../../components/ui/button";
import { Progress } from "../../components/ui/progress";
import { Badge } from "../../components/ui/badge";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { Card } from "../../components/ui/card";
import { getLevelTiers, getLevelData } from "@/lib/levels";

// ─── Daily Goal Progress ───────────────────────────────────────────────────────

const DAILY_GOAL = 5;

// ─── Component ────────────────────────────────────────────────────────────────

export function UserHome() {
  const { user, currency, setActiveTab, setSelectedTaskId, tasks, transactions, userStreak } = useApp();

  const availableTasks = tasks.filter((task) => task.status === "available");
  const allUserTransactions = transactions.filter((transaction) => transaction.userId === user.id);
  const userTransactions = allUserTransactions.slice(0, 3);

  const today = new Date().toISOString().split("T")[0];

  const todayEarnings = allUserTransactions
    .filter((t) => t.type === "earning" && t.status === "approved" && t.date.startsWith(today))
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const todayTasksDone = allUserTransactions.filter(
    (t) => t.type === "earning" && t.status === "approved" && t.date.startsWith(today)
  ).length;

  const pendingEarnings = allUserTransactions
    .filter((t) => t.status === "pending")
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const referralEarnings = allUserTransactions
    .filter((t) => t.type === "commission" && t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const completedTasks = user.completedTasks ?? 0;

  // Level progress data
  const levelData = getLevelData(completedTasks);

  // Daily goal progress
  const dailyGoalPct = Math.min(100, Math.round((todayTasksDone / DAILY_GOAL) * 100));
  const dailyGoalDone = todayTasksDone >= DAILY_GOAL;

  // Featured task — highest reward task
  const featuredTask = [...availableTasks].sort((a, b) => b.rewardUSD - a.rewardUSD)[0];
  const featuredReward = featuredTask
    ? currency === "USD"
      ? featuredTask.rewardUSD
      : convertCurrency(featuredTask.rewardUSD, "USD", "BDT")
    : 0;

  // Recent 3 available tasks for the list
  const recentAvailableTasks = availableTasks.slice(0, 3);

  return (
    <div className="mx-auto w-full max-w-xl space-y-8 pb-20 md:max-w-2xl md:pb-6">
      {/* ── Wallet Card ────────────────────────────────────────────────────── */}
      <WalletCard
        totalBalance={currency === "USD" ? user.walletUSD : user.walletBDT}
        availableBalance={
          currency === "USD"
            ? user.walletUSD - pendingEarnings
            : convertCurrency(user.walletUSD - pendingEarnings, "USD", "BDT")
        }
        pendingBalance={
          currency === "USD" ? pendingEarnings : convertCurrency(pendingEarnings, "USD", "BDT")
        }
        currency={currency}
        onWithdraw={() => setActiveTab("withdraw")}
        variant="default"
      />

      {/* ── Quick Stats Row ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          presentation="kpi"
          icon={TrendingUp}
          label="Today's Earnings"
          value={
            currency === "USD"
              ? `$${todayEarnings.toFixed(2)}`
              : `৳${convertCurrency(todayEarnings, "USD", "BDT").toFixed(0)}`
          }
          iconColor="text-success"
          iconBgColor="bg-success/10"
        />
        <StatCard
          presentation="kpi"
          icon={Briefcase}
          label="Completed Tasks"
          value={completedTasks.toString()}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          presentation="kpi"
          icon={Users}
          label="Referral Earnings"
          value={
            currency === "USD"
              ? `$${referralEarnings.toFixed(2)}`
              : `৳${convertCurrency(referralEarnings, "USD", "BDT").toFixed(0)}`
          }
          iconColor="text-accent"
          iconBgColor="bg-accent/10"
        />
      </div>

      {/* ── Gamification Card ─────────────────────────────────────────────── */}
      {/* gap-0: Card defaults to gap-6 flex-col which adds stray space with one child */}
      <Card className="gap-0 overflow-hidden rounded-2xl border-border/60 shadow-md ring-1 ring-black/5 dark:ring-white/10">
        <div className="relative bg-gradient-to-br from-primary/[0.06] via-card to-secondary/[0.06] px-4 pb-5 pt-5 sm:px-6 sm:pb-6 sm:pt-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_85%_100%_at_50%_-40%,hsl(var(--primary)/0.12),transparent)]" />

          {/* Section header — stacks on narrow screens */}
          <div className="relative mb-6 flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:justify-between sm:text-left">
            <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center sm:gap-3">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/12 shadow-inner ring-1 ring-primary/15">
                <Trophy className="size-6 text-primary" strokeWidth={2} />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  Progress & goals
                </p>
                <p className="mt-1 text-lg font-bold tracking-tight">Keep going, {user.name.split(" ")[0]}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">Level up and hit your daily target.</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 rounded-full border border-warning/25 bg-warning/10 px-4 py-2 shadow-sm">
              <Flame className="size-4 text-warning" aria-hidden />
              <span className="text-sm font-bold tabular-nums text-warning">{userStreak}</span>
              <span className="text-xs font-medium text-warning/90">day streak</span>
            </div>
          </div>

          <div className="relative space-y-4">
            {/* Level Progress */}
            <div className="rounded-2xl border border-border/70 bg-card/90 p-4 shadow-sm backdrop-blur-sm sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${levelData.current.color}`}>
                    <Crown className="size-5" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Current level
                    </p>
                    <p className="mt-1 text-base font-semibold leading-tight">
                      Level {levelData.current.level} — {levelData.current.label}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {levelData.next
                        ? `${levelData.tasksNeeded} more tasks to unlock Level ${levelData.next.level}`
                        : "Max level reached"}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 justify-end sm:justify-start sm:pt-0.5">
                  {levelData.current.bonus === "+0%" ? (
                    <span className="inline-flex items-center rounded-full border border-border/80 bg-muted/50 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Bonus unlocks next tier
                    </span>
                  ) : (
                    <Badge
                      variant="outline"
                      className="border-success/35 text-xs font-bold text-success"
                    >
                      {levelData.current.bonus} bonus
                    </Badge>
                  )}
                </div>
              </div>
              <div className="mt-4">
                <div className="mb-1.5 flex justify-between gap-2 text-xs font-medium text-muted-foreground">
                  <span className="min-w-0">Progress in this tier</span>
                  <span className="shrink-0 tabular-nums">{levelData.progress}%</span>
                </div>
                <Progress value={levelData.progress} className="h-2.5" aria-label="Progress within current level tier" />
                {levelData.next && (
                  <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
                    <span>
                      Start ({levelData.current.minTasks} tasks)
                    </span>
                    <span className="text-right">
                      Next tier ({levelData.next.minTasks} tasks total)
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Daily Goal */}
            <div className="rounded-2xl border border-border/70 bg-card/90 p-4 shadow-sm backdrop-blur-sm sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${dailyGoalDone ? "bg-success/12 ring-1 ring-success/25" : "bg-primary/12 ring-1 ring-primary/20"}`}
                  >
                    <Target className={`size-5 ${dailyGoalDone ? "text-success" : "text-primary"}`} strokeWidth={2} />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Daily task goal
                    </p>
                    <p className="mt-1 text-base font-semibold">{"Today's progress"}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {dailyGoalDone
                        ? "Daily goal complete — great work."
                        : `${todayTasksDone} of ${DAILY_GOAL} tasks finished today`}
                    </p>
                  </div>
                </div>
                <div
                  className={`flex shrink-0 items-baseline justify-center gap-1 rounded-xl border px-4 py-2 sm:justify-end ${dailyGoalDone ? "border-success/30 bg-success/8" : "border-primary/20 bg-primary/5"}`}
                >
                  <span className={`text-2xl font-bold tabular-nums ${dailyGoalDone ? "text-success" : "text-primary"}`}>
                    {todayTasksDone}
                  </span>
                  <span className="text-lg font-medium text-muted-foreground">/</span>
                  <span className="text-lg font-semibold tabular-nums text-muted-foreground">{DAILY_GOAL}</span>
                </div>
              </div>
              <div className="mt-4">
                <Progress
                  value={dailyGoalPct}
                  className={`h-2.5 ${dailyGoalDone ? "[&>div]:bg-success" : ""}`}
                />
                <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                  <span>Progress</span>
                  <span className="tabular-nums">{dailyGoalPct}%</span>
                </div>
              </div>
            </div>

            {/* Level Badges Row */}
            <div>
              <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-left">
                Level milestones
              </p>
              <div className="-mx-1 flex gap-2 overflow-x-auto pb-1 pt-0.5 [scrollbar-width:thin]">
                {getLevelTiers().map((tier) => {
                  const isUnlocked = completedTasks >= tier.minTasks;
                  return (
                    <div
                      key={tier.level}
                      className={`flex min-w-[4.5rem] shrink-0 flex-col items-center gap-1 rounded-xl border px-2 py-2.5 transition-all ${isUnlocked
                          ? "border-primary/25 bg-primary/[0.06] shadow-sm"
                          : "border-border/80 bg-muted/25 opacity-55"
                        }`}
                    >
                      <div className={`flex size-9 items-center justify-center rounded-lg ${tier.color}`}>
                        <span className="text-[11px] font-bold">L{tier.level}</span>
                      </div>
                      <span className="max-w-[5rem] truncate text-center text-[10px] font-medium leading-tight text-muted-foreground">
                        {tier.label}
                      </span>
                      {isUnlocked && <Star className="size-2.5 fill-warning text-warning" />}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* ── Featured Task (Highest Reward) ─────────────────────────────────── */}
      {featuredTask && (
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-r from-warning/10 via-card to-primary/10 p-4">
            <div className="mb-3 flex items-center gap-2">
              <Zap className="size-4 fill-warning text-warning" />
              <p className="text-sm font-medium text-warning">Featured High-Reward Task</p>
              <Badge className="ml-auto bg-warning/10 text-warning border-warning/30 text-xs">
                Top Pay
              </Badge>
            </div>
            <div
              className="flex cursor-pointer items-center gap-4 rounded-xl border bg-card/60 p-4 transition-all hover:shadow-md hover:border-warning/30 backdrop-blur"
              onClick={() => {
                setSelectedTaskId(featuredTask.id);
                setActiveTab("task-details");
              }}
            >
              <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-warning/10">
                <Zap className="size-7 text-warning" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{featuredTask.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground capitalize">
                  {featuredTask.type.replace(/_/g, " ")} · {featuredTask.difficulty}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {featuredTask.slotsAvailable} slots left · Expires {featuredTask.expiresAt}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-lg font-semibold text-success">
                  {currency === "USD" ? `$${featuredReward.toFixed(2)}` : `৳${featuredReward.toFixed(0)}`}
                </p>
                <ChevronRight className="ml-auto size-4 text-muted-foreground" />
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* ── Available Tasks List ───────────────────────────────────────────── */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium">Available Tasks</h3>
          <Button variant="ghost" size="sm" onClick={() => setActiveTab("tasks")}>
            View All
            <ArrowRight className="ml-1 size-4" />
          </Button>
        </div>
        <div className="space-y-3">
          {recentAvailableTasks.map((task) => (
            <TaskCard
              key={task.id}
              {...task}
              reward={currency === "USD" ? task.rewardUSD : convertCurrency(task.rewardUSD, "USD", "BDT")}
              currency={currency}
              onClick={() => {
                setSelectedTaskId(task.id);
                setActiveTab("task-details");
              }}
            />
          ))}
        </div>
      </Card>

      {/* ── Recent Transactions ────────────────────────────────────────────── */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium">Recent Transactions</h3>
          <Button variant="ghost" size="sm" onClick={() => setActiveTab("wallet")}>
            View All
            <ArrowRight className="ml-1 size-4" />
          </Button>
        </div>
        <div className="space-y-2">
          {userTransactions.map((transaction) => (
            <TransactionItem
              key={transaction.id}
              {...transaction}
              amount={
                currency === "USD"
                  ? transaction.amountUSD
                  : convertCurrency(transaction.amountUSD, "USD", "BDT")
              }
              currency={currency}
            />
          ))}
        </div>
      </Card>

      {/* ── Quick Actions ─────────────────────────────────────────────────── */}
      <Card className="p-4">
        <h3 className="mb-3 font-medium">Quick Actions</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Browse Tasks", icon: Briefcase, tab: "tasks", bg: "bg-primary/10 text-primary" },
            { label: "My Earnings", icon: TrendingUp, tab: "earnings", bg: "bg-success/10 text-success" },
            { label: "Refer & Earn", icon: Users, tab: "referral", bg: "bg-warning/10 text-warning" },
            { label: "Leaderboard", icon: Trophy, tab: "leaderboard", bg: "bg-accent/10 text-accent-foreground" },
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
