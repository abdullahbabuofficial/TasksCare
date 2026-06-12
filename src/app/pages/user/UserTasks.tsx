import { useMemo, useState, useEffect } from "react";
import { Search, Briefcase, Lock, CheckCircle, Clock, XCircle } from "lucide-react";
import { TaskCard } from "../../components/TaskCard";
import { EmptyState } from "../../components/EmptyState";
import { TaskCardSkeleton } from "../../components/LoadingSkeletons";
import { Input } from "../../components/ui/input";
import { FilterDrawer, TaskFilters } from "../../components/FilterDrawer";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { formatCurrency } from "../../components/CurrencyToggle";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { isTaskOpenForSubmission } from "@/lib/api/remoteData";
import { cn } from "@/lib/utils";

const defaultFilters: TaskFilters = {
  taskTypes: [],
  difficulty: "all",
  statuses: [],
  rewardRange: [0, 10],
};

const PILLS = [
  { id: "available", label: "Available" },
  { id: "submitted", label: "Submitted" },
  { id: "approved", label: "Approved" },
  { id: "rejected", label: "Rejected" },
] as const;

type PillId = (typeof PILLS)[number]["id"];

function isSubmittedStatus(status: string) {
  return status === "pending" || status === "flagged";
}

export function UserTasks() {
  const { currency, setActiveTab, setSelectedTaskId, tasks, submissions, user, isDemoMode, isDataLoading, remoteDataEnabled } = useApp();

  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<PillId>("available");
  const [filters, setFilters] = useState<TaskFilters>(defaultFilters);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const availableTasks = useMemo(
    () => tasks.filter(isTaskOpenForSubmission),
    [tasks],
  );

  const userSubmissions = useMemo(
    () =>
      submissions.filter((submission) =>
        // Real data must match this user; only demo rows (which may lack a userId) are permissive.
        submission.userId === user.id || (isDemoMode && !submission.userId),
      ),
    [submissions, user.id, isDemoMode],
  );

  const stats = useMemo(() => {
    const submitted = userSubmissions.filter((submission) => isSubmittedStatus(submission.status)).length;
    const approved = userSubmissions.filter((submission) => submission.status === "approved").length;
    const rejected = userSubmissions.filter((submission) => submission.status === "rejected").length;
    return {
      available: availableTasks.length,
      submitted,
      approved,
      rejected,
    };
  }, [availableTasks.length, userSubmissions]);

  const search = searchQuery.trim().toLowerCase();

  const filteredAvailableTasks = useMemo(() => {
    return availableTasks.filter((task) => {
      const matchesSearch = !search || task.title.toLowerCase().includes(search);
      const matchesTaskType =
        filters.taskTypes.length === 0 || filters.taskTypes.includes(task.type);
      const matchesDifficulty =
        filters.difficulty === "all" || task.difficulty === filters.difficulty;
      const matchesStatus =
        filters.statuses.length === 0 || filters.statuses.includes("available");
      const matchesRewardRange =
        task.rewardUSD >= filters.rewardRange[0] && task.rewardUSD <= filters.rewardRange[1];

      return (
        matchesSearch &&
        matchesTaskType &&
        matchesDifficulty &&
        matchesStatus &&
        matchesRewardRange
      );
    });
  }, [availableTasks, search, filters]);

  const filteredSubmissions = useMemo(() => {
    return userSubmissions.filter((submission) => {
      const matchesTab =
        (activeFilter === "submitted" && isSubmittedStatus(submission.status)) ||
        (activeFilter === "approved" && submission.status === "approved") ||
        (activeFilter === "rejected" && submission.status === "rejected");
      const matchesSearch = !search || submission.taskTitle.toLowerCase().includes(search);
      const matchesStatus =
        filters.statuses.length === 0 ||
        filters.statuses.includes(submission.status) ||
        (isSubmittedStatus(submission.status) &&
          (filters.statuses.includes("submitted") || filters.statuses.includes("in_progress")));
      const matchesRewardRange =
        submission.rewardUSD >= filters.rewardRange[0] &&
        submission.rewardUSD <= filters.rewardRange[1];

      return matchesTab && matchesSearch && matchesStatus && matchesRewardRange;
    });
  }, [activeFilter, filters, search, userSubmissions]);

  if (user.tasksDisabled) {
    return (
      <PageContainer variant="dashboard">
        <EmptyState
          icon={Lock}
          title="Tasks disabled"
          description={
            user.accessRestrictionNote ||
            "Your account cannot pick new tasks right now."
          }
        />
      </PageContainer>
    );
  }

  // Initial-load skeleton only (avoid flashing during background refreshes).
  if (remoteDataEnabled && isDataLoading && tasks.length === 0 && submissions.length === 0) {
    return (
      <PageContainer variant="dashboard">
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <TaskCardSkeleton key={i} />
          ))}
        </div>
      </PageContainer>
    );
  }

  const showingAvailable = activeFilter === "available";
  const hasResults = showingAvailable ? filteredAvailableTasks.length > 0 : filteredSubmissions.length > 0;

  return (
    <PageContainer variant="dashboard">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <KpiCard label="Available" value={stats.available.toString()} icon={Briefcase} accent="primary" />
        <KpiCard label="Submitted" value={stats.submitted.toString()} icon={Clock} accent="warning" />
        <KpiCard label="Approved" value={stats.approved.toString()} icon={CheckCircle} accent="success" />
        <KpiCard label="Rejected" value={stats.rejected.toString()} icon={XCircle} accent="destructive" />
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder={showingAvailable ? "Search available tasks..." : "Search submitted tasks..."}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9"
          />
        </div>
        <FilterDrawer onApply={setFilters} initialFilters={filters} />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {PILLS.map((p) => {
          const isActive = activeFilter === p.id;
          return (
            <button
              key={p.id}
              onClick={() => setActiveFilter(p.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                isActive
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border/60 bg-card text-muted-foreground hover:bg-muted/40",
              )}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {!hasResults ? (
        <EmptyState
          icon={showingAvailable ? Briefcase : Clock}
          title={showingAvailable ? "No available tasks" : "No submissions found"}
          description={
            showingAvailable
              ? "Open tasks with expired deadlines or no slots are hidden here."
              : "Your submitted, approved, and rejected proofs appear in these tabs."
          }
        />
      ) : showingAvailable ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4">
          {filteredAvailableTasks.map((task) => (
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
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4">
          {filteredSubmissions.map((submission) => {
            const statusClass =
              submission.status === "approved"
                ? "border-success/30 bg-success/10 text-success"
                : submission.status === "rejected"
                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                  : "border-warning/30 bg-warning/10 text-warning";
            const statusLabel =
              submission.status === "flagged"
                ? "Needs Review"
                : submission.status === "pending"
                  ? "Submitted"
                  : submission.status.charAt(0).toUpperCase() + submission.status.slice(1);
            const reward =
              currency === "USD"
                ? submission.rewardUSD
                : convertCurrency(submission.rewardUSD, "USD", "BDT");

            return (
              <Card key={submission.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="line-clamp-2 font-medium">{submission.taskTitle}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Submitted {submission.submittedAt}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-accent">
                    {formatCurrency(reward, currency)}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className={statusClass}>
                    {statusLabel}
                  </Badge>
                  {submission.rejectionReason && (
                    <span className="line-clamp-1 text-xs text-muted-foreground">
                      {submission.rejectionReason}
                    </span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
