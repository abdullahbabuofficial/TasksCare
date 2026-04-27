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

// ─── Level Thresholds ─────────────────────────────────────────────────────────

const LEVEL_TIERS = [
  { level: 1, minTasks: 0,   maxTasks: 10,  label: "Newcomer",    color: "bg-muted text-muted-foreground",       bonus: "+0%" },
  { level: 2, minTasks: 11,  maxTasks: 20,  label: "Starter",     color: "bg-info/10 text-info",                 bonus: "+2%" },
  { level: 3, minTasks: 21,  maxTasks: 35,  label: "Earner",      color: "bg-secondary/10 text-secondary",       bonus: "+5%" },
  { level: 5, minTasks: 36,  maxTasks: 60,  label: "Pro Earner",  color: "bg-primary/10 text-primary",           bonus: "+8%" },
  { level: 8, minTasks: 61,  maxTasks: 100, label: "Elite",       color: "bg-warning/10 text-warning",           bonus: "+12%" },
  { level: 10,minTasks: 101, maxTasks: 999, label: "Champion",    color: "bg-accent/10 text-accent-foreground",  bonus: "+15%" },
];

function getLevelData(completedTasks: number) {
  const current = [...LEVEL_TIERS].reverse().find((t) => completedTasks >= t.minTasks) ?? LEVEL_TIERS[0];
  const currentIdx = LEVEL_TIERS.indexOf(current);
  const next = currentIdx < LEVEL_TIERS.length - 1 ? LEVEL_TIERS[currentIdx + 1] : null;
  const progress = next
    ? Math.min(100, Math.round(((completedTasks - current.minTasks) / (current.maxTasks - current.minTasks + 1)) * 100))
    : 100;
  const tasksNeeded = next ? Math.max(0, next.minTasks - completedTasks) : 0;
  return { current, next, progress, tasksNeeded };
}

// ─── Daily Goal Progress ───────────────────────────────────────────────────────

const DAILY_GOAL = 5;

// ─── Component ────────────────────────────────────────────────────────────────

export function UserHome() {
  const { user, currency, setActiveTab, setSelectedTaskId, tasks, transactions } = useApp();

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

  // Mock streak — in production this would come from backend
  const MOCK_STREAK = 7;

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
    <div className="space-y-6 pb-20 md:pb-6">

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
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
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
          icon={Briefcase}
          label="Completed Tasks"
          value={completedTasks.toString()}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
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
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary/5 via-card to-secondary/5 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10">
                <Trophy className="size-5 text-primary" />
              </div>
              <div>
                <p className="font-medium">Progress & Goals</p>
                <p className="text-xs text-muted-foreground">Keep it up, {user.name.split(" ")[0]}!</p>
              </div>
            </div>

            {/* Streak Badge */}
            <div className="flex items-center gap-1.5 rounded-full bg-warning/10 px-3 py-1.5">
              <Flame className="size-4 text-warning" />
              <span className="text-sm font-semibold text-warning">{MOCK_STREAK} day streak</span>
            </div>
          </div>

          <div className="space-y-4">
            {/* Level Progress */}
            <div className="rounded-xl border bg-card/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className={`flex size-8 items-center justify-center rounded-lg ${levelData.current.color}`}>
                    <Crown className="size-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">
                      Level {levelData.current.level} — {levelData.current.label}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {levelData.next
                        ? `${levelData.tasksNeeded} tasks to Level ${levelData.next.level}`
                        : "Max Level Reached! 🎉"}
                    </p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className={`text-xs font-semibold text-success border-success/30`}
                >
                  {levelData.current.bonus} bonus
                </Badge>
              </div>
              <div className="mt-3">
                <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                  <span>{completedTasks} tasks done</span>
                  <span>{levelData.progress}%</span>
                </div>
                <Progress value={levelData.progress} className="h-2.5" />
                {levelData.next && (
                  <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                    <span>Lv {levelData.current.level}</span>
                    <span>Lv {levelData.next.level} ({levelData.next.minTasks} tasks)</span>
                  </div>
                )}
              </div>
            </div>

            {/* Daily Goal */}
            <div className="rounded-xl border bg-card/60 p-4 backdrop-blur">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className={`flex size-8 items-center justify-center rounded-lg ${dailyGoalDone ? "bg-success/10" : "bg-primary/10"}`}>
                    <Target className={`size-4 ${dailyGoalDone ? "text-success" : "text-primary"}`} />
                  </div>
                  <div>
                    <p className="text-sm font-medium">Daily Task Goal</p>
                    <p className="text-xs text-muted-foreground">
                      {dailyGoalDone
                        ? "Goal achieved! Amazing work! 🎉"
                        : `${todayTasksDone} of ${DAILY_GOAL} tasks today`}
                    </p>
                  </div>
                </div>
                <span className={`text-sm font-semibold ${dailyGoalDone ? "text-success" : "text-primary"}`}>
                  {todayTasksDone}/{DAILY_GOAL}
                </span>
              </div>
              <div className="mt-3">
                <Progress
                  value={dailyGoalPct}
                  className={`h-2.5 ${dailyGoalDone ? "[&>div]:bg-success" : ""}`}
                />
                <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                  <span>Today's progress</span>
                  <span>{dailyGoalPct}% complete</span>
                </div>
              </div>
            </div>

            {/* Level Badges Row */}
            <div className="flex items-center gap-2 overflow-x-auto py-1">
              {LEVEL_TIERS.map((tier) => {
                const isUnlocked = completedTasks >= tier.minTasks;
                return (
                  <div
                    key={tier.level}
                    className={`flex shrink-0 flex-col items-center gap-1 rounded-xl border p-2.5 transition-all ${
                      isUnlocked
                        ? "border-primary/20 bg-primary/5"
                        : "border-border bg-muted/30 opacity-40"
                    }`}
                  >
                    <div className={`flex size-8 items-center justify-center rounded-lg ${tier.color}`}>
                      <span className="text-xs font-semibold">L{tier.level}</span>
                    </div>
                    <span className="text-xs text-muted-foreground whitespace-nowrap">{tier.label}</span>
                    {isUnlocked && <Star className="size-2.5 fill-warning text-warning" />}
                  </div>
                );
              })}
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
            { label: "Browse Tasks",   icon: Briefcase, tab: "tasks",       bg: "bg-primary/10 text-primary" },
            { label: "My Earnings",    icon: TrendingUp,tab: "earnings",    bg: "bg-success/10 text-success" },
            { label: "Refer & Earn",   icon: Users,     tab: "referral",    bg: "bg-warning/10 text-warning" },
            { label: "Leaderboard",    icon: Trophy,    tab: "leaderboard", bg: "bg-accent/10 text-accent-foreground" },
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
