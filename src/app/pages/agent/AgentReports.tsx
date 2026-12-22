import { useState } from "react";
import { TrendingUp, Briefcase, CheckCircle, XCircle, Download, Calendar } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { useIsMobile } from "../../components/ui/use-mobile";
import { StatCard } from "../../components/StatCard";
import { StatCardSkeleton } from "../../components/LoadingSkeletons";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { buildCsv, downloadCsv } from "@/lib/csv";
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { toast } from "sonner";
import type { Submission } from "@/lib/models";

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
  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  const daysToShow = dateRange === "30d" ? 30 : 7;

  const performanceData = Array.from({ length: daysToShow }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (daysToShow - 1 - i));
    const dateStr = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const approvedForDay = approvedSubmissions.filter((submission) => toDateKey(submission.submittedAt) === dateStr);
    const spent = approvedForDay.reduce((sum, submission) => sum + submission.rewardUSD, 0);
    return { date: label, spent, completed: approvedForDay.length };
  });

  const typeCounts = agentTasks.reduce((acc, t) => {
    acc[t.type] = (acc[t.type] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const taskTypeData = agentTasks.length > 0
    ? Object.entries(typeCounts).map(([name, value]) => ({
      name: name.replace(/_/g, " "),
      value,
      color: "var(--primary)",
    }))
    : [{ name: "No tasks", value: 1, color: "var(--muted)" }];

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
    { status: "Approved", count: approvedCount, color: "var(--success)" },
    { status: "Pending", count: pendingCount, color: "var(--warning)" },
    { status: "Rejected", count: rejectedCount, color: "var(--destructive)" },
    { status: "Flagged", count: flaggedCount, color: "hsl(24 95% 53%)" },
  ];

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Agent"
        title="Agent Reports"
        description="Campaign estimates from tasks and submissions"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Date range"
              className="inline-flex h-9 items-center rounded-lg border bg-muted/50 p-1"
            >
              {(["7d", "30d"] as const).map((range) => {
                const active = dateRange === range;
                return (
                  <button
                    key={range}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleDateRange(range)}
                    className={`inline-flex h-full items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
                      active
                        ? "bg-card text-foreground shadow-sm dark:shadow-none"
                        : "text-muted-foreground hover:bg-background/50 hover:text-foreground"
                    }`}
                  >
                    <Calendar className="size-3.5" aria-hidden="true" />
                    {range === "7d" ? "7 Days" : "30 Days"}
                  </button>
                );
              })}
            </div>
            <Button variant="outline" size="default" className="h-9 gap-2" onClick={handleExport}>
              <Download className="size-4" aria-hidden="true" />Export
            </Button>
          </div>
        }
      />

      {showInitialLoading ? (
        <div className="space-y-6" role="status" aria-label="Loading agent reports">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <Card className="p-4" aria-hidden="true">
            <Skeleton className="mb-4 h-5 w-44" />
            <Skeleton className="h-[300px] w-full rounded-lg" />
          </Card>
          <div className="grid gap-6 lg:grid-cols-2" aria-hidden="true">
            <Card className="p-4">
              <Skeleton className="mb-4 h-5 w-36" />
              <Skeleton className="h-[250px] w-full rounded-lg" />
            </Card>
            <Card className="p-4">
              <Skeleton className="mb-4 h-5 w-36" />
              <Skeleton className="h-[250px] w-full rounded-lg" />
            </Card>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={TrendingUp} label="Approved Payouts" value={fmt(approvedPayoutsUSD)} iconColor="text-primary" iconBgColor="bg-primary/10" />
            <StatCard icon={Briefcase} label="Locked Unspent" value={fmt(lockedUnspentUSD)} iconColor="text-info" iconBgColor="bg-info/10" />
            <StatCard icon={CheckCircle} label="Approved" value={approvedCount.toString()} iconColor="text-success-text" iconBgColor="bg-success/10" />
            <StatCard icon={XCircle} label="Rejected" value={rejectedCount.toString()} iconColor="text-destructive-text" iconBgColor="bg-destructive/10" />
          </div>

          <Card className="p-4">
            <h2 className="mb-4 font-medium">Approved Payout Trend</h2>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={performanceData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--muted-foreground)" fontSize={12} />
                <Tooltip contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px" }} />
                <Legend />
                <Line key="line-spent" type="monotone" dataKey="spent" stroke="var(--primary)" strokeWidth={2} name="Approved payouts ($)" />
                <Line key="line-completed" type="monotone" dataKey="completed" stroke="var(--success)" strokeWidth={2} name="Approved submissions" />
              </LineChart>
            </ResponsiveContainer>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-4">
              <h2 className="mb-4 font-medium">Task Distribution</h2>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={taskTypeData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={isMobile ? false : ({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    outerRadius={80}
                    dataKey="value"
                  >
                    {taskTypeData.map((entry, index) => <Cell key={`ar-cell-type-${index}`} fill={entry.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px" }} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </Card>

            <Card className="p-4">
              <h2 className="mb-4 font-medium">Submission Status</h2>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={submissionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="status" stroke="var(--muted-foreground)" fontSize={12} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={12} />
                  <Tooltip contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px" }} />
                  <Bar key="bar-count" dataKey="count" name="Submissions" radius={[8, 8, 0, 0]}>
                    {submissionData.map((entry, index) => <Cell key={`ar-cell-sub-${index}`} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>
        </>
      )}
    </PageContainer>
  );
}
