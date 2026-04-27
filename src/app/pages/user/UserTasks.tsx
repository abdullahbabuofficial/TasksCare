import { useState, useEffect } from "react";
import { Search, Briefcase } from "lucide-react";
import { TaskCard } from "../../components/TaskCard";
import { EmptyState } from "../../components/EmptyState";
import { Input } from "../../components/ui/input";
import { FilterDrawer, TaskFilters } from "../../components/FilterDrawer";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { useApp } from "../../contexts/AppContext";
import { mockTasks, convertCurrency } from "../../lib/mockData";
import { listTasksRemote, useSupabaseRemoteData } from "@/lib/api/remoteData";
import type { Task } from "../../lib/mockData";

const defaultFilters: TaskFilters = {
  taskTypes: [],
  difficulty: "all",
  statuses: [],
  rewardRange: [0, 10],
};

export function UserTasks() {
  const { currency, setActiveTab, setSelectedTaskId } = useApp();

  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [filters, setFilters] = useState<TaskFilters>(defaultFilters);
  const [taskSource, setTaskSource] = useState<Task[]>(mockTasks);

  useEffect(() => {
    if (!useSupabaseRemoteData) {
      return;
    }
    void listTasksRemote().then((tasks) => {
      if (tasks !== null) {
        setTaskSource(tasks);
      }
    });
  }, []);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const filteredTasks = taskSource.filter((task) => {
    const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesTabFilter =
      activeFilter === "all" ||
      (activeFilter === "available" && task.status === "available") ||
      (activeFilter === "completed" && task.status === "approved");

    const matchesTaskType =
      filters.taskTypes.length === 0 || filters.taskTypes.includes(task.type);

    const matchesDifficulty =
      filters.difficulty === "all" || task.difficulty === filters.difficulty;

    const matchesStatus =
      filters.statuses.length === 0 || filters.statuses.includes(task.status);

    const matchesRewardRange =
      task.rewardUSD >= filters.rewardRange[0] && task.rewardUSD <= filters.rewardRange[1];

    return matchesSearch && matchesTabFilter && matchesTaskType && matchesDifficulty && matchesStatus && matchesRewardRange;
  });

  return (
    <div className="space-y-4 pb-20 md:pb-6">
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

      <Tabs value={activeFilter} onValueChange={setActiveFilter}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="available">Available</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
        </TabsList>

        <TabsContent value={activeFilter} className="mt-4 space-y-3">
          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No tasks found"
              description="Try adjusting your search or filter criteria"
            />
          ) : (
            filteredTasks.map((task) => (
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
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}