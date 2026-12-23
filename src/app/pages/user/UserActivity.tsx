import { useMemo, useState } from "react";
import {
  CheckCircle,
  CheckCircle2,
  DollarSign,
  UserPlus,
  ArrowUpRight,
  Gift,
  Clock,
  Filter,
  Download,
  Calendar,
  Briefcase,
  Star,
  TrendingUp,
  Target,
  Award,
  Lock,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Progress } from "../../components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { Icon3D, type Icon3DVariant } from "../../components/ui/icon-3d";
import { EmptyState } from "../../components/EmptyState";
import { useApp } from "../../contexts/AppContext";
import { formatMoney } from "@/lib/money";
import { buildCsv, downloadCsv } from "@/lib/csv";
import { StatCardSkeleton } from "../../components/LoadingSkeletons";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type ActivityFilter = "all" | "tasks" | "referrals" | "financial";
type PeriodFilter = "7d" | "30d" | "all";

interface ActivityEntry {
  id: string;
  type:
    | "task_completed"
    | "task_submitted"
    | "commission"
    | "withdrawal"
    | "referral_joined"
    | "level_up"
    | "deposit";
  title: string;
  description: string;
  amount?: number;
  date: string;
  time: string;
  status: "approved" | "pending" | "completed" | "processing" | "rejected" | "cancelled";
  icon: LucideIcon;
  variant: Icon3DVariant;
}

const PERIOD_DAYS: Record<PeriodFilter, number | null> = { "7d": 7, "30d": 30, all: null };

