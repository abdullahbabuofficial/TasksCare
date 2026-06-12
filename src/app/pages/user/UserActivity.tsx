import { useMemo, useState } from "react";
import {
  CheckCircle,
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
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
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
  iconBg: string;
  iconColor: string;
}

const PERIOD_DAYS: Record<PeriodFilter, number | null> = { "7d": 7, "30d": 30, all: null };

export function UserActivity() {
  const { user, currency, transactions, referrals, isDataLoading, remoteDataEnabled } = useApp();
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
      iconBg:
        t.type === "earning"
          ? "bg-success/10"
          : t.type === "commission"
            ? "bg-accent/15"
            : t.type === "withdrawal"
              ? "bg-warning/10"
              : "bg-primary/10",
      iconColor:
        t.type === "earning"
          ? "text-success"
          : t.type === "commission"
            ? "text-accent-foreground"
            : t.type === "withdrawal"
              ? "text-warning"
              : "text-primary",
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
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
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
        return "bg-success/10 text-success";
      case "pending":
        return "bg-warning/10 text-warning";
      case "processing":
        return "bg-info/10 text-info";
      case "rejected":
        return "bg-destructive/10 text-destructive";
      default:
        return "bg-muted text-muted-foreground";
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

  const milestones = [
    { label: "First Task Completed", achieved: tasksDoneCount >= 1, icon: Target },
    { label: "5 Tasks Completed", achieved: tasksDoneCount >= 5, icon: Star },
    { label: "First Referral", achieved: userReferrals.length >= 1, icon: UserPlus },
    { label: "First Withdrawal", achieved: userTransactions.some((t) => t.type === "withdrawal"), icon: ArrowUpRight },
    { label: "10 Tasks Completed", achieved: tasksDoneCount >= 10, icon: Award },
    { label: "$10 Total Earned", achieved: totalEarned >= 10, icon: DollarSign },
  ];

  // Initial-load skeleton only (don't flash during background refreshes).
  if (remoteDataEnabled && isDataLoading && transactions.length === 0 && referrals.length === 0) {
    return (
      <PageContainer variant="dashboard">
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
      {/* All-time KPI strip is the visual top */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <KpiCard label="Tasks" value={tasksDoneCount.toString()} icon={Briefcase} accent="primary" />
        <KpiCard label="Earned" value={fmt(totalEarned)} icon={TrendingUp} accent="success" />
        <KpiCard label="Commission" value={fmt(commissionsEarned)} icon={Gift} accent="accent" />
        <KpiCard label="Withdrawn" value={fmt(totalWithdrawn)} icon={ArrowUpRight} accent="warning" />
      </div>

      {/* Filters Row */}
      <div className="flex items-center gap-2">
        <Select value={period} onValueChange={(v) => setPeriod(v as PeriodFilter)}>
          <SelectTrigger className="h-9 w-32 text-xs">
            <Calendar className="mr-1.5 size-3.5" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7d">7 days</SelectItem>
            <SelectItem value="30d">30 days</SelectItem>
            <SelectItem value="all">All time</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filterType} onValueChange={(v) => setFilterType(v as ActivityFilter)}>
          <SelectTrigger className="h-9 w-32 text-xs">
            <Filter className="mr-1.5 size-3.5" />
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
          size="icon"
          className="ml-auto size-9 shrink-0"
          onClick={handleExport}
          aria-label="Export"
          title="Export"
        >
          <Download className="size-3.5" />
        </Button>
      </div>

      {/* Period-derived insights */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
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
        <KpiCard
          label="Level"
          value={`Lv ${user.level ?? 1}`}
          icon={Star}
          accent="accent"
        />
      </div>

      {/* Timeline */}
      {filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <Clock className="mx-auto size-12 text-muted-foreground/60" />
          <p className="mt-4 text-sm font-medium text-muted-foreground">No activity</p>
        </Card>
      ) : (
        <div className="space-y-5">
          {sortedDates.map((date) => (
            <div key={date}>
              <div className="mb-3 flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="rounded-full border border-border/60 bg-card px-3 py-0.5 text-xs font-medium text-muted-foreground">
                  {formatDate(date)}
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>

              <div className="space-y-2.5">
                {groupedByDate[date].map((entry, idx) => {
                  const Icon = entry.icon;
                  return (
                    <Card key={`${entry.id}-${idx}`} className="rounded-xl border-border/60 p-4">
                      <div className="flex items-start gap-3">
                        <div
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-lg",
                            entry.iconBg,
                          )}
                        >
                          <Icon className={cn("size-4", entry.iconColor)} strokeWidth={2.25} />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-medium">{entry.title}</p>
                                <Badge
                                  variant="outline"
                                  className={cn("py-0 text-[10px] capitalize", getStatusColor(entry.status))}
                                >
                                  {entry.status}
                                </Badge>
                              </div>
                              <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                                {entry.description}
                              </p>
                              {entry.time && (
                                <p className="mt-1 text-[11px] text-muted-foreground">{entry.time}</p>
                              )}
                            </div>
                            {entry.amount !== undefined && (
                              <p
                                className={cn(
                                  "shrink-0 text-sm font-semibold tabular-nums",
                                  entry.type === "withdrawal" ? "text-warning" : "text-success",
                                )}
                              >
                                {entry.type === "withdrawal" ? "-" : "+"}
                                {fmt(entry.amount)}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Milestones — visual grid only */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {milestones.map((m) => {
          const Icon = m.icon;
          return (
            <Card
              key={m.label}
              className={cn(
                "flex items-center gap-3 rounded-xl border-border/60 p-4 transition-colors",
                m.achieved ? "border-success/30 bg-success/5" : "opacity-60",
              )}
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg",
                  m.achieved ? "bg-success/15 text-success" : "bg-muted text-muted-foreground",
                )}
              >
                <Icon className="size-4" strokeWidth={2.25} />
              </span>
              <p className={cn("flex-1 text-xs font-medium leading-tight", !m.achieved && "text-muted-foreground")}>
                {m.label}
              </p>
              {m.achieved ? (
                <CheckCircle className="size-4 shrink-0 text-success" />
              ) : (
                <Clock className="size-4 shrink-0 text-muted-foreground" />
              )}
            </Card>
          );
        })}
      </div>
    </PageContainer>
  );
}
