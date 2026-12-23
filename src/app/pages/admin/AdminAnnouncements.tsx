import { useState, useEffect } from "react";
import { Plus, Edit, Trash2, Eye, Megaphone, Info, AlertTriangle, Gift, CheckCircle, Save, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Badge } from "../../components/ui/badge";
import { Switch } from "../../components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState";
import { IconActionButton } from "../../components/ui/icon-action-button";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { toast } from "sonner";
import {
  createAnnouncementRemote,
  updateAnnouncementRemote,
  deleteAnnouncementRemote,
  fetchAllAnnouncementsRemote,
  type AnnouncementRow,
} from "@/lib/api/mutationApi";

type AnnType = "info" | "warning" | "success" | "promotion";

interface Announcement {
  id: string;
  title: string;
  message: string;
  type: AnnType;
  date: string;
  isActive: boolean;
  targetRole: "all" | "user" | "agent";
  actionLabel?: string;
  actionTab?: string;
  views: number;
  dismissals: number;
}

const typeConfig: Record<AnnType, { icon: LucideIcon; label: string; color: string; bg: string }> = {
  info: { icon: Info, label: "Info", color: "text-info", bg: "bg-info/10 border-info/30" },
  warning: { icon: AlertTriangle, label: "Warning", color: "text-warning-text", bg: "bg-warning/10 border-warning/30" },
  success: { icon: CheckCircle, label: "Success", color: "text-success-text", bg: "bg-success/10 border-success/30" },
  promotion: { icon: Gift, label: "Promotion", color: "text-primary", bg: "bg-primary/10 border-primary/30" },
};

function mapRow(row: AnnouncementRow): Announcement {
  const data = row.data ?? {};
  return {
    id: row.id,
    title: row.title,
    message: row.body,
    type: (row.type as AnnType) ?? "info",
    date: row.created_at.split("T")[0],
    isActive: row.active,
    targetRole: (data.targetRole as "all" | "user" | "agent") ?? "all",
    actionLabel: (data.actionLabel as string | undefined) ?? undefined,
    actionTab: (data.actionTab as string | undefined) ?? undefined,
    views: Number(row.views ?? 0),
    dismissals: Number(row.dismissals ?? 0),
  };
}

const emptyForm = {
  title: "",
  message: "",
  type: "info" as AnnType,
  targetRole: "user" as "all" | "user" | "agent",
  actionLabel: "",
  actionTab: "",
  isActive: true,
};