export function UserActivity() {
  const { user, currency, transactions, referrals, isDataLoading, remoteDataEnabled, setActiveTab } = useApp();
  const [period, setPeriod] = useState<PeriodFilter>("30d");
  const [filterType, setFilterType] = useState<ActivityFilter>("all");

  const userTransactions = useMemo(
    () => transactions.filter((t) => t.userId === user.id),
    [transactions, user.id],
  );
  const userReferrals = useMemo(
    () => referrals.filter((r) => r.referrerId === user.id),
    [referrals, user.id],
  );

  const allActivity = useMemo<ActivityEntry[]>(() => {
    const txEntries: ActivityEntry[] = userTransactions.map((t) => ({
      id: t.id,
      type:
        t.type === "earning"
          ? t.status === "approved"
            ? "task_completed"
            : "task_submitted"
          : t.type === "commission"
            ? "commission"
            : t.type === "withdrawal"
              ? "withdrawal"
              : "deposit",
      title:
        t.type === "earning"
          ? t.status === "approved"
            ? "Task Completed"
            : "Task Submitted"
          : t.type === "commission"
            ? "Referral Commission"
            : t.type === "withdrawal"
              ? "Withdrawal Request"
              : "Deposit",
      description: t.description,
      amount: t.amountUSD,
      // ISO YYYY-MM-DD for reliable grouping/sorting/period filtering; time for display.
      date: t.createdAt.slice(0, 10),
      time: new Date(t.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      status: t.status as ActivityEntry["status"],
      icon:
        t.type === "earning"
          ? CheckCircle
          : t.type === "commission"
            ? Gift
            : t.type === "withdrawal"
              ? ArrowUpRight
              : DollarSign,
      variant:
        t.type === "earning"
          ? "success"
          : t.type === "commission"
            ? "accent"
            : t.type === "withdrawal"
              ? "warning"
              : "primary",
    }));

    const refEntries: ActivityEntry[] = userReferrals.map((r) => ({
      id: `ref-${r.id}`,
      type: "referral_joined",
      title: "New Referral Joined",
      description: `${r.userName} joined via your referral link`,
      date: r.joinedDate,
      time: "",
      status: "completed",
      icon: UserPlus,
      variant: "info",
    }));

    return [...txEntries, ...refEntries].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [userTransactions, userReferrals]);

  const periodCutoff = useMemo(() => {
    const days = PERIOD_DAYS[period];
    if (days == null) return null;
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString().slice(0, 10);
  }, [period]);

  const filtered = useMemo(() => {
    return allActivity.filter((entry) => {
      if (periodCutoff && entry.date < periodCutoff) return false;
      if (filterType === "tasks") return entry.type === "task_completed" || entry.type === "task_submitted";
      if (filterType === "referrals") return entry.type === "referral_joined" || entry.type === "commission";
      if (filterType === "financial") return entry.type === "withdrawal" || entry.type === "deposit";
      return true;
    });
  }, [allActivity, filterType, periodCutoff]);

  const fmt = (usd: number) => formatMoney(usd, currency);

  const tasksDoneCount = userTransactions.filter(
    (t) => t.type === "earning" && t.status === "approved",
  ).length;
  const totalEarned = userTransactions
    .filter((t) => t.status === "approved" && (t.type === "earning" || t.type === "commission"))
    .reduce((s, t) => s + t.amountUSD, 0);
  const totalWithdrawn = userTransactions
    .filter((t) => t.type === "withdrawal" && (t.status === "approved" || t.status === "completed"))
    .reduce((s, t) => s + t.amountUSD, 0);
  const commissionsEarned = userTransactions
    .filter((t) => t.type === "commission" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const withdrawalCount = userTransactions.filter((t) => t.type === "withdrawal").length;

  // Period-aware metrics
  const periodTasks = filtered.filter((e) => e.type === "task_completed").length;
  const periodEarned = filtered
    .filter((e) => (e.type === "task_completed" || e.type === "commission") && e.status === "approved")
    .reduce((s, e) => s + (e.amount ?? 0), 0);
  const periodDays = period === "7d" ? 7 : period === "30d" ? 30 : Math.max(1, allActivity.length > 0 ? Math.ceil((Date.now() - new Date(allActivity[allActivity.length - 1].date).getTime()) / 86400000) : 30);
  const avgDaily = periodEarned / periodDays;

  const getStatusColor = (status: string) => {
    switch (status) {
      case "approved":
      case "completed":
        return "border-success/30 bg-success/10 text-success-text";
      case "pending":
        return "border-warning/30 bg-warning/10 text-warning-text";
      case "processing":
        return "border-info/30 bg-info/10 text-info";
      case "rejected":
        return "border-destructive/30 bg-destructive/10 text-destructive-text";
      default:
        return "border-border/60 bg-muted text-muted-foreground";
    }
  };

  const groupedByDate: Record<string, ActivityEntry[]> = {};
  filtered.forEach((entry) => {
    if (!groupedByDate[entry.date]) groupedByDate[entry.date] = [];
    groupedByDate[entry.date].push(entry);
  });
  const sortedDates = Object.keys(groupedByDate).sort(
    (a, b) => new Date(b).getTime() - new Date(a).getTime(),
  );

  const formatDate = (dateStr: string) => {
    const today = new Date().toISOString().split("T")[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
    if (dateStr === today) return "Today";
    if (dateStr === yesterday) return "Yesterday";
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  const handleExport = () => {
    if (allActivity.length === 0) {
      toast.info("No activity to export.");
      return;
    }
    const csv = buildCsv(
      ["Date", "Type", "Description", "Amount", "Status"],
      allActivity.map((e) => [e.date, e.type, e.description, e.amount ?? "", e.status]),
    );
    downloadCsv(`activity_${new Date().toISOString().split("T")[0]}.csv`, csv);
    toast.success("Activity exported successfully");
  };

  const hasActiveFilters = filterType !== "all" || period !== "30d";

  const milestones: Array<{
    label: string;
    category: string;
    detail: string;
    progress: number;
    achieved: boolean;
    icon: LucideIcon;
    variant: Icon3DVariant;
    cardClass: string;
    chipClass: string;
    barClass: string;
  }> = [
    {
      label: "First Task Completed",
      category: "Tasks",
      detail: `${Math.min(tasksDoneCount, 1)} / 1 task`,
      progress: Math.min(100, (tasksDoneCount / 1) * 100),
      achieved: tasksDoneCount >= 1,
      icon: Target,
      variant: "primary",
      cardClass:
        "border-primary/25 bg-gradient-to-br from-primary/[0.08] via-card to-card hover:border-primary/45 dark:border-primary/30 dark:from-primary/[0.15]",
      chipClass: "bg-primary/12 text-primary ring-1 ring-primary/20",
      barClass: "bg-primary/15 [&>div]:bg-primary",
    },
    {
      label: "5 Tasks Completed",
      category: "Streak",
      detail: `${Math.min(tasksDoneCount, 5)} / 5 tasks`,
      progress: Math.min(100, (tasksDoneCount / 5) * 100),
      achieved: tasksDoneCount >= 5,
      icon: Star,
      variant: "violet",
      cardClass:
        "border-violet-500/25 bg-gradient-to-br from-violet-500/[0.08] via-card to-card hover:border-violet-500/45 dark:border-violet-400/30 dark:from-violet-500/[0.15]",
      chipClass:
        "bg-violet-500/12 text-violet-700 ring-1 ring-violet-500/20 dark:bg-violet-400/20 dark:text-violet-300 dark:ring-violet-400/30",
      barClass: "bg-violet-500/15 [&>div]:bg-violet-600 dark:[&>div]:bg-violet-400",
    },
    {
      label: "First Referral",
      category: "Referral",
      detail: `${Math.min(userReferrals.length, 1)} / 1 friend`,
      progress: Math.min(100, (userReferrals.length / 1) * 100),
      achieved: userReferrals.length >= 1,
      icon: UserPlus,
      variant: "rose",
      cardClass:
        "border-pink-500/25 bg-gradient-to-br from-pink-500/[0.08] via-card to-card hover:border-pink-500/45 dark:border-pink-400/30 dark:from-pink-500/[0.15]",
      chipClass:
        "bg-pink-500/12 text-pink-700 ring-1 ring-pink-500/20 dark:bg-pink-400/20 dark:text-pink-300 dark:ring-pink-400/30",
      barClass: "bg-pink-500/15 [&>div]:bg-pink-600 dark:[&>div]:bg-pink-400",
    },
    {
      label: "First Withdrawal",
      category: "Payout",
      detail: `${Math.min(withdrawalCount, 1)} / 1 payout`,
      progress: Math.min(100, (withdrawalCount / 1) * 100),
      achieved: withdrawalCount >= 1,
      icon: ArrowUpRight,
      variant: "warning",
      cardClass:
        "border-orange-500/25 bg-gradient-to-br from-orange-500/[0.08] via-card to-card hover:border-orange-500/45 dark:border-orange-400/30 dark:from-orange-500/[0.15]",
      chipClass:
        "bg-orange-500/12 text-orange-700 ring-1 ring-orange-500/20 dark:bg-orange-400/20 dark:text-orange-300 dark:ring-orange-400/30",
      barClass: "bg-orange-500/15 [&>div]:bg-orange-600 dark:[&>div]:bg-orange-400",
    },
    {
      label: "10 Tasks Completed",
      category: "Mastery",
      detail: `${Math.min(tasksDoneCount, 10)} / 10 tasks`,
      progress: Math.min(100, (tasksDoneCount / 10) * 100),
      achieved: tasksDoneCount >= 10,
      icon: Award,
      variant: "accent",
      cardClass:
        "border-amber-500/30 bg-gradient-to-br from-amber-400/[0.12] via-card to-card hover:border-amber-500/50 dark:border-amber-400/30 dark:from-amber-400/[0.14]",
      chipClass:
        "bg-amber-400/20 text-amber-800 ring-1 ring-amber-500/25 dark:bg-amber-300/20 dark:text-amber-200 dark:ring-amber-300/30",
      barClass: "bg-amber-500/18 [&>div]:bg-amber-500 dark:[&>div]:bg-amber-400",
    },
    {
      label: "$10 Total Earned",
      category: "Earnings",
      detail: `${fmt(Math.min(totalEarned, 10))} / ${fmt(10)}`,
      progress: Math.min(100, (totalEarned / 10) * 100),
      achieved: totalEarned >= 10,
      icon: DollarSign,
      variant: "success",
      cardClass:
        "border-success/25 bg-gradient-to-br from-success/[0.08] via-card to-card hover:border-success/45 dark:border-emerald-400/30 dark:from-emerald-500/[0.15]",
      chipClass: "bg-success/12 text-success-text ring-1 ring-success/20",
      barClass: "bg-success/15 [&>div]:bg-success",
    },
  ];
  const unlockedCount = milestones.filter((m) => m.achieved).length;

  // Initial-load skeleton only (don't flash during background refreshes).
  if (remoteDataEnabled && isDataLoading && transactions.length === 0 && referrals.length === 0) {
    return (
      <PageContainer variant="dashboard">
        <h1 className="sr-only">Activity</h1>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-14 w-full animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      <h1 className="sr-only">Activity</h1>
      {/* All-time KPI strip is the visual top */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <KpiCard label="Tasks" value={tasksDoneCount.toString()} icon={Briefcase} accent="primary" />
        <KpiCard label="Earned" value={fmt(totalEarned)} icon={TrendingUp} accent="success" />
        <KpiCard label="Commission" value={fmt(commissionsEarned)} icon={Gift} accent="accent" />
        <KpiCard label="Withdrawn" value={fmt(totalWithdrawn)} icon={ArrowUpRight} accent="warning" />
      </div>

      {/* Filters Row */}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <Select value={period} onValueChange={(v) => setPeriod(v as PeriodFilter)}>
          <SelectTrigger aria-label="Filter by time period" className="h-11 w-full text-xs sm:h-9 sm:w-36 sm:flex-none">
            <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7d">7 days</SelectItem>
            <SelectItem value="30d">30 days</SelectItem>
            <SelectItem value="all">All time</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filterType} onValueChange={(v) => setFilterType(v as ActivityFilter)}>
          <SelectTrigger aria-label="Filter by activity type" className="h-11 w-full text-xs sm:h-9 sm:w-36 sm:flex-none">
            <Filter className="size-3.5 shrink-0" aria-hidden="true" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="tasks">Tasks</SelectItem>
            <SelectItem value="referrals">Referrals</SelectItem>
            <SelectItem value="financial">Financial</SelectItem>
          </SelectContent>
        </Select>

        <Button
          variant="outline"
          size="sm"
          className="col-span-2 h-11 w-full gap-1.5 px-3 sm:col-span-1 sm:ml-auto sm:h-9 sm:w-auto sm:shrink-0"
          onClick={handleExport}
          aria-label="Export activity CSV"
        >
          <Download className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Export</span>
        </Button>
      </div>

      {/* Period-derived insights */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <KpiCard
          label="Period tasks"
          value={periodTasks.toString()}
          icon={Briefcase}
          accent="primary"
        />
        <KpiCard
          label="Avg / day"
          value={fmt(avgDaily)}
          icon={TrendingUp}
          accent="success"
        />
        <div className="col-span-2 sm:col-span-1">
          <KpiCard
            label="Level"
            value={`Lv ${user.level ?? 1}`}
            icon={Star}
            accent="accent"
          />
        </div>
      </div>

      {/* Timeline */}
      {filtered.length === 0 ? (
        <Card className="gap-0 rounded-2xl border-border/70 bg-gradient-to-b from-card to-muted/25 p-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-white/[0.08] dark:from-card dark:to-white/[0.015]">
          <EmptyState
            icon={Clock}
            compact
            title={hasActiveFilters ? "No matching activity" : "No activity yet"}
            description={
              hasActiveFilters
                ? "Try widening your date range or clearing the type filter to see earlier history."
                : "Completed tasks, referral bonuses, and payouts will appear here in real time."
            }
            actionLabel={hasActiveFilters ? "Reset filters" : "Browse tasks"}
            onAction={() => {
              if (hasActiveFilters) {
                setPeriod("all");
                setFilterType("all");
              } else {
                setActiveTab("tasks");
              }
            }}
            secondaryAction={
              !hasActiveFilters
                ? { label: "Invite friends", onClick: () => setActiveTab("referral") }
                : undefined
            }
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {sortedDates.map((date) => (
            <div key={date}>
              <div className="mb-3 flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="rounded-full border border-border/70 bg-card px-3 py-0.5 text-xs font-medium text-muted-foreground shadow-xs">
                  {formatDate(date)}
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <div className="space-y-2.5">
                {groupedByDate[date].map((entry, idx) => (
                  <Card
                    key={`${entry.id}-${idx}`}
                    className="flex-row items-start gap-3 rounded-xl border-border/70 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-[border-color,box-shadow] hover:border-border hover:shadow-sm"
                  >
                    <Icon3D icon={entry.icon} variant={entry.variant} size="md" />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold">{entry.title}</p>
                            <Badge
                              variant="outline"
                              className={cn("py-0 text-[11px] capitalize", getStatusColor(entry.status))}
                            >
                              {entry.status}
                            </Badge>
                          </div>
                          <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                            {entry.description}
                          </p>
                          {entry.time && (
                            <p className="mt-1 text-[11px] text-muted-foreground tabular-nums">{entry.time}</p>
                          )}
                        </div>
                        {entry.amount !== undefined && (
                          <p
                            className={cn(
                              "shrink-0 text-sm font-semibold tabular-nums",
                              entry.type === "withdrawal" ? "text-warning-text" : "text-success-text",
                            )}
                          >
                            {entry.type === "withdrawal" ? "-" : "+"}
                            {fmt(entry.amount)}
                          </p>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Milestones */}
      <section className="space-y-3" aria-labelledby="milestones-heading">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Icon3D icon={Award} variant="accent" size="xs" />
            <h2 id="milestones-heading" className="text-base font-semibold tracking-tight">
              Milestones
            </h2>
          </div>
          <Badge
            variant="outline"
            className={cn(
              "rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums",
              unlockedCount === milestones.length
                ? "border-success/35 bg-success/10 text-success-text"
                : "border-border/70 bg-card text-muted-foreground",
            )}
          >
            {unlockedCount} / {milestones.length} unlocked
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {milestones.map((m) => (
            <Card
              key={m.label}
              className={cn(
                "group flex-row items-center gap-3.5 rounded-2xl border p-4 shadow-[0_2px_8px_-3px_rgba(15,23,42,0.06)] transition-[transform,border-color,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-md",
                m.cardClass,
              )}
            >
              <Icon3D
                icon={m.icon}
                variant={m.variant}
                size="lg"
                interactive
                className="size-11 rounded-[14px]"
                iconClassName="size-5"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-px text-[11px] font-semibold leading-tight",
                        m.chipClass,
                      )}
                    >
                      {m.category}
                    </span>
                    <p className="mt-1 truncate text-sm font-semibold leading-tight text-foreground">
                      {m.label}
                    </p>
                  </div>
                  {m.achieved ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success-text" aria-label="Unlocked" />
                  ) : (
                    <Lock className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/70" aria-label="Locked" />
                  )}
                </div>
                <Progress
                  value={m.progress}
                  className={cn("h-1.5", m.barClass)}
                />
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-muted-foreground tabular-nums">{m.detail}</span>
                  <span
                    className={cn(
                      "shrink-0 font-semibold tabular-nums",
                      m.achieved ? "text-success-text" : "text-foreground/75",
                    )}
                  >
                    {m.achieved ? "Done" : `${Math.round(m.progress)}%`}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </PageContainer>
  );
}
