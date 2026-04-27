import { useState, useEffect } from "react";
import { Search, Plus, Pause, Play, Edit, Trash, Eye, Save, DollarSign, Users, Clock, Filter } from "lucide-react";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../components/ui/dropdown-menu";
import { MoreVertical } from "lucide-react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import type { Task } from "@/lib/models";
import { toast } from "sonner";
import { updateTaskStatusRemote, deleteTaskRemote, editTaskRemote } from "@/lib/api/mutationApi";

export function AgentTaskList() {
  // ✅ FIX #42: Destructure user for agent filter
  const { currency, setActiveTab, user, tasks } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeDialog, setActiveDialog] = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [showFilter, setShowFilter] = useState(false);
  const [editForm, setEditForm] = useState({
    title: "", description: "", rewardUSD: "", totalSlots: "",
    difficulty: "easy" as "easy" | "medium" | "hard",
  });
  const [localTasks, setLocalTasks] = useState<Task[]>(tasks);

  useEffect(() => { setLocalTasks(tasks); }, [tasks]);

  // ✅ FIX #4: Filter by agent's own tasks + search + status
  const agentTasks = localTasks.filter((t) => {
    const isOwn = t.createdBy === user.id;
    const matchesSearch = searchQuery ? t.title.toLowerCase().includes(searchQuery.toLowerCase()) : true;
    const matchesStatus = statusFilter === "all" || t.status === statusFilter;
    return isOwn && matchesSearch && matchesStatus;
  });
  const allAgentTasks = localTasks.filter((t) => t.createdBy === user.id);

  const handlePauseResume = async (task: Task) => {
    const newStatus = task.status === "paused" ? "available" : "paused";
    try {
      await updateTaskStatusRemote(task.id, newStatus);
      setLocalTasks((prev) => prev.map((t) => t.id === task.id ? { ...t, status: newStatus } : t));
      toast.success(newStatus === "paused" ? "Task paused" : "Task resumed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteTaskRemote(deleteTarget);
      setLocalTasks((prev) => prev.filter((t) => t.id !== deleteTarget));
      toast.success("Task deleted successfully");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setDeleteTarget(null);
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
      setEditForm({ title: task.title, description: task.description, rewardUSD: task.rewardUSD.toString(), totalSlots: task.totalSlots.toString(), difficulty: task.difficulty });
      setActiveDialog("edit");
    }
  };

  const handleSaveEdit = async () => {
    if (!editForm.title || !editForm.description || !editForm.rewardUSD || !editForm.totalSlots) {
      toast.error("Please fill all fields"); return;
    }
    if (!selectedTask) return;
    try {
      const updated = await editTaskRemote(selectedTask.id, {
        title: editForm.title,
        description: editForm.description,
        reward_usd: parseFloat(editForm.rewardUSD),
        slots_available: parseInt(editForm.totalSlots),
      });
      setLocalTasks((prev) => prev.map((t) => t.id === updated.id ? updated : t));
      toast.success("Task updated successfully");
      setActiveDialog(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    }
  };

  const TaskRow = ({ task }: { task: Task }) => {
    const completionRate = ((task.totalSlots - task.slotsAvailable) / task.totalSlots) * 100;
    return (
      <Card className="p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-medium">{task.title}</h3>
              <Badge variant="outline" className={task.status === "available" ? "bg-success/10 text-success" : task.status === "paused" ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}>
                {task.status}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground capitalize">{task.type.replace(/_/g, " ")}</p>
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Completion</span>
                <span className="font-medium">{completionRate.toFixed(0)}%</span>
              </div>
              <Progress value={completionRate} />
              <div className="flex flex-col gap-1 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>{task.totalSlots - task.slotsAvailable} / {task.totalSlots} completed</span>
                <span>{currency === "USD" ? `$${(task.rewardUSD * task.totalSlots).toFixed(2)}` : `৳${convertCurrency(task.rewardUSD * task.totalSlots, "USD", "BDT").toFixed(0)}`} budget</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="outline" className="bg-accent/10 text-accent">
                {currency === "USD" ? `$${task.rewardUSD.toFixed(2)}` : `৳${convertCurrency(task.rewardUSD, "USD", "BDT").toFixed(0)}`} per task
              </Badge>
              <Badge variant="outline" className="capitalize">{task.difficulty}</Badge>
              <Badge variant="outline">{task.timeLeft} left</Badge>
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Task options"><MoreVertical className="size-4" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {/* ✅ FIX #14: Proper onClick handlers on all dropdown items */}
              <DropdownMenuItem onClick={() => handleViewDetails(task.id)}><Eye className="mr-2 size-4" />View Details</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleEditTask(task.id)}><Edit className="mr-2 size-4" />Edit Task</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handlePauseResume(task)}>
                {task.status === "paused" ? <><Play className="mr-2 size-4" />Resume</> : <><Pause className="mr-2 size-4" />Pause</>}
              </DropdownMenuItem>
              <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(task.id)}><Trash className="mr-2 size-4" />Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-4 pb-20 md:pb-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search tasks..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
        </div>
        {/* ✅ FIX #30: Filter button */}
        <Button variant="outline" size="icon" className="w-full sm:w-10" onClick={() => setShowFilter(true)} aria-label="Filter"><Filter className="size-4" /></Button>
        <Button className="w-full gap-2 sm:w-auto" onClick={() => setActiveTab("create-task")}><Plus className="size-4" /><span className="hidden sm:inline">Create Task</span><span className="sm:hidden">Create</span></Button>
      </div>

      <Tabs defaultValue="all">
        <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/50 p-1 lg:grid lg:grid-cols-4">
          <TabsTrigger value="all" className="whitespace-nowrap">All ({allAgentTasks.length})</TabsTrigger>
          <TabsTrigger value="active" className="whitespace-nowrap">Active ({allAgentTasks.filter(t => t.status === "available").length})</TabsTrigger>
          <TabsTrigger value="paused" className="whitespace-nowrap">Paused ({allAgentTasks.filter(t => t.status === "paused").length})</TabsTrigger>
          <TabsTrigger value="completed" className="whitespace-nowrap">Completed ({allAgentTasks.filter(t => t.status === "approved").length})</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="mt-4 space-y-3">
          {agentTasks.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {allAgentTasks.length === 0 ? "You haven't created any tasks yet" : "No tasks match your search"}
            </p>
          ) : agentTasks.map((task) => <TaskRow key={task.id} task={task} />)}
        </TabsContent>

        <TabsContent value="active" className="mt-4 space-y-3">
          {allAgentTasks.filter(t => t.status === "available").length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No active tasks</p>
          ) : allAgentTasks.filter(t => t.status === "available").map((task) => <TaskRow key={task.id} task={task} />)}
        </TabsContent>

        <TabsContent value="paused" className="mt-4 space-y-3">
          {allAgentTasks.filter(t => t.status === "paused").length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No paused tasks</p>
          ) : allAgentTasks.filter(t => t.status === "paused").map((task) => <TaskRow key={task.id} task={task} />)}
        </TabsContent>

        <TabsContent value="completed" className="mt-4 space-y-3">
          {allAgentTasks.filter(t => t.status === "approved").length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No completed tasks</p>
          ) : allAgentTasks.filter(t => t.status === "approved").map((task) => <TaskRow key={task.id} task={task} />)}
        </TabsContent>
      </Tabs>

      {/* ✅ FIX #12: AlertDialog for delete */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title="Delete Task?"
        description="This will permanently delete the task and notify all users currently working on it. Unused budget will be returned to your wallet. This cannot be undone."
        confirmLabel="Delete Task"
        onConfirm={handleConfirmDelete}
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
              <Label>Task Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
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
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Task Details</DialogTitle>
            <DialogDescription>View complete task information and progress</DialogDescription>
          </DialogHeader>
          {selectedTask && (
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold">{selectedTask.title}</h3>
                <p className="text-sm text-muted-foreground capitalize">{selectedTask.type.replace("_", " ")}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground"><DollarSign className="size-4" /><p className="text-xs">Reward per completion</p></div>
                  <p className="mt-1 font-semibold">{currency === "USD" ? `$${selectedTask.rewardUSD.toFixed(2)}` : `৳${convertCurrency(selectedTask.rewardUSD, "USD", "BDT").toFixed(0)}`}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground"><Users className="size-4" /><p className="text-xs">Slots</p></div>
                  <p className="mt-1 font-semibold">{selectedTask.totalSlots - selectedTask.slotsAvailable} / {selectedTask.totalSlots} completed</p>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground"><Clock className="size-4" /><p className="text-xs">Time remaining</p></div>
                  <p className="mt-1 font-semibold">{selectedTask.timeLeft}</p>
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
                  <Progress value={((selectedTask.totalSlots - selectedTask.slotsAvailable) / selectedTask.totalSlots) * 100} />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>{(((selectedTask.totalSlots - selectedTask.slotsAvailable) / selectedTask.totalSlots) * 100).toFixed(0)}% complete</span>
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
        <DialogContent className="max-w-2xl">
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
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="edit-reward">Reward (USD)</Label>
                <Input id="edit-reward" type="number" step="0.01" value={editForm.rewardUSD} onChange={(e) => setEditForm({ ...editForm, rewardUSD: e.target.value })} className="mt-2" />
              </div>
              <div>
                <Label htmlFor="edit-slots">Total Slots</Label>
                <Input id="edit-slots" type="number" value={editForm.totalSlots} onChange={(e) => setEditForm({ ...editForm, totalSlots: e.target.value })} className="mt-2" />
              </div>
            </div>
            <div>
              <Label htmlFor="edit-difficulty">Difficulty</Label>
              <Select value={editForm.difficulty} onValueChange={(val: "easy" | "medium" | "hard") => setEditForm({ ...editForm, difficulty: val })}>
                <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="easy">Easy</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="hard">Hard</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="rounded-lg bg-warning/10 p-3 text-sm text-warning">
              Note: Editing a task with active submissions may affect users currently working on it.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>Cancel</Button>
            <Button onClick={handleSaveEdit}><Save className="mr-1 size-3.5" />Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