export function AdminAnnouncements() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [previewAnn, setPreviewAnn] = useState<Announcement | null>(null);
  const [form, setForm] = useState(emptyForm);

  const loadAnnouncements = async () => {
    setIsLoading(true);
    try {
      const rows = await fetchAllAnnouncementsRemote();
      setAnnouncements(rows.map(mapRow));
    } catch {
      toast.error("Failed to load announcements");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { loadAnnouncements(); }, []);

  const filtered = announcements.filter((a) => {
    if (activeTab === "active") return a.isActive;
    if (activeTab === "inactive") return !a.isActive;
    if (activeTab === "users") return a.targetRole === "user" || a.targetRole === "all";
    if (activeTab === "agents") return a.targetRole === "agent" || a.targetRole === "all";
    return true;
  });

  const activeCount = announcements.filter((a) => a.isActive).length;
  const totalViews = announcements.reduce((sum, ann) => sum + ann.views, 0);
  const totalDismissals = announcements.reduce((sum, ann) => sum + ann.dismissals, 0);
  const dismissRate = totalViews > 0 ? Math.round((totalDismissals / totalViews) * 100) : 0;
  const openCreate = () => {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(true);
  };

  const openEdit = (ann: Announcement) => {
    setForm({
      title: ann.title,
      message: ann.message,
      type: ann.type,
      targetRole: ann.targetRole,
      actionLabel: ann.actionLabel || "",
      actionTab: ann.actionTab || "",
      isActive: ann.isActive,
    });
    setEditingId(ann.id);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!form.title || !form.message) {
      toast.error("Please fill in title and message");
      return;
    }
    setIsSaving(true);
    try {
      const data: Record<string, string | undefined> = {};
      if (form.targetRole !== "all") data.targetRole = form.targetRole;
      if (form.actionLabel) data.actionLabel = form.actionLabel;
      if (form.actionTab) data.actionTab = form.actionTab;

      if (editingId) {
        await updateAnnouncementRemote(editingId, {
          title: form.title,
          body: form.message,
          type: form.type,
          active: form.isActive,
          data,
        });
        toast.success("Announcement updated");
      } else {
        await createAnnouncementRemote({
          title: form.title,
          body: form.message,
          type: form.type,
          active: form.isActive,
          data,
        });
        toast.success("Announcement created");
      }
      await loadAnnouncements();
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save announcement");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (id: string) => {
    const ann = announcements.find((a) => a.id === id);
    if (!ann) return;
    try {
      await updateAnnouncementRemote(id, { active: !ann.isActive });
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === id ? { ...a, isActive: !a.isActive } : a)),
      );
      toast.success(ann.isActive ? "Announcement deactivated" : "Announcement activated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteAnnouncementRemote(deleteTarget);
      setAnnouncements((prev) => prev.filter((a) => a.id !== deleteTarget));
      toast.success("Announcement deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete");
    } finally {
      setDeleteTarget(null);
    }
  };

  const AnnCard = ({ ann }: { ann: Announcement }) => {
    const cfg = typeConfig[ann.type];
    const Icon = cfg.icon;
    return (
      <Card className={`border-l-4 p-4 ${ann.type === "warning" ? "border-l-warning" : ann.type === "success" ? "border-l-success" : ann.type === "promotion" ? "border-l-primary" : "border-l-info"}`}>
        <div className="flex items-start gap-3">
          <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${cfg.bg}`}>
            <Icon className={`size-5 ${cfg.color}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium break-words">{ann.title}</p>
                  <Badge variant="outline" className={cfg.color}>{cfg.label}</Badge>
                  {!ann.isActive && (
                    <Badge variant="outline" className="text-muted-foreground">Inactive</Badge>
                  )}
                  <Badge variant="outline" className="capitalize text-xs">
                    {ann.targetRole === "all" ? "All roles" : ann.targetRole + "s"}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{ann.message}</p>
                {ann.actionLabel && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    CTA: <span className="font-medium">{ann.actionLabel}</span> → {ann.actionTab}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1 sm:flex-col sm:gap-1">
                <IconActionButton
                  label="Preview announcement"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setPreviewAnn(ann)}
                >
                  <Eye className="size-3.5" aria-hidden="true" />
                </IconActionButton>
                <IconActionButton
                  label="Edit announcement"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => openEdit(ann)}
                >
                  <Edit className="size-3.5" aria-hidden="true" />
                </IconActionButton>
                <IconActionButton
                  label="Delete announcement"
                  tone="destructive"
                  size="icon-sm"
                  onClick={() => setDeleteTarget(ann.id)}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </IconActionButton>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>{ann.date}</span>
                <span className="tabular-nums">{ann.views.toLocaleString()} views</span>
                <span className="tabular-nums">{ann.dismissals.toLocaleString()} dismissals</span>
              </div>
              <Switch
                checked={ann.isActive}
                aria-label={`Toggle ${ann.title} active status`}
                onCheckedChange={() => handleToggleActive(ann.id)}
              />
            </div>
          </div>
        </div>
      </Card>
    );
  };

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        title="Announcements"
        description="Broadcast messages to users and agents."
        icon={Megaphone}
        action={(
          <Button onClick={openCreate} className="gap-2">
            <Plus className="size-4" />
            New Announcement
          </Button>
        )}
      />

      {isLoading && (
        <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
          Loading announcements…
        </div>
      )}

      {/* Header Banner */}
      <Card className="gap-0 overflow-hidden">
        <div className="bg-gradient-to-br from-primary via-primary to-primary-dark p-5 text-white dark:from-[#1d4ed8] dark:via-[#1e40af] dark:to-[#172554]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Megaphone className="size-6" />
              </div>
              <div>
                <h2 className="font-semibold">Platform Announcements</h2>
                <p className="text-sm opacity-90">Reach users and agents with targeted updates</p>
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm sm:grid-cols-3">
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-lg font-semibold tabular-nums">{activeCount}</p>
              <p className="text-xs opacity-80">Active</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-lg font-semibold tabular-nums">{totalViews.toLocaleString()}</p>
              <p className="text-xs opacity-80">Views</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-lg font-semibold tabular-nums">{dismissRate}%</p>
              <p className="text-xs opacity-80">Dismiss Rate</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Type Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(Object.entries(typeConfig) as [AnnType, typeof typeConfig[AnnType]][]).map(([type, cfg]) => {
          const Icon = cfg.icon;
          const count = announcements.filter((a) => a.type === type).length;
          return (
            <Card key={type} className={`border p-4 ${cfg.bg}`}>
              <div className="flex items-center gap-3">
                <Icon className={`size-6 ${cfg.color}`} />
                <div>
                  <p className={`text-xs font-medium ${cfg.color}`}>{cfg.label}</p>
                  <p className="text-xl font-semibold tabular-nums">{count}</p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Announcements List */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList variant="scrollable" className="lg:grid lg:grid-cols-5">
          <TabsTrigger value="all" className="whitespace-nowrap">All ({announcements.length})</TabsTrigger>
          <TabsTrigger value="active" className="whitespace-nowrap">Active ({activeCount})</TabsTrigger>
          <TabsTrigger value="inactive" className="whitespace-nowrap">Inactive ({announcements.length - activeCount})</TabsTrigger>
          <TabsTrigger value="users" className="whitespace-nowrap">Users</TabsTrigger>
          <TabsTrigger value="agents" className="whitespace-nowrap">Agents</TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4 space-y-3">
          {filtered.length === 0 ? (
            <Card className="px-4">
              <EmptyState
                icon={Megaphone}
                title="No announcements"
                description="Create your first announcement"
                actionLabel="Create Announcement"
                onAction={openCreate}
              />
            </Card>
          ) : (
            filtered.map((ann) => <AnnCard key={ann.id} ann={ann} />)
          )}
        </TabsContent>
      </Tabs>

      {/* Create/Edit Dialog */}
      <Dialog open={showForm} onOpenChange={(o) => { if (!o) setShowForm(false); }}>
        <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
            <DialogTitle>{editingId ? "Edit Announcement" : "Create New Announcement"}</DialogTitle>
            <DialogDescription>
              {editingId ? "Update announcement content and settings" : "Broadcast a message to platform users"}
            </DialogDescription>
          </DialogHeader>
          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
            {/* Live Preview */}
            {form.title && (
              <div className={`flex items-start gap-3 rounded-xl border p-3 ${typeConfig[form.type].bg}`}>
                {(() => { const Icon = typeConfig[form.type].icon; return <Icon className={`size-5 mt-0.5 shrink-0 ${typeConfig[form.type].color}`} />; })()}
                <div className="min-w-0 flex-1">
                  <p className={`break-words text-sm font-medium ${typeConfig[form.type].color}`}>{form.title || "Title preview"}</p>
                  <p className="mt-0.5 break-words text-xs opacity-80">{form.message || "Message preview..."}</p>
                  {form.actionLabel && (
                    <p className={`mt-1 text-xs underline ${typeConfig[form.type].color}`}>{form.actionLabel} →</p>
                  )}
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="ann-type">Announcement Type</Label>
                <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as AnnType })}>
                  <SelectTrigger id="ann-type" aria-label="Announcement type" className="mt-2"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Info</SelectItem>
                    <SelectItem value="warning">Warning</SelectItem>
                    <SelectItem value="success">Success / Achievement</SelectItem>
                    <SelectItem value="promotion">Promotion / Bonus</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="ann-target-role">Target Audience</Label>
                <Select value={form.targetRole} onValueChange={(v) => setForm({ ...form, targetRole: v as "all" | "user" | "agent" })}>
                  <SelectTrigger id="ann-target-role" aria-label="Target audience" className="mt-2"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Users</SelectItem>
                    <SelectItem value="user">Users Only</SelectItem>
                    <SelectItem value="agent">Agents Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="ann-title">Title <span className="text-destructive-text">*</span></Label>
              <Input
                id="ann-title"
                placeholder="e.g., 🎉 New Bonus Tasks Available!"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="mt-2 text-base lg:text-sm"
              />
              <p className="mt-1 text-xs text-muted-foreground">{form.title.length}/80 chars — emojis recommended</p>
            </div>

            <div>
              <Label htmlFor="ann-message">Message <span className="text-destructive-text">*</span></Label>
              <Textarea
                id="ann-message"
                placeholder="Detailed announcement message..."
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="mt-2 text-base lg:text-sm"
                rows={4}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="ann-action-label">Action Button Label (Optional)</Label>
                <Input
                  id="ann-action-label"
                  placeholder="e.g., View Tasks"
                  value={form.actionLabel}
                  onChange={(e) => setForm({ ...form, actionLabel: e.target.value })}
                  className="mt-2 text-base lg:text-sm"
                />
              </div>
              <div>
                <Label htmlFor="ann-action-tab">Navigate to Tab (Optional)</Label>
                <Select value={form.actionTab} onValueChange={(v) => setForm({ ...form, actionTab: v })}>
                  <SelectTrigger id="ann-action-tab" aria-label="Navigate to tab" className="mt-2"><SelectValue placeholder="Select tab..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="home">Home</SelectItem>
                    <SelectItem value="tasks">Tasks</SelectItem>
                    <SelectItem value="task-details">Task Details</SelectItem>
                    <SelectItem value="earnings">Earnings</SelectItem>
                    <SelectItem value="wallet">Wallet</SelectItem>
                    <SelectItem value="withdraw">Withdraw</SelectItem>
                    <SelectItem value="referral">Referral</SelectItem>
                    <SelectItem value="leaderboard">Leaderboard</SelectItem>
                    <SelectItem value="activity">Activity</SelectItem>
                    <SelectItem value="notifications">Notifications</SelectItem>
                    <SelectItem value="agent-upgrade">Agent Upgrade</SelectItem>
                    <SelectItem value="profile">Profile</SelectItem>
                    <SelectItem value="settings">Settings</SelectItem>
                    <SelectItem value="help">Help</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="min-w-0">
                <p className="font-medium">Active & Visible</p>
                <p className="text-sm text-muted-foreground">Show this announcement to users immediately</p>
              </div>
              <Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
            </div>
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t bg-card px-4 py-3 sm:px-6">
            <Button variant="outline" onClick={() => setShowForm(false)}>
              <X className="mr-1 size-3.5" />
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSaving} className="gap-2">
              <Save className="size-4" />
              {isSaving ? "Saving…" : editingId ? "Save Changes" : "Publish Announcement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={previewAnn !== null} onOpenChange={() => setPreviewAnn(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Announcement Preview</DialogTitle>
            <DialogDescription>How users will see this announcement</DialogDescription>
          </DialogHeader>
          {previewAnn && (
            <div className="space-y-4">
              <div className={`flex items-start gap-3 rounded-xl border p-4 ${typeConfig[previewAnn.type].bg}`}>
                {(() => { const Icon = typeConfig[previewAnn.type].icon; return <Icon className={`size-5 mt-0.5 shrink-0 ${typeConfig[previewAnn.type].color}`} />; })()}
                <div className="flex-1">
                  <p className={`font-medium ${typeConfig[previewAnn.type].color}`}>{previewAnn.title}</p>
                  <p className="mt-1 text-sm opacity-80">{previewAnn.message}</p>
                  {previewAnn.actionLabel && (
                    <Button variant="link" className="h-auto p-0 text-xs mt-2">
                      {previewAnn.actionLabel} →
                    </Button>
                  )}
                </div>
                <span className="opacity-60" aria-hidden="true">
                  <X className="size-4" />
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Target</p>
                  <p className="font-medium capitalize">{previewAnn.targetRole === "all" ? "All Users" : previewAnn.targetRole + "s"}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Status</p>
                  <Badge variant="outline" className={previewAnn.isActive ? "text-success-text border-success/30" : "text-muted-foreground"}>
                    {previewAnn.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewAnn(null)}>Close</Button>
            <Button onClick={() => { openEdit(previewAnn!); setPreviewAnn(null); }}>
              <Edit className="mr-1 size-3.5" />Edit
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
        title="Delete Announcement?"
        description="This will permanently delete this announcement. Users who haven't seen it will no longer be notified. This cannot be undone."
        confirmLabel="Delete Announcement"
        onConfirm={handleConfirmDelete}
      />
    </PageContainer>
  );
}
