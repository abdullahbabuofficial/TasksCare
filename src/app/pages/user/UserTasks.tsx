import { useMemo, useState, useEffect } from "react";
import { Search, Briefcase, Lock, CheckCircle, Clock } from "lucide-react";
import { TaskCard } from "../../components/TaskCard";
import { EmptyState } from "../../components/EmptyState";
import { Input } from "../../components/ui/input";
import { FilterDrawer, TaskFilters } from "../../components/FilterDrawer";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";

const defaultFilters: TaskFilters = {
  taskTypes: [],
  difficulty: "all",
  statuses: [],
  rewardRange: [0, 10],
};

const PILLS = [
  { id: "all", label: "All" },
  { id: "available", label: "Available" },
  { id: "in_progress", label: "In Progress" },
  { id: "completed", label: "Completed" },
] as const;

type PillId = (typeof PILLS)[number]["id"];

export function UserTasks() {
  const { currency, setActiveTab, setSelectedTaskId, tasks, user } = useApp();

  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<PillId>("all");
  const [filters, setFilters] = useState<TaskFilters>(defaultFilters);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const stats = useMemo(() => {
    const available = tasks.filter((t) => t.status === "available").length;
    const inProgress = tasks.filter(
      (t) => t.status === "in_progress" || t.status === "submitted",
    ).length;
    const completed = tasks.filter((t) => t.status === "approved").length;
    return { available, inProgress, completed };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTabFilter =
        activeFilter === "all" ||
        (activeFilter === "available" && task.status === "available") ||
        (activeFilter === "in_progress" && (task.status === "in_progress" || task.status === "submitted")) ||
        (activeFilter === "completed" && task.status === "approved");

      const matchesTaskType =
        filters.taskTypes.length === 0 || filters.taskTypes.includes(task.type);
      const matchesDifficulty =
        filters.difficulty === "all" || task.difficulty === filters.difficulty;
      const matchesStatus =
        filters.statuses.length === 0 || filters.statuses.includes(task.status);
      const matchesRewardRange =
        task.rewardUSD >= filters.rewardRange[0] && task.rewardUSD <= filters.rewardRange[1];

      return (
        matchesSearch &&
        matchesTabFilter &&
        matchesTaskType &&
        matchesDifficulty &&
        matchesStatus &&
        matchesRewardRange
      );
    });
  }, [tasks, searchQuery, activeFilter, filters]);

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

  return (
    <PageContainer variant="dashboard">
      {/* KPI strip is the visual top */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <KpiCard label="Available" value={stats.available.toString()} icon={Briefcase} accent="primary" />
        <KpiCard label="In Progress" value={stats.inProgress.toString()} icon={Clock} accent="warning" />
        <KpiCard label="Completed" value={stats.completed.toString()} icon={CheckCircle} accent="success" />
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search tasks..."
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

      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No tasks found"
          description="Adjust your search or filters"
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 lg:gap-4">
          {filteredTasks.map((task) => (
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
      )}
    </PageContainer>
  );
}
