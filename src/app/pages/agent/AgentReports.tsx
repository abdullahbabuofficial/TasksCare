import { useState } from "react";
import { TrendingUp, Briefcase, CheckCircle, XCircle, Download, Calendar } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { useIsMobile } from "../../components/ui/use-mobile";
import { ChartTooltip } from "@/app/components/ui/chart-tooltip";
import { EmptyState } from "../../components/EmptyState";
import { StatCard } from "../../components/StatCard";
import { StatCardSkeleton } from "../../components/LoadingSkeletons";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { buildCsv, downloadCsv } from "@/lib/csv";
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { toast } from "sonner";
import type { Submission } from "@/lib/models";

const CHART_SERIES_PALETTE = [
  { color: "var(--chart-1)", dotClass: "bg-chart-1" },
  { color: "var(--chart-2)", dotClass: "bg-chart-2" },
  { color: "var(--chart-3)", dotClass: "bg-chart-3" },
  { color: "var(--chart-4)", dotClass: "bg-chart-4" },
  { color: "var(--chart-5)", dotClass: "bg-chart-5" },
  { color: "var(--info)", dotClass: "bg-info" },
  { color: "var(--warning)", dotClass: "bg-warning" },
  { color: "var(--destructive)", dotClass: "bg-destructive" },
] as const;

