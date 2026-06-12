import {
  TrendingUp,
  Briefcase,
  Users,
  ArrowRight,
  Flame,
  Target,
  Trophy,
  Crown,
  ChevronRight,
  Zap,
  Wallet as WalletIcon,
  Sparkles,
} from "lucide-react";
import { WalletCard } from "../../components/WalletCard";
import { StatusBadge } from "../../components/StatusBadge";
import { Button } from "../../components/ui/button";
import { Progress } from "../../components/ui/progress";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListSurface, ListRow } from "../../components/ui/list-row";
import { useApp } from "../../contexts/AppContext";
import { WalletCardSkeleton, StatCardSkeleton, TaskCardSkeleton } from "../../components/LoadingSkeletons";
import { convertCurrency, formatMoney } from "@/lib/money";
import { getLevelTiers, getLevelData } from "@/lib/levels";

const DAILY_GOAL = 5;

const TASK_TYPE_LABELS: Record<string, string> = {
  app_install: "App Install",
  website_signup: "Signup",
  social_follow: "Follow",
  facebook_like: "FB Like",
  youtube_subscribe: "Subscribe",
  screenshot: "Screenshot",
  survey: "Survey",
  review: "Review",
  data_entry: "Data Entry",
  cpa_offer: "CPA",
  google_search_visit: "Search & Visit",
  website_visit_browse: "Site Browse",
  video_watch_engage: "Video Watch",
  multi_page_tour: "Page Tour",
  brand_engagement: "Brand Engage",
};

const TX_TYPE_ACCENT: Record<
  string,
  "primary" | "success" | "warning" | "accent" | "destructive" | "info" | "muted"
> = {
  earning: "success",
  commission: "accent",
  deposit: "primary",
  withdrawal: "info",
  adjustment: "muted",
  refund: "warning",
};

