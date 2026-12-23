import { useState, useEffect } from "react";
import { Briefcase, Plus, Pause, Play, Edit, Archive, Eye, Save, DollarSign, Users, Clock, Filter, MoreVertical } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Progress } from "../../components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../components/ui/dropdown-menu";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { FilterBar, SearchInput } from "../../components/ui/filter-bar";
import { EmptyState } from "../../components/EmptyState";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { TaskCardSkeleton } from "../../components/LoadingSkeletons";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import type { Task } from "@/lib/models";
import { toast } from "sonner";
import { updateTaskStatusRemote, archiveTaskRemote, editTaskRemote } from "@/lib/api/mutationApi";

export function AgentTaskList() {
  const {
    currency,
    setActiveTab,
    user,
    tasks,
    remoteDataEnabled,
    isDataLoading,
    refreshTasks,
    refreshProfile,
  } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeDialog, setActiveDialog] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [showFilter, setShowFilter] = useState(false);
  const [editForm, setEditForm] = useState({
    title: "", description: "", rewardUSD: "",
  });
  const [localTasks, setLocalTasks] = useState<Task[]>(tasks);

  useEffect(() => { setLocalTasks(tasks); }, [tasks]);

  const agentTasks = localTasks.filter((t) => {
    const isOwn = t.createdBy === user.id;
    const matchesSearch = searchQuery ? t.title.toLowerCase().includes(searchQuery.toLowerCase()) : true;
    const matchesStatus = statusFilter === "all" || t.status === statusFilter;
    return isOwn && matchesSearch && matchesStatus;
  });
  const allAgentTasks = localTasks.filter((t) => t.createdBy === user.id);
  const showInitialLoading = remoteDataEnabled && isDataLoading && allAgentTasks.length === 0;

  const handlePauseResume = async (task: Task) => {
    const newStatus = task.status === "paused" ? "available" : "paused";
    try {
      await updateTaskStatusRemote(task.id, newStatus);
      setLocalTasks((prev) => prev.map((t) => t.id === task.id ? { ...t, status: newStatus } : t));
      void refreshTasks();
      toast.success(newStatus === "paused" ? "Task paused" : "Task resumed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    try {
      await archiveTaskRemote(archiveTarget);
      setLocalTasks((prev) =>
        prev.map((t) => (t.id === archiveTarget ? { ...t, status: "expired" } : t)),
      );
      void refreshTasks();
      void refreshProfile();
      toast.success("Task archived and unused slots refunded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setArchiveTarget(null);
    }
  };

  const handleViewDetails = (taskId: string) => {
    const task = allAgentTasks.find((t) => t.id === taskId);
    if (task) { setSelectedTask(task); setActiveDialog("view"); }
  };

  const handleEditTask = (taskId: string) => {
    const task = allAgentTasks.find((t) => t.id === taskId);
    if (task) {
      setSelectedTask(task);
      setEditForm({
        title: task.title,
        description: task.description,
        rewardUSD: task.rewardUSD.toString(),
      });
      setActiveDialog("edit");
    }
  };

  const handleSaveEdit = async () => {
    if (!editForm.title.trim() || !editForm.description.trim()) {
      toast.error("Please fill all editable fields");
      return;
    }
    if (!selectedTask) return;
    try {
      const updated = await editTaskRemote(selectedTask.id, {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
      });
      setLocalTasks((prev) => prev.map((t) => t.id === updated.id ? updated : t));
      void refreshTasks();
      toast.success("Task updated successfully");
      setActiveDialog(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    }
  };

  const statusFilterLabels: Record<string, string> = {
    all: "All",
    available: "Active",
    paused: "Paused",
    approved: "Completed",
  };
  const activeTasks = allAgentTasks.filter((t) => t.status === "available");
  const pausedTasks = allAgentTasks.filter((t) => t.status === "paused");
  const completedTasks = allAgentTasks.filter((t) => t.status === "approved");

  const TaskRow = ({ task }: { task: Task }) => {
    const completionRate = task.totalSlots > 0 ? ((task.totalSlots - task.slotsAvailable) / task.totalSlots) * 100 : 0;
    return (
      <Card className="gap-0 p-3.5 sm:p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-medium break-words">{task.title}</h2>
              <Badge
                variant="outline"
                className={
                  task.status === "available"
                    ? "border-success/20 bg-success/10 capitalize text-success-text"
                    : task.status === "paused" || task.status === "expired"
                      ? "bg-muted capitalize text-muted-foreground"
                      : "border-primary/20 bg-primary/10 capitalize text-primary"
                }
              >
                {task.status.replace(/_/g, " ")}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground capitalize">{task.type.replace(/_/g, " ")}</p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="-mr-1.5 -mt-1 shrink-0"
                aria-label={`Options for ${task.title}`}
              >
                <MoreVertical className="size-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleViewDetails(task.id)}>
                <Eye className="mr-2 size-4" aria-hidden="true" />
                View Details
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleEditTask(task.id)}>
                <Edit className="mr-2 size-4" aria-hidden="true" />
                Edit Task
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handlePauseResume(task)}>
                {task.status === "paused" ? (
                  <>
                    <Play className="mr-2 size-4" aria-hidden="true" />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause className="mr-2 size-4" aria-hidden="true" />
                    Pause
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive-text focus:text-destructive-text"
                onClick={() => setArchiveTarget(task.id)}
              >
                <Archive className="mr-2 size-4" aria-hidden="true" />
                Archive task &amp; refund unused slots
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="mt-3.5 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Completion</span>
            <span className="font-medium tabular-nums">{completionRate.toFixed(0)}%</span>
          </div>
          <Progress value={completionRate} />
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs tabular-nums text-muted-foreground">
            <span>{task.totalSlots - task.slotsAvailable} / {task.totalSlots} completed</span>
            <span>{currency === "USD" ? `$${(task.rewardUSD * task.totalSlots).toFixed(2)}` : `৳${convertCurrency(task.rewardUSD * task.totalSlots, "USD", "BDT").toFixed(0)}`} budget</span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge variant="outline" className="border-accent/30 bg-accent/10 tabular-nums text-accent-text">
            {currency === "USD" ? `$${task.rewardUSD.toFixed(2)}` : `৳${convertCurrency(task.rewardUSD, "USD", "BDT").toFixed(0)}`} per task
          </Badge>
          <Badge variant="outline" className="capitalize">{task.difficulty}</Badge>
          <Badge variant="outline" className="tabular-nums">{task.timeLeft} left</Badge>
        </div>
      </Card>
    );
  };

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        title="My Tasks"
        description="Manage, monitor, and edit your campaigns"
        icon={Briefcase}
        action={
          <Button className="w-full gap-2 sm:w-auto" onClick={() => setActiveTab("create-task")}>
            <Plus className="size-4" aria-hidden="true" />
            Create Task
          </Button>
        }
      />

      <FilterBar>
        <SearchInput
          value={searchQuery}
          onValueChange={setSearchQuery}
          placeholder="Search tasks..."
        />
        {/* ✅ FIX #30: Filter button */}
        <Button
          variant="outline"
          className="w-full gap-2 sm:w-auto"
          onClick={() => setShowFilter(true)}
        >
          <Filter className="size-4" aria-hidden="true" />
          <span>{statusFilter === "all" ? "Filter" : `Filter: ${statusFilterLabels[statusFilter] ?? statusFilter}`}</span>
        </Button>
      </FilterBar>

      <Tabs defaultValue="all">
        <TabsList variant="scrollable">
          <TabsTrigger value="all">All ({allAgentTasks.length})</TabsTrigger>
          <TabsTrigger value="active">Active ({activeTasks.length})</TabsTrigger>
          <TabsTrigger value="paused">Paused ({pausedTasks.length})</TabsTrigger>
          <TabsTrigger value="completed">Completed ({completedTasks.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="mt-4 space-y-3">
          {showInitialLoading ? (
            <div className="space-y-3" role="status" aria-label="Loading tasks">
              <TaskCardSkeleton />
              <TaskCardSkeleton />
              <TaskCardSkeleton />
            </div>
          ) : agentTasks.length === 0 ? (
            allAgentTasks.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No tasks yet"
                description="You haven't created any task campaigns yet."
                actionLabel="Create Task"
                onAction={() => setActiveTab("create-task")}
              />
            ) : (
              <EmptyState
                compact
                icon={Filter}
                title="No matching tasks"
                description="No tasks match your current search or status filter."
                actionLabel="Clear Filters"
                onAction={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                }}
              />
            )
          ) : agentTasks.map((task) => <TaskRow key={task.id} task={task} />)}
        </TabsContent>

        <TabsContent value="active" className="mt-4 space-y-3">
          {showInitialLoading ? (
            <div className="space-y-3" role="status" aria-label="Loading active tasks">
              <TaskCardSkeleton />
              <TaskCardSkeleton />
            </div>
          ) : activeTasks.length === 0 ? (
            <EmptyState
              compact
              icon={Play}
              title="No active tasks"
              description="Tasks currently open for workers will appear here."
            />
          ) : activeTasks.map((task) => <TaskRow key={task.id} task={task} />)}
        </TabsContent>

        <TabsContent value="paused" className="mt-4 space-y-3">
          {showInitialLoading ? (
            <div className="space-y-3" role="status" aria-label="Loading paused tasks">
              <TaskCardSkeleton />
            </div>
          ) : pausedTasks.length === 0 ? (
            <EmptyState
              compact
              icon={Pause}
              title="No paused tasks"
              description="Tasks you pause temporarily will appear here."
            />
          ) : pausedTasks.map((task) => <TaskRow key={task.id} task={task} />)}
        </TabsContent>

        <TabsContent value="completed" className="mt-4 space-y-3">
          {showInitialLoading ? (
            <div className="space-y-3" role="status" aria-label="Loading completed tasks">
              <TaskCardSkeleton />
            </div>
          ) : completedTasks.length === 0 ? (
            <EmptyState
              compact
              icon={Briefcase}
              title="No completed tasks"
              description="Completed campaigns will appear here once finished."
            />
          ) : completedTasks.map((task) => <TaskRow key={task.id} task={task} />)}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => { if (!open) setArchiveTarget(null); }}
        title="Archive task & refund unused slots?"
        description="This will close the task so no new workers can claim slots and refund the budget for all unused slots back to your wallet. Existing submissions remain reviewable. This cannot be undone."
        confirmLabel="Archive & Refund"
        onConfirm={handleConfirmArchive}
      />

      {/* ✅ FIX #30: Filter Dialog */}
      <Dialog open={showFilter} onOpenChange={setShowFilter}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Filter Tasks</DialogTitle>
            <DialogDescription>Filter your tasks by status</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="filter-status">Task Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger id="filter-status" className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="available">Active</SelectItem>
                  <SelectItem value="paused">Paused</SelectItem>
                  <SelectItem value="approved">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setStatusFilter("all"); setShowFilter(false); }}>Reset</Button>
            <Button onClick={() => setShowFilter(false)}>Apply</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Dialog */}
      <Dialog open={activeDialog === "view"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Task Details</DialogTitle>
            <DialogDescription>View complete task information and progress</DialogDescription>
          </DialogHeader>
          {selectedTask && (
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold">{selectedTask.title}</h3>
                <p className="text-sm text-muted-foreground capitalize">{selectedTask.type.replace(/_/g, " ")}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground"><DollarSign className="size-4" aria-hidden="true" /><p className="text-xs">Reward per completion</p></div>
                  <p className="mt-1 font-semibold tabular-nums">{currency === "USD" ? `$${selectedTask.rewardUSD.toFixed(2)}` : `৳${convertCurrency(selectedTask.rewardUSD, "USD", "BDT").toFixed(0)}`}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground"><Users className="size-4" aria-hidden="true" /><p className="text-xs">Slots</p></div>
                  <p className="mt-1 font-semibold tabular-nums">{selectedTask.totalSlots - selectedTask.slotsAvailable} / {selectedTask.totalSlots} completed</p>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground"><Clock className="size-4" aria-hidden="true" /><p className="text-xs">Time remaining</p></div>
                  <p className="mt-1 font-semibold tabular-nums">{selectedTask.timeLeft}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground mb-1">Difficulty</p>
                  <p className="font-semibold capitalize">{selectedTask.difficulty}</p>
                </div>
              </div>
              <div><Label>Description</Label><p className="mt-2 text-sm text-muted-foreground">{selectedTask.description}</p></div>
              <div>
                <Label>Progress</Label>
                <div className="mt-2 space-y-2">
                  <Progress value={selectedTask.totalSlots > 0 ? ((selectedTask.totalSlots - selectedTask.slotsAvailable) / selectedTask.totalSlots) * 100 : 0} />
                  <div className="flex justify-between text-xs tabular-nums text-muted-foreground">
                    <span>{(selectedTask.totalSlots > 0 ? ((selectedTask.totalSlots - selectedTask.slotsAvailable) / selectedTask.totalSlots) * 100 : 0).toFixed(0)}% complete</span>
                    <span>Total: {currency === "USD" ? `$${(selectedTask.rewardUSD * selectedTask.totalSlots).toFixed(2)}` : `৳${convertCurrency(selectedTask.rewardUSD * selectedTask.totalSlots, "USD", "BDT").toFixed(0)}`}</span>
                  </div>
                </div>
              </div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setActiveDialog(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={activeDialog === "edit"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Task</DialogTitle>
            <DialogDescription>Update task information and settings</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-title">Task Title</Label>
              <Input id="edit-title" value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} className="mt-2" />
            </div>
            <div>
              <Label htmlFor="edit-description">Description</Label>
              <Textarea id="edit-description" value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} className="mt-2" rows={4} />
            </div>
            <div>
              <Label htmlFor="edit-reward">Reward per Slot (USD)</Label>
              <Input
                id="edit-reward"
                type="number"
                value={editForm.rewardUSD}
                readOnly
                disabled
                aria-describedby="edit-reward-help"
                className="mt-2 tabular-nums"
              />
            </div>
            <div
              id="edit-reward-help"
              className="rounded-lg bg-warning/10 p-3 text-sm text-warning-text"
            >
              Reward per slot, slot count, and difficulty are locked after budget escrow and cannot be changed.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>Cancel</Button>
            <Button onClick={handleSaveEdit}><Save className="mr-1 size-3.5" aria-hidden="true" />Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