function formatCompactTick(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${+(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${+(value / 1_000).toFixed(1)}k`;
  return `${value}`;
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

function toDateKey(value: string | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function buildAgentReportCsv(
  approvedSubmissions: Pick<Submission, "submittedAt" | "taskTitle" | "rewardUSD" | "status">[],
) {
  return buildCsv(
    ["Submitted At", "Task", "Approved Payout USD", "Status"],
    approvedSubmissions.map((submission) => [
      submission.submittedAt,
      submission.taskTitle,
      submission.rewardUSD,
      submission.status,
    ]),
  );
}

export function AgentReports() {
  const { currency, user, tasks, submissions, remoteDataEnabled, isDataLoading } = useApp();
  const isMobile = useIsMobile();
  const [dateRange, setDateRange] = useState("7d");

  const agentTasks = tasks.filter((task) => task.createdBy === user.id);
  const agentTaskIds = new Set(agentTasks.map((task) => task.id));
  const agentSubmissions = submissions.filter((submission) => agentTaskIds.has(submission.taskId));
  const showInitialLoading =
    remoteDataEnabled &&
    isDataLoading &&
    agentTasks.length === 0 &&
    agentSubmissions.length === 0;
  const approvedSubmissions = agentSubmissions.filter((submission) => submission.status === "approved");
  const pendingCount = agentSubmissions.filter((submission) => submission.status === "pending").length;
  const rejectedCount = agentSubmissions.filter((submission) => submission.status === "rejected").length;
  const flaggedCount = agentSubmissions.filter((submission) => submission.status === "flagged").length;

  const lockedUnspentUSD = agentTasks
    .filter(isTaskHoldingUnspentBudget)
    .reduce((sum, task) => sum + task.rewardUSD * task.slotsAvailable, 0);
  const approvedPayoutsUSD = approvedSubmissions.reduce((sum, submission) => sum + submission.rewardUSD, 0);
  const approvedCount = approvedSubmissions.length;
  const currencyPrefix = currency === "USD" ? "$" : "৳";
  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  const daysToShow = dateRange === "30d" ? 30 : 7;

  const performanceData = Array.from({ length: daysToShow }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (daysToShow - 1 - i));
    const dateStr = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const approvedForDay = approvedSubmissions.filter((submission) => toDateKey(submission.submittedAt) === dateStr);
    const spentUSD = approvedForDay.reduce((sum, submission) => sum + submission.rewardUSD, 0);
    const spent =
      currency === "USD"
        ? Number(spentUSD.toFixed(2))
        : Math.round(convertCurrency(spentUSD, "USD", "BDT"));
    return { date: label, spent, completed: approvedForDay.length };
  });

  const typeCounts = agentTasks.reduce((acc, t) => {
    acc[t.type] = (acc[t.type] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const totalTaskCount = agentTasks.length;
  const taskTypeData =
    totalTaskCount > 0
      ? Object.entries(typeCounts)
          .sort(([, a], [, b]) => b - a)
          .map(([name, value], index) => {
            const swatch = CHART_SERIES_PALETTE[index % CHART_SERIES_PALETTE.length];
            return {
              name: name.replace(/_/g, " "),
              value,
              percent: Math.round((value / totalTaskCount) * 100),
              color: swatch.color,
              dotClass: swatch.dotClass,
            };
          })
      : [];

  const handleDateRange = (range: string) => {
    setDateRange(range);
    toast.info(`Date range changed to ${range === "7d" ? "Last 7 days" : "Last 30 days"}`);
  };

  const handleExport = () => {
    try {
      const csv = buildAgentReportCsv(approvedSubmissions);
      downloadCsv(`agent_report_${new Date().toISOString().split("T")[0]}.csv`, csv);
      toast.success("Report exported successfully");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to export report");
    }
  };

  const submissionData = [
    { status: "Approved", count: approvedCount, color: "var(--chart-2)" },
    { status: "Pending", count: pendingCount, color: "var(--chart-3)" },
    { status: "Rejected", count: rejectedCount, color: "var(--destructive)" },
    { status: "Flagged", count: flaggedCount, color: "var(--chart-4)" },
  ];

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        icon={TrendingUp}
        title="Agent Reports"
        description="Campaign estimates from tasks and submissions"
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label="Date range"
              className="grid h-9 w-full grid-cols-2 items-center rounded-lg border bg-muted/50 p-0.5 [@media(pointer:coarse)]:min-h-11 sm:inline-flex sm:w-auto"
            >
              {(["7d", "30d"] as const).map((range) => {
                const active = dateRange === range;
                return (
                  <button
                    key={range}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleDateRange(range)}
                    className={`inline-flex h-full min-h-0 cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:text-sm ${
                      active
                        ? "bg-card text-foreground shadow-sm dark:shadow-none"
                        : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
                    }`}
                  >
                    <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                    {range === "7d" ? "7 Days" : "30 Days"}
                  </button>
                );
              })}
            </div>
            <Button variant="outline" size="default" className="w-full gap-2 sm:w-auto" onClick={handleExport}>
              <Download className="size-4" aria-hidden="true" />
              Export
            </Button>
          </div>
        }
      />

      {showInitialLoading ? (
        <div className="space-y-4 sm:space-y-6" role="status" aria-label="Loading agent reports">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <Card className="gap-0 p-4 sm:p-6" aria-hidden="true">
            <Skeleton className="mb-4 h-5 w-44" />
            <Skeleton className="h-[260px] w-full rounded-lg sm:h-[300px]" />
          </Card>
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-6" aria-hidden="true">
            <Card className="gap-0 p-4 sm:p-6">
              <Skeleton className="mb-4 h-5 w-36" />
              <Skeleton className="h-[240px] w-full rounded-lg" />
            </Card>
            <Card className="gap-0 p-4 sm:p-6">
              <Skeleton className="mb-4 h-5 w-36" />
              <Skeleton className="h-[240px] w-full rounded-lg" />
            </Card>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatCard icon={TrendingUp} label="Approved Payouts" value={fmt(approvedPayoutsUSD)} iconColor="text-primary" iconBgColor="bg-primary/10" />
            <StatCard icon={Briefcase} label="Locked Unspent" value={fmt(lockedUnspentUSD)} iconColor="text-info" iconBgColor="bg-info/10" />
            <StatCard icon={CheckCircle} label="Approved" value={approvedCount.toString()} iconColor="text-success-text" iconBgColor="bg-success/10" />
            <StatCard icon={XCircle} label="Rejected" value={rejectedCount.toString()} iconColor="text-destructive-text" iconBgColor="bg-destructive/10" />
          </div>

          <Card className="gap-0 p-4 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
              <h2 className="text-base font-semibold sm:text-lg">Approved Payout Trend</h2>
              <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-chart-1" />
                  Approved payouts ({currencyPrefix})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-chart-2" />
                  Approved submissions
                </span>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={isMobile ? 250 : 300}>
              <LineChart data={performanceData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} minTickGap={16} />
                <YAxis
                  yAxisId="left"
                  width={48}
                  tickFormatter={(value: number) => `${currencyPrefix}${formatCompactTick(value)}`}
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  width={36}
                  allowDecimals={false}
                  tickFormatter={formatCompactTick}
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                />
                <Tooltip
                  content={
                    <ChartTooltip
                      valueFormatter={(val, name) =>
                        name.toLowerCase().includes("payout")
                          ? `${currencyPrefix}${val.toLocaleString(undefined, {
                              minimumFractionDigits: currency === "USD" ? 2 : 0,
                              maximumFractionDigits: currency === "USD" ? 2 : 0,
                            })}`
                          : val.toLocaleString()
                      }
                    />
                  }
                />
                <Line
                  key="line-spent"
                  yAxisId="left"
                  type="monotone"
                  dataKey="spent"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  isAnimationActive={false}
                  name={`Approved payouts (${currencyPrefix})`}
                />
                <Line
                  key="line-completed"
                  yAxisId="right"
                  type="monotone"
                  dataKey="completed"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  isAnimationActive={false}
                  name="Approved submissions"
                />
              </LineChart>
            </ResponsiveContainer>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
            <Card className="gap-0 p-4 sm:p-6">
              <h2 className="mb-3 text-base font-semibold sm:mb-4 sm:text-lg">Task Distribution</h2>
              {totalTaskCount === 0 ? (
                <EmptyState
                  compact
                  icon={Briefcase}
                  title="No tasks yet"
                  description="Create tasks to see category distribution."
                />
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
                      <Pie
                        data={taskTypeData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={isMobile ? false : ({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                        outerRadius={76}
                        dataKey="value"
                        isAnimationActive={false}
                      >
                        {taskTypeData.map((entry, index) => (
                          <Cell key={`ar-cell-type-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        content={
                          <ChartTooltip
                            valueFormatter={(val) => `${val.toLocaleString()} ${val === 1 ? "task" : "tasks"}`}
                          />
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <ul
                    aria-label="Task distribution breakdown"
                    className="mt-3 grid grid-cols-1 gap-2 border-t border-border/60 pt-3 sm:grid-cols-2"
                  >
                    {taskTypeData.map((entry) => (
                      <li
                        key={entry.name}
                        className="flex min-w-0 items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className={`size-2.5 shrink-0 rounded-full ${entry.dotClass}`}
                          />
                          <span className="truncate font-medium capitalize text-foreground">
                            {entry.name}
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">
                          {entry.value} ({entry.percent}%)
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>

            <Card className="gap-0 p-4 sm:p-6">
              <h2 className="mb-3 text-base font-semibold sm:mb-4 sm:text-lg">Submission Status</h2>
              {agentSubmissions.length === 0 ? (
                <EmptyState
                  compact
                  icon={CheckCircle}
                  title="No submissions yet"
                  description="Submission outcomes will appear here once workers submit proofs."
                />
              ) : (
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={submissionData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="status" stroke="var(--muted-foreground)" fontSize={11} />
                    <YAxis
                      width={36}
                      allowDecimals={false}
                      tickFormatter={formatCompactTick}
                      stroke="var(--muted-foreground)"
                      fontSize={11}
                    />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar
                      key="bar-count"
                      dataKey="count"
                      name="Submissions"
                      radius={[8, 8, 0, 0]}
                      isAnimationActive={false}
                    >
                      {submissionData.map((entry, index) => (
                        <Cell key={`ar-cell-sub-${index}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </Card>
          </div>
        </>
      )}
    </PageContainer>
  );
}
