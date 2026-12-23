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
import { EmptyState } from "../../components/EmptyState";
import { Button } from "../../components/ui/button";
import { Progress } from "../../components/ui/progress";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListSurface, ListRow } from "../../components/ui/list-row";
import { Icon3D, type Icon3DVariant } from "../../components/ui/icon-3d";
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

  const quickActionsCard = (
    <Card className="h-full gap-3 rounded-2xl border-border/70 p-4 sm:p-5 dark:border-white/[0.09]">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        Quick Actions
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        {([
          {
            label: "Tasks",
            hint: "Open jobs",
            icon: Briefcase,
            tab: "tasks",
            variant: "primary" as Icon3DVariant,
            hover: "hover:border-primary/40",
          },
          {
            label: "Earnings",
            hint: "Payouts",
            icon: TrendingUp,
            tab: "earnings",
            variant: "success" as Icon3DVariant,
            hover: "hover:border-success/40",
          },
          {
            label: "Refer",
            hint: "Bonuses",
            icon: Users,
            tab: "referral",
            variant: "warning" as Icon3DVariant,
            hover: "hover:border-warning/40",
          },
          {
            label: "Ranks",
            hint: "Top list",
            icon: Trophy,
            tab: "leaderboard",
            variant: "accent" as Icon3DVariant,
            hover: "hover:border-accent/40",
          },
        ]).map((action) => (
          <button
            key={action.tab}
            type="button"
            onClick={() => setActiveTab(action.tab)}
            className={`group flex min-h-11 min-w-0 cursor-pointer touch-manipulation items-center gap-2 rounded-xl border border-border/80 bg-gradient-to-b from-card to-muted/40 p-2.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[transform,border-color,background-color,box-shadow] duration-150 hover:shadow-md active:scale-[0.98] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:gap-2.5 sm:p-3 dark:border-white/[0.09] dark:from-white/[0.06] dark:to-white/[0.02] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.07)] dark:hover:from-white/[0.09] dark:hover:to-white/[0.03] ${action.hover}`}
          >
            <Icon3D
              icon={action.icon}
              variant={action.variant}
              size="sm"
              interactive
              className="sm:size-9 sm:rounded-xl"
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold leading-tight text-foreground">
                {action.label}
              </span>
              <span className="mt-0.5 hidden truncate text-[11px] leading-tight text-muted-foreground sm:block">
                {action.hint}
              </span>
            </span>
            <ChevronRight
              className="hidden size-3.5 shrink-0 text-muted-foreground/50 transition-[transform,color] duration-150 group-hover:translate-x-0.5 group-hover:text-foreground min-[360px]:block"
              aria-hidden="true"
            />
          </button>
        ))}
      </div>
    </Card>
  );

  // Initial-load skeleton only (don't flash during background refreshes that keep data).
  if (remoteDataEnabled && isDataLoading && tasks.length === 0 && transactions.length === 0) {
    return (
      <PageContainer variant="dashboard">
        <h1 className="sr-only">Dashboard</h1>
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
      <h1 className="sr-only">Dashboard</h1>
      {/* Hero row: WalletCard is the visual top, no text band */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        <div className="md:col-span-2 lg:col-span-2">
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

        <Card className="flex flex-col justify-between gap-0 rounded-2xl border-border/70 p-4 sm:p-6 dark:border-white/[0.09]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Icon3D
                icon={Target}
                variant={dailyGoalDone ? "success" : "primary"}
                size="lg"
                className="size-11 rounded-[14px]"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight">Daily Goal</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Tasks today</p>
              </div>
            </div>
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warning/10 px-2.5 py-1 text-warning-text ring-1 ring-warning/20"
              title={`${userStreak} day streak`}
            >
              <Flame className="size-3.5" aria-hidden="true" />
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
            variant="outline"
            className="mt-4 h-10 w-full rounded-lg"
            onClick={() => setActiveTab("tasks")}
          >
            <Briefcase className="size-4" aria-hidden="true" />
            Browse Tasks
            <ArrowRight className="ml-auto size-4" aria-hidden="true" />
          </Button>
        </Card>

        {/* Quick Actions paired with Daily Goal on tablet so all 4 KPIs stay above the fold */}
        <div className="lg:hidden">{quickActionsCard}</div>
      </div>

      {/* KPI strip — pure visual, no headline */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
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
          hint="Awaiting review"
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
          hint="Commission"
        />
      </div>

      {/* Main grid (3 / 2 split on desktop) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5 lg:gap-6">
        {/* Left column — Tasks + Activity */}
        <div className="space-y-4 md:space-y-6 lg:col-span-3">
          {/* Available Tasks */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Icon3D icon={Briefcase} variant="primary" size="xs" />
              <h2 className="text-base font-semibold">Tasks</h2>
              <Badge variant="outline" className="border-border/60 px-1.5 py-0 text-[11px] tabular-nums">
                {availableTasks.length}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-8 gap-1 rounded-full px-3 text-xs font-medium text-primary hover:bg-primary/10 hover:text-primary"
                onClick={() => setActiveTab("tasks")}
              >
                All
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
            {recentAvailableTasks.length > 0 ? (
              <ListSurface>
                {recentAvailableTasks.map((task) => (
                  <ListRow
                    key={task.id}
                    accent="primary"
                    iconNode={
                      <Icon3D
                        icon={Briefcase}
                        variant="primary"
                        size="md"
                        interactive
                      />
                    }
                    title={task.title}
                    subtitle={
                      <span className="capitalize">
                        {TASK_TYPE_LABELS[task.type] ?? task.type.replace(/_/g, " ")} · {task.difficulty}
                      </span>
                    }
                    trailing={
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-1 text-xs font-semibold text-accent-text">
                        <Zap className="size-3 fill-accent text-accent-text" />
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
              <EmptyState
                compact
                bordered
                icon={Briefcase}
                title="No open tasks right now"
                description="Fresh earning tasks will show up here as soon as new campaigns launch."
              />
            )}
          </div>

          {/* Recent Activity */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Icon3D icon={Sparkles} variant="accent" size="xs" />
              <h2 className="text-base font-semibold">Activity</h2>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-8 gap-1 rounded-full px-3 text-xs font-medium text-primary hover:bg-primary/10 hover:text-primary"
                onClick={() => setActiveTab("wallet")}
              >
                All
                <ArrowRight className="size-3.5" aria-hidden="true" />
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
                              positive ? "text-success-text" : "text-foreground"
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
              <EmptyState
                compact
                bordered
                icon={Sparkles}
                title="No transactions yet"
                description="Complete a task to see your earnings and payout activity here."
                actionLabel="Browse Tasks"
                onAction={() => setActiveTab("tasks")}
              />
            )}
          </div>
        </div>

        {/* Right column — Featured + Level Progress */}
        <div className="space-y-4 md:space-y-6 lg:col-span-2">
          {/* Featured Task */}
          {featuredTask && (
            <Card
              role="button"
              tabIndex={0}
              className="cursor-pointer gap-0 overflow-hidden rounded-2xl border-border/70 p-0 transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:border-white/[0.09]"
              onClick={() => {
                setSelectedTaskId(featuredTask.id);
                setActiveTab("task-details");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedTaskId(featuredTask.id);
                  setActiveTab("task-details");
                }
              }}
            >
              <div className="flex items-center gap-2 border-b border-border/60 bg-gradient-to-r from-accent/15 via-card to-card px-4 py-2.5 sm:px-5">
                <Icon3D icon={Zap} variant="accent" size="xs" iconClassName="fill-current" />
                <p className="text-xs font-semibold uppercase tracking-wider">Top Reward</p>
              </div>
              <div className="flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{featuredTask.title}</p>
                  <p className="mt-1 text-xs capitalize text-muted-foreground">
                    {TASK_TYPE_LABELS[featuredTask.type] ?? featuredTask.type.replace(/_/g, " ")} · {featuredTask.difficulty}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold tabular-nums text-success-text">
                    {fmt(featuredTask.rewardUSD)}
                  </p>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </div>
            </Card>
          )}

          {/* Level Progress */}
          <Card className="gap-0 space-y-4 rounded-2xl border-border/70 p-4 sm:p-5 dark:border-white/[0.09]">
            <div className="flex items-center gap-3">
              <div className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${levelData.current.color}`}>
                <Crown className="size-5 icon-3d-glyph" strokeWidth={2.15} aria-hidden="true" />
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
                <Badge variant="outline" className="border-success/40 bg-success/10 text-[11px] font-semibold text-success-text">
                  {levelData.current.bonus}
                </Badge>
              ) : null}
            </div>

            <Progress value={levelData.progress} className="h-2" />

            <div className="grid grid-cols-3 gap-2">
              {getLevelTiers().map((tier) => {
                const isUnlocked = completedTasks >= tier.minTasks;
                const isCurrent = tier.level === levelData.current.level;
                return (
                  <div
                    key={tier.level}
                    className={`flex min-w-0 flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-[border-color,background-color,box-shadow] ${
                      isCurrent
                        ? "border-primary/60 bg-primary/10 shadow-[0_0_0_1px_color-mix(in_srgb,var(--primary)_20%,transparent)]"
                        : isUnlocked
                          ? "border-border/70 bg-card dark:border-white/[0.09]"
                          : "border-border/60 bg-muted/25 grayscale-[0.5] opacity-55 dark:border-white/[0.07] dark:bg-white/[0.02]"
                    }`}
                  >
                    <div className={`flex size-8 items-center justify-center rounded-[10px] ${tier.color}`}>
                      <span className="text-[11px] font-bold tabular-nums">L{tier.level}</span>
                    </div>
                    <span className="max-w-full truncate text-[11px] font-medium leading-tight text-foreground/85">
                      {tier.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Quick Actions (desktop right column) */}
          <div className="hidden lg:block">{quickActionsCard}</div>
        </div>
      </div>
    </PageContainer>
  );
}
