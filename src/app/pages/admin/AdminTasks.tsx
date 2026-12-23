import { useState } from "react";
import { Filter, CheckCircle, XCircle, Eye, Pause, DollarSign, Users, Clock, Search, Briefcase } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Progress } from "../../components/ui/progress";
import { Checkbox } from "../../components/ui/checkbox";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { BulkActionBar } from "../../components/ui/bulk-action-bar";
import { FilterBar, SearchInput } from "../../components/ui/filter-bar";
import { EmptyState } from "../../components/EmptyState";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Separator } from "../../components/ui/separator";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../components/ui/dropdown-menu";
import { MoreVertical } from "lucide-react";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import type { Task } from "@/lib/models";
import { useApp } from "../../contexts/AppContext";
import { formatMoney } from "@/lib/money";
import { toast } from "sonner";
import {
  approveTaskPublishRemote,
  archiveTaskRemote,
  editTaskRemote,
  rejectTaskReviewRemote,
  updateTaskStatusRemote,
} from "@/lib/api/mutationApi";
import { Pencil } from "lucide-react";
import { useSupabaseRemoteData } from "@/lib/api/remoteData";

export function AdminTasks() {
  const { currency, tasks, profiles, refreshTasks, refreshSubmissions } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTasks, setSelectedTasks] = useState<string[]>([]);
  const [showFilter, setShowFilter] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);
  const [reviewRejectTarget, setReviewRejectTarget] = useState<string | null>(null);
  const [reviewRejectReason, setReviewRejectReason] = useState("");
  const [filters, setFilters] = useState({ status: "all", type: "all", difficulty: "all" });
  const [actionLoading, setActionLoading] = useState(false);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  // ── Edit-task dialog state ──
  const [editTarget, setEditTarget] = useState<Task | null>(null);
  const [editForm, setEditForm] = useState({
    title: "",
    description: "",
    rewardUsd: 0,
    requirements: "",
  });
  const [editBusy, setEditBusy] = useState(false);

  const openEditDialog = (task: Task) => {
    setEditTarget(task);
    setEditForm({
      title: task.title,
      description: task.description,
      rewardUsd: task.rewardUSD,
      requirements: (task.requirements ?? []).join("\n"),
    });
  };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    if (editForm.title.trim().length < 3) {
      toast.error("Title must be at least 3 characters");
      return;
    }
    if (editForm.description.trim().length < 10) {
      toast.error("Description must be at least 10 characters");
      return;
    }
    if (editForm.rewardUsd <= 0) {
      toast.error("Reward must be greater than 0");
      return;
    }
    setEditBusy(true);
    try {
      await editTaskRemote(editTarget.id, {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        reward_usd: editForm.rewardUsd,
        requirements: editForm.requirements
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      });
      await refreshTasks();
      toast.success("Task updated");
      setEditTarget(null);
      setSelectedTask(null);
    } catch (e) {
      // The DB trigger guard rejects edits to reward after submissions exist.
      const msg = e instanceof Error ? e.message : "Failed to update task";
      toast.error(/cannot.*reward/i.test(msg)
        ? "Reward can't be edited after the first submission. Other fields were not saved."
        : msg);
    } finally {
      setEditBusy(false);
    }
  };

  // BUG-02 fix: this page is for tasks only. Submission moderation lives in AdminSubmissions.
  const filteredTasks = tasks.filter((task) => {
    const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filters.status === "all" || task.status === filters.status;
    const matchesType = filters.type === "all" || task.type === filters.type;
    const matchesDifficulty = filters.difficulty === "all" || task.difficulty === filters.difficulty;
    return matchesSearch && matchesStatus && matchesType && matchesDifficulty;
  });

  const pendingReviewTasks = filteredTasks.filter((t) => t.status === "pending_review");
  const activeTasks = filteredTasks.filter((t) => t.status === "available");
  const pausedTasks = filteredTasks.filter((t) => t.status === "paused");
  const expiredTasks = filteredTasks.filter((t) => t.status === "expired");

  const getCreatorName = (createdBy: string) => {
    const user = profiles.find((profile) => profile.id === createdBy);
    return user ? user.name : createdBy;
  };

  const handleSelectAll = (checked: boolean) => {
    setSelectedTasks(checked ? filteredTasks.map((t) => t.id) : []);
  };
  const handleSelectTask = (taskId: string, checked: boolean) => {
    setSelectedTasks(checked ? [...selectedTasks, taskId] : selectedTasks.filter((id) => id !== taskId));
  };
  const runWithRefresh = async (fn: () => Promise<void>) => {
    if (!useSupabaseRemoteData) {
      toast.message("Connect Supabase to moderate tasks in production.");
      return;
    }
    setActionLoading(true);
    try {
      await fn();
      await refreshTasks();
      await refreshSubmissions();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action failed");
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkAction = (action: "Approved" | "Paused" | "Rejected") => {
    if (selectedTasks.length === 0) return;
    if (action === "Rejected") {
      setBulkDeleteConfirm(true);
      return;
    }
    void runWithRefresh(async () => {
      if (action === "Approved") {
        await Promise.all(selectedTasks.map((id) => updateTaskStatusRemote(id, "available")));
        toast.success(`Activated ${selectedTasks.length} task(s)`);
      } else if (action === "Paused") {
        await Promise.all(selectedTasks.map((id) => updateTaskStatusRemote(id, "paused")));
        toast.success(`Paused ${selectedTasks.length} task(s)`);
      }
      setSelectedTasks([]);
    });
  };

  const handleBulkDeleteConfirm = () => {
    setBulkDeleteConfirm(false);
    void runWithRefresh(async () => {
      await Promise.all(selectedTasks.map((id) => archiveTaskRemote(id)));
      toast.success(`Archived ${selectedTasks.length} task(s) and refunded unspent escrow`);
      setSelectedTasks([]);
    });
  };
  const handleViewTask = (taskId: string) => {
    const task = tasks.find((item) => item.id === taskId);
    if (task) setSelectedTask(task);
  };
  const handleApproveTask = (taskId: string) => {
    void runWithRefresh(async () => {
      await updateTaskStatusRemote(taskId, "available");
      toast.success("Task is now available");
    });
  };
  const handlePauseTask = (taskId: string) => {
    void runWithRefresh(async () => {
      await updateTaskStatusRemote(taskId, "paused");
      toast.success("Task paused");
    });
  };
  const handleConfirmReject = () => {
    if (!rejectTarget) return;
    const id = rejectTarget;
    setRejectTarget(null);
    if (!useSupabaseRemoteData) {
      toast.message("Connect Supabase to moderate tasks in production.");
      return;
    }
    void (async () => {
      setActionLoading(true);
      try {
        await archiveTaskRemote(id);
        toast.success("Task archived and unspent escrow refunded");
        setSelectedTask((t) => (t?.id === id ? null : t));
        await refreshTasks();
        await refreshSubmissions();
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not archive task");
      } finally {
        setActionLoading(false);
      }
    })();
  };
  const handleApplyFilters = () => { setShowFilter(false); toast.success("Filters applied"); };
  const handleResetFilters = () => { setFilters({ status: "all", type: "all", difficulty: "all" }); toast.success("Filters reset"); };

  const handleApprovePublish = (taskId: string) => {
    void runWithRefresh(async () => {
      await approveTaskPublishRemote(taskId);
      toast.success("Task approved and published");
    });
  };
  const handleConfirmReviewReject = () => {
    if (!reviewRejectTarget) return;
    if (!reviewRejectReason.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    const id = reviewRejectTarget;
    const reason = reviewRejectReason.trim();
    setReviewRejectTarget(null);
    setReviewRejectReason("");
    void runWithRefresh(async () => {
      await rejectTaskReviewRemote(id, reason);
      toast.success("Task rejected; budget refunded to agent");
    });
  };

  const TaskCardItem = ({ task }: { task: Task }) => {
    const completionRate = task.totalSlots > 0 ? ((task.totalSlots - task.slotsAvailable) / task.totalSlots) * 100 : 0;
    return (
      <Card key={task.id} className="gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <Checkbox
              checked={selectedTasks.includes(task.id)}
              onCheckedChange={(checked) => handleSelectTask(task.id, checked as boolean)}
              aria-label={`Select ${task.title}`}
              className="mt-0.5 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="break-words font-medium">{task.title}</h3>
                <Badge variant="outline" className={task.status === "available" ? "bg-success/10 text-success-text border-success/30" : "bg-warning/10 text-warning-text border-warning/30"}>{task.status}</Badge>
              </div>
              <p className="mt-1 text-sm tabular-nums text-muted-foreground">By: {getCreatorName(task.createdBy)} • {task.createdAt}</p>
            </div>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Task actions" className="shrink-0">
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleViewTask(task.id)}><Eye className="mr-2 size-4" />View Details</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleApproveTask(task.id)}><CheckCircle className="mr-2 size-4" />Approve</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handlePauseTask(task.id)}><Pause className="mr-2 size-4" />Pause</DropdownMenuItem>
              <DropdownMenuItem className="text-destructive-text" onClick={() => setRejectTarget(task.id)}><XCircle className="mr-2 size-4" />Archive &amp; Refund</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <div className="space-y-2 tabular-nums">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Progress</span>
            <span className="font-medium">{completionRate.toFixed(0)}%</span>
          </div>
          <Progress value={completionRate} />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">{task.totalSlots - task.slotsAvailable} / {task.totalSlots} completed</span>
            <span className="font-medium">{formatMoney(task.rewardUSD * task.totalSlots, currency)} total</span>
          </div>
        </div>
      </Card>
    );
  };

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={Briefcase}
        title="Tasks"
        description="Approve agent submissions, moderate live campaigns, and review the entire task queue."
      />
      <FilterBar>
        <SearchInput
          placeholder="Search tasks..."
          value={searchQuery}
          onValueChange={setSearchQuery}
        />
        <Button variant="outline" className="shrink-0" onClick={() => setShowFilter(true)}>
          <Filter className="size-4" />
          Filter
        </Button>
      </FilterBar>

      <BulkActionBar
        count={selectedTasks.length}
        itemLabel={selectedTasks.length === 1 ? "task selected" : "tasks selected"}
        onClear={() => setSelectedTasks([])}
      >
        <Button size="sm" variant="outline" disabled={actionLoading} onClick={() => handleBulkAction("Approved")}>
          <CheckCircle className="size-3.5" />Approve All
        </Button>
        <Button size="sm" variant="outline" disabled={actionLoading} onClick={() => handleBulkAction("Paused")}>
          <Pause className="size-3.5" />Pause All
        </Button>
        <Button size="sm" variant="destructive" disabled={actionLoading} onClick={() => handleBulkAction("Rejected")}>
          <XCircle className="size-3.5" />Archive All
        </Button>
      </BulkActionBar>

      <Tabs defaultValue={pendingReviewTasks.length > 0 ? "pending" : "all"}>
        <TabsList variant="scrollable">
          <TabsTrigger value="all">All ({filteredTasks.length})</TabsTrigger>
          <TabsTrigger value="pending">
            Pending Review ({pendingReviewTasks.length})
            {pendingReviewTasks.length > 0 && <Badge variant="outline" className="ml-2 border-warning/40 text-warning-text">!</Badge>}
          </TabsTrigger>
          <TabsTrigger value="active">Active ({activeTasks.length})</TabsTrigger>
          <TabsTrigger value="paused">Paused ({pausedTasks.length})</TabsTrigger>
          <TabsTrigger value="expired">Expired ({expiredTasks.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="mt-4 space-y-3">
          {filteredTasks.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/50 px-3 py-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium tabular-nums">
                <Checkbox checked={selectedTasks.length === filteredTasks.length && filteredTasks.length > 0} onCheckedChange={handleSelectAll} aria-label="Select all tasks" />
                <span>Select All ({filteredTasks.length})</span>
              </label>
            </div>
          )}
          {filteredTasks.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={Search}
                title="No tasks match your search"
                description="Try adjusting your search or filter criteria."
              />
            </Card>
          ) : (
            filteredTasks.map((task) => <TaskCardItem key={task.id} task={task} />)
          )}
        </TabsContent>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pendingReviewTasks.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={CheckCircle}
                title="No tasks waiting for approval"
                description="Agent task submissions awaiting admin review will appear here."
              />
            </Card>
          ) : (
            pendingReviewTasks.map((task) => (
              <Card key={task.id} className="gap-0 border-l-4 border-l-warning p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words font-medium">{task.title}</h3>
                      <Badge variant="outline" className="bg-warning/10 text-warning-text border-warning/30 capitalize">{task.type.replace(/_/g, " ")}</Badge>
                      <Badge variant="outline" className="capitalize">{task.difficulty}</Badge>
                    </div>
                    <p className="mt-1 text-sm tabular-nums text-muted-foreground">Submitted by: {getCreatorName(task.createdBy)} · {task.createdAt}</p>
                    <p className="mt-2 text-sm line-clamp-2 text-muted-foreground">{task.description}</p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs tabular-nums">
                      <span className="rounded-md bg-muted px-2 py-0.5">{formatMoney(task.rewardUSD, currency)} per slot</span>
                      <span className="rounded-md bg-muted px-2 py-0.5">{task.totalSlots} slots</span>
                      <span className="rounded-md bg-muted px-2 py-0.5">Budget {formatMoney(task.rewardUSD * task.totalSlots, currency)}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap lg:shrink-0">
                    <Button size="sm" variant="outline" className="col-span-2 sm:col-span-1" onClick={() => handleViewTask(task.id)}>
                      <Eye className="size-3.5" />Review
                    </Button>
                    <Button size="sm" variant="success" disabled={actionLoading} onClick={() => handleApprovePublish(task.id)}>
                      <CheckCircle className="size-3.5" />Approve
                    </Button>
                    <Button size="sm" variant="destructive" disabled={actionLoading} onClick={() => { setReviewRejectTarget(task.id); setReviewRejectReason(""); }}>
                      <XCircle className="size-3.5" />Reject
                    </Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="active" className="mt-4 space-y-3">
          {activeTasks.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={CheckCircle}
                title="No active tasks"
                description="Live campaigns currently open to workers will appear here."
              />
            </Card>
          ) : (
            activeTasks.map((task) => {
              const completionRate = task.totalSlots > 0 ? ((task.totalSlots - task.slotsAvailable) / task.totalSlots) * 100 : 0;
              return (
                <Card key={task.id} className="gap-0 p-4">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <h3 className="break-words font-medium">{task.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">By: {getCreatorName(task.createdBy)}</p>
                      <div className="mt-3 space-y-2 tabular-nums">
                        <Progress value={completionRate} />
                        <p className="text-xs text-muted-foreground">{task.totalSlots - task.slotsAvailable} / {task.totalSlots} completed</p>
                      </div>
                    </div>
                    <Button variant="outline" size="sm" className="w-full lg:w-auto" onClick={() => handlePauseTask(task.id)}><Pause className="size-3.5" />Pause</Button>
                  </div>
                </Card>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="paused" className="mt-4 space-y-3">
          {pausedTasks.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/50 px-3 py-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium tabular-nums">
                <Checkbox
                  checked={pausedTasks.every((t) => selectedTasks.includes(t.id))}
                  onCheckedChange={(checked) =>
                    setSelectedTasks(checked ? pausedTasks.map((t) => t.id) : [])
                  }
                  aria-label="Select all paused tasks"
                />
                <span>Select All Paused ({pausedTasks.length})</span>
              </label>
            </div>
          )}
          {pausedTasks.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={Pause}
                title="No paused tasks"
                description="Paused campaigns will appear here."
              />
            </Card>
          ) : (
            pausedTasks.map((task) => <TaskCardItem key={task.id} task={task} />)
          )}
        </TabsContent>

        <TabsContent value="expired" className="mt-4 space-y-3">
          {expiredTasks.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/50 px-3 py-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium tabular-nums">
                <Checkbox
                  checked={expiredTasks.every((t) => selectedTasks.includes(t.id))}
                  onCheckedChange={(checked) =>
                    setSelectedTasks(checked ? expiredTasks.map((t) => t.id) : [])
                  }
                  aria-label="Select all expired tasks"
                />
                <span>Select All Expired ({expiredTasks.length})</span>
              </label>
            </div>
          )}
          {expiredTasks.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={Clock}
                title="No expired tasks"
                description="Expired campaigns will appear here."
              />
            </Card>
          ) : (
            expiredTasks.map((task) => <TaskCardItem key={task.id} task={task} />)
          )}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={bulkDeleteConfirm}
        onOpenChange={setBulkDeleteConfirm}
        title={`Archive & Refund ${selectedTasks.length} task(s)?`}
        description="This will archive the selected tasks and refund any unspent campaign escrow to the creators' wallets. Workers currently on these tasks will be notified."
        confirmLabel="Archive & Refund All"
        variant="destructive"
        onConfirm={handleBulkDeleteConfirm}
      />

      {/* Archive Confirm (escrow-safe close + refund) */}
      <ConfirmDialog
        open={rejectTarget !== null}
        onOpenChange={(open) => { if (!open) setRejectTarget(null); }}
        title="Archive & Refund Task?"
        description="This will close the task and refund any unspent campaign escrow back to the creator's wallet. Any users currently working on it will be notified."
        confirmLabel="Archive & Refund"
        variant="destructive"
        onConfirm={handleConfirmReject}
      />

      {/* Review Reject (pending_review task — refund + reject) */}
      <Dialog open={reviewRejectTarget !== null} onOpenChange={(open) => { if (!open) { setReviewRejectTarget(null); setReviewRejectReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Task Submission</DialogTitle>
            <DialogDescription>The agent's reserved budget will be refunded. The agent is notified with your reason.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="task-review-reject-reason">Reason for rejection</Label>
            <Select value="" onValueChange={(v) => setReviewRejectReason(v)}>
              <SelectTrigger aria-label="Rejection reason template"><SelectValue placeholder="Pick a template (optional)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Insufficient task description or requirements.">Insufficient description / requirements</SelectItem>
                <SelectItem value="Task violates community or content policy.">Violates community/content policy</SelectItem>
                <SelectItem value="Reward is below the platform minimum for this task type.">Reward below minimum</SelectItem>
                <SelectItem value="Suspected duplicate of an active campaign.">Duplicate of active campaign</SelectItem>
                <SelectItem value="Task type not currently supported on the platform.">Task type not supported</SelectItem>
              </SelectContent>
            </Select>
            <Textarea
              id="task-review-reject-reason"
              placeholder="Explain why this task was rejected..."
              value={reviewRejectReason}
              onChange={(e) => setReviewRejectReason(e.target.value)}
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReviewRejectTarget(null); setReviewRejectReason(""); }}>Cancel</Button>
            <Button variant="destructive" onClick={handleConfirmReviewReject} disabled={actionLoading || !reviewRejectReason.trim()}>
              Reject &amp; Refund
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Filter Dialog */}
      <Dialog open={showFilter} onOpenChange={setShowFilter}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Filter Tasks</DialogTitle>
            <DialogDescription>Filter tasks by status, type, and difficulty</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="task-filter-status">Task Status</Label>
              <Select value={filters.status} onValueChange={(val) => setFilters({ ...filters, status: val })}>
                <SelectTrigger id="task-filter-status" aria-label="Filter by task status" className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="paused">Paused</SelectItem>
                  <SelectItem value="pending_review">Pending Review</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="task-filter-type">Task Type</Label>
              <Select value={filters.type} onValueChange={(val) => setFilters({ ...filters, type: val })}>
                <SelectTrigger id="task-filter-type" aria-label="Filter by task type" className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="app_install">App Install</SelectItem>
                  <SelectItem value="youtube_subscribe">YouTube Subscribe</SelectItem>
                  <SelectItem value="social_follow">Social Follow</SelectItem>
                  <SelectItem value="survey">Survey</SelectItem>
                  <SelectItem value="review">Review</SelectItem>
                  <SelectItem value="data_entry">Data Entry</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="task-filter-difficulty">Difficulty</Label>
              <Select value={filters.difficulty} onValueChange={(val) => setFilters({ ...filters, difficulty: val })}>
                <SelectTrigger id="task-filter-difficulty" aria-label="Filter by difficulty" className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Difficulties</SelectItem>
                  <SelectItem value="easy">Easy</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="hard">Hard</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleResetFilters}>Reset</Button>
            <Button onClick={handleApplyFilters}>Apply Filters</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Task Detail Dialog */}
      <Dialog open={selectedTask !== null} onOpenChange={() => setSelectedTask(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Task Details</DialogTitle>
            <DialogDescription>View complete task information and progress</DialogDescription>
          </DialogHeader>
          {selectedTask && (
            <div className="space-y-6">
              <div>
                <h3 className="font-semibold">{selectedTask.title}</h3>
                <p className="text-sm text-muted-foreground capitalize">{selectedTask.type.replace("_", " ")}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3 tabular-nums">
                <div className="rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground"><DollarSign className="size-4" /><p className="text-xs">Reward</p></div>
                  <p className="mt-1 font-semibold">{formatMoney(selectedTask.rewardUSD, currency)}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground"><Users className="size-4" /><p className="text-xs">Slots</p></div>
                  <p className="mt-1 font-semibold">{selectedTask.totalSlots - selectedTask.slotsAvailable} / {selectedTask.totalSlots}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground mb-1">Difficulty</p>
                  <Badge variant="outline" className="capitalize">{selectedTask.difficulty}</Badge>
                </div>
              </div>
              <Separator />
              <div>
                <Label>Description</Label>
                <p className="mt-2 text-sm text-muted-foreground">{selectedTask.description}</p>
              </div>
              <div>
                <Label>Progress</Label>
                <div className="mt-2 space-y-2 tabular-nums">
                  <Progress value={selectedTask.totalSlots > 0 ? ((selectedTask.totalSlots - selectedTask.slotsAvailable) / selectedTask.totalSlots) * 100 : 0} />
                  <p className="text-xs text-muted-foreground">{(selectedTask.totalSlots > 0 ? ((selectedTask.totalSlots - selectedTask.slotsAvailable) / selectedTask.totalSlots) * 100 : 0).toFixed(0)}% complete</p>
                </div>
              </div>
              <div className="rounded-lg bg-muted p-3 space-y-2">
                <div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Created</span><span>{selectedTask.createdAt}</span></div>
                <div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Expires</span><span>{selectedTask.expiresAt}</span></div>
                <div className="flex items-center justify-between text-sm"><span className="text-muted-foreground">Status</span><Badge variant="outline" className="capitalize">{selectedTask.status}</Badge></div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedTask(null)}>Close</Button>
            {selectedTask && (
              <Button onClick={() => openEditDialog(selectedTask)}>
                <Pencil className="mr-1 size-3.5" />
                Edit task
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Task Dialog */}
      <Dialog open={editTarget !== null} onOpenChange={(o) => { if (!o && !editBusy) setEditTarget(null); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit task</DialogTitle>
            <DialogDescription>
              Update the title, description, reward or requirements. The DB enforces that the
              reward can&apos;t change after the first submission has been received.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="edit-title">Title</Label>
              <Input
                id="edit-title"
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="edit-reward">Reward (USD)</Label>
              <Input
                id="edit-reward"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={editForm.rewardUsd}
                onChange={(e) => setEditForm({ ...editForm, rewardUsd: parseFloat(e.target.value) || 0 })}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                rows={4}
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="edit-requirements">Requirements (one per line)</Label>
              <Textarea
                id="edit-requirements"
                rows={4}
                placeholder={"Follow the YouTube channel\nLeave a comment\nUpload screenshot"}
                value={editForm.requirements}
                onChange={(e) => setEditForm({ ...editForm, requirements: e.target.value })}
                className="mt-2 font-mono text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTarget(null)} disabled={editBusy}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveEdit()} disabled={editBusy}>
              {editBusy ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
