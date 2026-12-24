import { useMemo, useState, useEffect } from "react";
import { Briefcase, Lock, CheckCircle, Clock, XCircle } from "lucide-react";
import { TaskCard } from "../../components/TaskCard";
import { EmptyState } from "../../components/EmptyState";
import { TaskCardSkeleton } from "../../components/LoadingSkeletons";
import { SearchInput } from "../../components/ui/filter-bar";
import { FilterChip, FilterChipGroup } from "../../components/ui/filter-chip";
import { FilterDrawer, TaskFilters } from "../../components/FilterDrawer";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { Card } from "../../components/ui/card";
import { StatusBadge } from "../../components/StatusBadge";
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
  const { currency, setActiveTab, setSelectedTaskId, tasks, submissions, user, isDataLoading, remoteDataEnabled } = useApp();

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
    () => submissions.filter((submission) => submission.userId === user.id),
    [submissions, user.id],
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
        <h1 className="sr-only">Tasks</h1>
        <EmptyState
          bordered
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
        <h1 className="sr-only">Tasks</h1>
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
  const hasFilters =
    Boolean(searchInput.trim()) ||
    filters.taskTypes.length > 0 ||
    filters.difficulty !== "all" ||
    filters.statuses.length > 0 ||
    filters.rewardRange[0] !== defaultFilters.rewardRange[0] ||
    filters.rewardRange[1] !== defaultFilters.rewardRange[1];

  const kpiStats = [
    { id: "available" as const, label: "Available", value: stats.available.toString(), icon: Briefcase, accent: "primary" as const },
    { id: "submitted" as const, label: "Submitted", value: stats.submitted.toString(), icon: Clock, accent: "warning" as const },
    { id: "approved" as const, label: "Approved", value: stats.approved.toString(), icon: CheckCircle, accent: "success" as const },
    { id: "rejected" as const, label: "Rejected", value: stats.rejected.toString(), icon: XCircle, accent: "destructive" as const },
  ];

  return (
    <PageContainer variant="dashboard">
      <h1 className="sr-only">Tasks</h1>
      <div className="hidden sm:grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {kpiStats.map((stat) => (
          <KpiCard
            key={stat.id}
            label={stat.label}
            value={stat.value}
            icon={stat.icon}
            accent={stat.accent}
            onClick={() => setActiveFilter(stat.id)}
            className={cn(
              activeFilter === stat.id && "border-primary/60 ring-2 ring-primary/15",
            )}
          />
        ))}
      </div>

      <div className="flex items-center gap-2">
        <SearchInput
          placeholder={showingAvailable ? "Search available tasks..." : "Search submitted tasks..."}
          value={searchInput}
          onValueChange={setSearchInput}
        />
        <FilterDrawer onApply={setFilters} initialFilters={filters} />
      </div>

      <FilterChipGroup label="Filter tasks by status" className="sm:hidden">
        {PILLS.map((p) => (
          <FilterChip
            key={p.id}
            active={activeFilter === p.id}
            label={p.label}
            count={stats[p.id]}
            onClick={() => setActiveFilter(p.id)}
          />
        ))}
      </FilterChipGroup>

      {!hasResults ? (
        <EmptyState
          bordered
          icon={showingAvailable ? Briefcase : Clock}
          title={showingAvailable ? "No available tasks" : "No submissions found"}
          description={
            hasFilters
              ? "No tasks match your current search or filter criteria."
              : showingAvailable
                ? "Open tasks with expired deadlines or no slots are hidden here."
                : "Your submitted, approved, and rejected proofs appear in these tabs."
          }
          actionLabel={hasFilters ? "Reset filters" : undefined}
          onAction={
            hasFilters
              ? () => {
                  setSearchInput("");
                  setSearchQuery("");
                  setFilters(defaultFilters);
                }
              : undefined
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
            const badgeStatus =
              submission.status === "flagged"
                ? "pending_review"
                : submission.status === "pending"
                  ? "submitted"
                  : submission.status;
            const reward =
              currency === "USD"
                ? submission.rewardUSD
                : convertCurrency(submission.rewardUSD, "USD", "BDT");

            return (
              <Card key={submission.id} className="gap-0 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="line-clamp-2 font-medium">{submission.taskTitle}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Submitted {submission.submittedAt}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold text-accent-text tabular-nums">
                    {formatCurrency(reward, currency)}
                  </p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <StatusBadge status={badgeStatus} />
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