export function UserHome() {
  const { user, currency, setActiveTab, setSelectedTaskId, tasks, transactions, userStreak, isDataLoading, remoteDataEnabled } = useApp();

  const availableTasks = tasks.filter((t) => t.status === "available");
  const allUserTransactions = transactions.filter((t) => t.userId === user.id);
  const recentTransactions = allUserTransactions.slice(0, 4);

  const today = new Date().toISOString().split("T")[0];

  const todayEarningsUSD = allUserTransactions
    .filter((t) => t.type === "earning" && t.status === "approved" && t.createdAt.startsWith(today))
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const todayTasksDone = allUserTransactions.filter(
    (t) => t.type === "earning" && t.status === "approved" && t.createdAt.startsWith(today),
  ).length;

  // Only money coming IN that isn't cleared yet. Pending withdrawals are already
  // deducted from walletUSD at request time, so including them here double-counts.
  const pendingEarningsUSD = allUserTransactions
    .filter((t) => (t.type === "earning" || t.type === "commission") && t.status === "pending")
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const referralEarningsUSD = allUserTransactions
    .filter((t) => t.type === "commission" && t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const totalEarnedUSD = allUserTransactions
    .filter((t) => (t.type === "earning" || t.type === "commission") && t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const completedTasks = user.completedTasks ?? 0;
  const levelData = getLevelData(completedTasks);

  const dailyGoalPct = Math.min(100, Math.round((todayTasksDone / DAILY_GOAL) * 100));
  const dailyGoalDone = todayTasksDone >= DAILY_GOAL;

  const featuredTask = [...availableTasks].sort((a, b) => b.rewardUSD - a.rewardUSD)[0];
  const recentAvailableTasks = availableTasks.slice(0, 4);

  const fmt = (usd: number) => formatMoney(usd, currency);

  // Initial-load skeleton only (don't flash during background refreshes that keep data).
  if (remoteDataEnabled && isDataLoading && tasks.length === 0 && transactions.length === 0) {
    return (
      <PageContainer variant="dashboard">
        <WalletCardSkeleton />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <TaskCardSkeleton key={i} />
          ))}
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      {/* Hero row: WalletCard is the visual top, no text band */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <div className="lg:col-span-2">
          <WalletCard
            totalBalance={currency === "USD" ? user.walletUSD : user.walletBDT}
            availableBalance={
              // walletUSD is already the cleared, withdrawable balance.
              currency === "USD" ? user.walletUSD : user.walletBDT
            }
            pendingBalance={
              currency === "USD" ? pendingEarningsUSD : convertCurrency(pendingEarningsUSD, "USD", "BDT")
            }
            currency={currency}
            onWithdraw={() => setActiveTab("withdraw")}
            variant="default"
          />
        </div>

        <Card className="flex flex-col justify-between rounded-2xl border-border/60 p-5">
          <div className="flex items-start justify-between gap-3">
            <span
              className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${
                dailyGoalDone ? "bg-success/15 text-success" : "bg-primary/10 text-primary"
              }`}
            >
              <Target className="size-5" strokeWidth={2.25} />
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-warning">
              <Flame className="size-3.5" />
              <span className="text-xs font-semibold tabular-nums">{userStreak}</span>
            </span>
          </div>
          <div className="mt-4">
            <p className="text-2xl font-semibold tabular-nums sm:text-3xl">
              {todayTasksDone}
              <span className="text-base font-medium text-muted-foreground"> / {DAILY_GOAL}</span>
            </p>
            <Progress
              value={dailyGoalPct}
              className={`mt-3 h-2 ${dailyGoalDone ? "[&>div]:bg-success" : ""}`}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            className="mt-4 w-full"
            onClick={() => setActiveTab("tasks")}
          >
            <Briefcase className="size-3.5" />
            Tasks
            <ArrowRight className="ml-auto size-3.5" />
          </Button>
        </Card>
      </div>

      {/* KPI strip — pure visual, no headline */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <KpiCard
          label="Today"
          value={fmt(todayEarningsUSD)}
          icon={TrendingUp}
          accent="success"
          hint={`${todayTasksDone} tasks`}
        />
        <KpiCard
          label="Pending"
          value={fmt(pendingEarningsUSD)}
          icon={WalletIcon}
          accent="warning"
        />
        <KpiCard
          label="Earned"
          value={fmt(totalEarnedUSD)}
          icon={Briefcase}
          accent="primary"
          hint={`${completedTasks} done`}
        />
        <KpiCard
          label="Referrals"
          value={fmt(referralEarningsUSD)}
          icon={Users}
          accent="accent"
        />
      </div>

      {/* Main grid (3 / 2 split on desktop) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5 lg:gap-6">
        {/* Left column — Tasks + Activity */}
        <div className="space-y-4 md:space-y-6 lg:col-span-3">
          {/* Available Tasks */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Briefcase className="size-4 text-primary" />
              <h2 className="text-base font-semibold">Tasks</h2>
              <Badge variant="outline" className="border-border/60 px-1.5 py-0 text-[10px] tabular-nums">
                {availableTasks.length}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-8 gap-1 px-2 text-xs"
                onClick={() => setActiveTab("tasks")}
              >
                All
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
            {recentAvailableTasks.length > 0 ? (
              <ListSurface>
                {recentAvailableTasks.map((task) => (
                  <ListRow
                    key={task.id}
                    accent="primary"
                    iconNode={
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Briefcase className="size-4" strokeWidth={2.25} />
                      </span>
                    }
                    title={task.title}
                    subtitle={
                      <span className="capitalize">
                        {TASK_TYPE_LABELS[task.type] ?? task.type.replace(/_/g, " ")} · {task.difficulty}
                      </span>
                    }
                    trailing={
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-1 text-xs font-semibold text-accent-foreground">
                        <Zap className="size-3 fill-accent text-accent" />
                        {fmt(task.rewardUSD)}
                      </span>
                    }
                    showChevron
                    onClick={() => {
                      setSelectedTaskId(task.id);
                      setActiveTab("task-details");
                    }}
                  />
                ))}
              </ListSurface>
            ) : (
              <Card className="p-6 text-center text-sm text-muted-foreground">
                No open tasks right now
              </Card>
            )}
          </div>

          {/* Recent Activity */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-accent-foreground" />
              <h2 className="text-base font-semibold">Activity</h2>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-8 gap-1 px-2 text-xs"
                onClick={() => setActiveTab("wallet")}
              >
                All
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
            {recentTransactions.length > 0 ? (
              <ListSurface>
                {recentTransactions.map((tx) => {
                  const positive = tx.type === "earning" || tx.type === "commission" || tx.type === "deposit";
                  return (
                    <ListRow
                      key={tx.id}
                      accent={TX_TYPE_ACCENT[tx.type] ?? "muted"}
                      icon={
                        tx.type === "earning"
                          ? TrendingUp
                          : tx.type === "commission"
                            ? Users
                            : tx.type === "withdrawal"
                              ? WalletIcon
                              : tx.type === "deposit"
                                ? WalletIcon
                                : Sparkles
                      }
                      title={
                        <span className="capitalize">{tx.type.replace(/_/g, " ")}</span>
                      }
                      subtitle={tx.description}
                      trailing={
                        <div className="flex flex-col items-end gap-0.5">
                          <span
                            className={`text-sm font-semibold tabular-nums ${
                              positive ? "text-success" : "text-foreground"
                            }`}
                          >
                            {positive ? "+" : "-"}
                            {fmt(tx.amountUSD)}
                          </span>
                          <StatusBadge status={tx.status} />
                        </div>
                      }
                    />
                  );
                })}
              </ListSurface>
            ) : (
              <Card className="p-6 text-center text-sm text-muted-foreground">
                No transactions yet
              </Card>
            )}
          </div>
        </div>

        {/* Right column — Featured + Level Progress */}
        <div className="space-y-4 md:space-y-6 lg:col-span-2">
          {/* Featured Task */}
          {featuredTask && (
            <Card
              className="cursor-pointer overflow-hidden rounded-2xl border-border/60 p-0 transition-all hover:shadow-md"
              onClick={() => {
                setSelectedTaskId(featuredTask.id);
                setActiveTab("task-details");
              }}
            >
              <div className="flex items-center gap-2 border-b border-border/60 bg-gradient-to-r from-accent/15 via-card to-card px-5 py-2.5">
                <span className="flex size-7 items-center justify-center rounded-lg bg-accent/20 text-accent-foreground">
                  <Zap className="size-3.5 fill-accent text-accent" />
                </span>
                <p className="text-xs font-semibold uppercase tracking-wider">Top Reward</p>
              </div>
              <div className="flex items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{featuredTask.title}</p>
                  <p className="mt-1 text-xs capitalize text-muted-foreground">
                    {TASK_TYPE_LABELS[featuredTask.type] ?? featuredTask.type.replace(/_/g, " ")} · {featuredTask.difficulty}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold tabular-nums text-success">
                    {fmt(featuredTask.rewardUSD)}
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </div>
            </Card>
          )}

          {/* Level Progress */}
          <Card className="space-y-4 rounded-2xl border-border/60 p-5">
            <div className="flex items-center gap-3">
              <div className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${levelData.current.color}`}>
                <Crown className="size-5" strokeWidth={2} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  Lv {levelData.current.level} · {levelData.current.label}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {levelData.next
                    ? `${levelData.tasksNeeded} to Lv ${levelData.next.level}`
                    : "Max level"}
                </p>
              </div>
              {levelData.current.bonus !== "+0%" ? (
                <Badge variant="outline" className="border-success/40 bg-success/10 text-[11px] font-semibold text-success">
                  {levelData.current.bonus}
                </Badge>
              ) : null}
            </div>

            <Progress value={levelData.progress} className="h-2" />

            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {getLevelTiers().map((tier) => {
                const isUnlocked = completedTasks >= tier.minTasks;
                const isCurrent = tier.level === levelData.current.level;
                return (
                  <div
                    key={tier.level}
                    className={`flex min-w-[3.5rem] shrink-0 flex-col items-center gap-1 rounded-lg border px-2 py-2 text-center transition-all ${
                      isCurrent
                        ? "border-primary/50 bg-primary/5 shadow-sm"
                        : isUnlocked
                          ? "border-border/70 bg-card"
                          : "border-border/50 bg-muted/30 opacity-50"
                    }`}
                  >
                    <div className={`flex size-7 items-center justify-center rounded-md ${tier.color}`}>
                      <span className="text-[10px] font-bold">L{tier.level}</span>
                    </div>
                    <span className="max-w-full truncate text-[10px] font-medium leading-tight text-muted-foreground">
                      {tier.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Quick Actions */}
          <Card className="rounded-2xl border-border/60 p-5">
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { label: "Tasks", icon: Briefcase, tab: "tasks", accent: "bg-primary/10 text-primary" },
                { label: "Earnings", icon: TrendingUp, tab: "earnings", accent: "bg-success/10 text-success" },
                { label: "Refer", icon: Users, tab: "referral", accent: "bg-warning/10 text-warning" },
                { label: "Ranks", icon: Trophy, tab: "leaderboard", accent: "bg-accent/15 text-accent-foreground" },
              ].map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.tab}
                    onClick={() => setActiveTab(action.tab)}
                    className="flex items-center gap-3 rounded-xl border border-border/60 bg-card px-3 py-3 text-left transition-all hover:border-primary/30 hover:shadow-sm"
                  >
                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${action.accent}`}>
                      <Icon className="size-4" strokeWidth={2.25} />
                    </span>
                    <span className="text-sm font-medium">{action.label}</span>
                  </button>
                );
              })}
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
