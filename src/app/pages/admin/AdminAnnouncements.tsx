import { useState } from "react";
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { toast } from "sonner";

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
  info:      { icon: Info,          label: "Info",      color: "text-info",             bg: "bg-info/10 border-info/30"           },
  warning:   { icon: AlertTriangle, label: "Warning",   color: "text-warning",          bg: "bg-warning/10 border-warning/30"     },
  success:   { icon: CheckCircle,   label: "Success",   color: "text-success",          bg: "bg-success/10 border-success/30"     },
  promotion: { icon: Gift,          label: "Promotion", color: "text-primary",          bg: "bg-primary/10 border-primary/30"     },
};

const defaultAnnouncements: Announcement[] = [
  {
    id: "ann1",
    title: "🎉 New Bonus Tasks Available!",
    message: "10 new high-reward tasks have been added for this weekend. Earn up to $5 per task!",
    type: "promotion",
    date: "2026-04-26",
    isActive: true,
    targetRole: "user",
    actionLabel: "View Tasks",
    actionTab: "tasks",
    views: 1248,
    dismissals: 312,
  },
  {
    id: "ann2",
    title: "📢 Withdrawal Processing Update",
    message: "All pending withdrawals will be processed by end of day today. Thank you for your patience.",
    type: "info",
    date: "2026-04-25",
    isActive: true,
    targetRole: "user",
    views: 876,
    dismissals: 201,
  },
  {
    id: "ann3",
    title: "⚡ Double Commission Weekend",
    message: "This weekend (Apr 27-28), earn DOUBLE referral commissions — 40% on L1, 10% on L2, 4% on L3!",
    type: "success",
    date: "2026-04-24",
    isActive: false,
    targetRole: "user",
    actionLabel: "Share Your Link",
    actionTab: "referral",
    views: 2150,
    dismissals: 543,
  },
  {
    id: "ann4",
    title: "⚠️ Platform Maintenance Notice",
    message: "Scheduled maintenance on May 1, 2026 from 2:00 AM - 4:00 AM BDT.",
    type: "warning",
    date: "2026-04-23",
    isActive: true,
    targetRole: "all",
    views: 3412,
    dismissals: 891,
  },
  {
    id: "ann5",
    title: "📋 New Agent Guidelines",
    message: "Updated task creation guidelines are now in effect. All agents must review before creating new tasks.",
    type: "warning",
    date: "2026-04-22",
    isActive: true,
    targetRole: "agent",
    actionLabel: "Read Guidelines",
    actionTab: "settings",
    views: 45,
    dismissals: 12,
  },
];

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
  const [announcements, setAnnouncements] = useState<Announcement[]>(defaultAnnouncements);
  const [activeTab, setActiveTab] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [previewAnn, setPreviewAnn] = useState<Announcement | null>(null);
  const [form, setForm] = useState(emptyForm);

  const filtered = announcements.filter((a) => {
    if (activeTab === "active") return a.isActive;
    if (activeTab === "inactive") return !a.isActive;
    if (activeTab === "users") return a.targetRole === "user" || a.targetRole === "all";
    if (activeTab === "agents") return a.targetRole === "agent" || a.targetRole === "all";
    return true;
  });

  const activeCount = announcements.filter((a) => a.isActive).length;
  const totalViews = announcements.reduce((s, a) => s + a.views, 0);
  const avgDismissRate = Math.round(
    (announcements.reduce((s, a) => s + (a.views > 0 ? (a.dismissals / a.views) * 100 : 0), 0) /
      announcements.length)
  );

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

  const handleSave = () => {
    if (!form.title || !form.message) {
      toast.error("Please fill in title and message");
      return;
    }
    if (editingId) {
      setAnnouncements((prev) =>
        prev.map((a) =>
          a.id === editingId
            ? { ...a, ...form, actionLabel: form.actionLabel || undefined, actionTab: form.actionTab || undefined }
            : a
        )
      );
      toast.success("Announcement updated successfully");
    } else {
      const newAnn: Announcement = {
        id: `ann${Date.now()}`,
        ...form,
        date: new Date().toISOString().split("T")[0],
        actionLabel: form.actionLabel || undefined,
        actionTab: form.actionTab || undefined,
        views: 0,
        dismissals: 0,
      };
      setAnnouncements((prev) => [newAnn, ...prev]);
      toast.success("Announcement created and published");
    }
    setShowForm(false);
    setEditingId(null);
  };

  const handleToggleActive = (id: string) => {
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === id ? { ...a, isActive: !a.isActive } : a))
    );
    const ann = announcements.find((a) => a.id === id);
    toast.success(ann?.isActive ? "Announcement deactivated" : "Announcement activated");
  };

  const handleConfirmDelete = () => {
    if (deleteTarget) {
      setAnnouncements((prev) => prev.filter((a) => a.id !== deleteTarget));
      toast.success("Announcement deleted");
      setDeleteTarget(null);
    }
  };

  const AnnCard = ({ ann }: { ann: Announcement }) => {
    const cfg = typeConfig[ann.type];
    const Icon = cfg.icon;
    const dismissRate = ann.views > 0 ? Math.round((ann.dismissals / ann.views) * 100) : 0;

    return (
      <Card className={`border-l-4 p-4 ${ann.type === "warning" ? "border-l-warning" : ann.type === "success" ? "border-l-success" : ann.type === "promotion" ? "border-l-primary" : "border-l-info"}`}>
        <div className="flex items-start gap-3">
          <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${cfg.bg}`}>
            <Icon className={`size-5 ${cfg.color}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium truncate">{ann.title}</p>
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
              <div className="flex flex-col gap-2 shrink-0">
                <Button size="sm" variant="ghost" onClick={() => setPreviewAnn(ann)}>
                  <Eye className="size-3.5" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => openEdit(ann)}>
                  <Edit className="size-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeleteTarget(ann.id)}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between">
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span>{ann.date}</span>
                <span>{ann.views.toLocaleString()} views</span>
                <span>{dismissRate}% dismissed</span>
              </div>
              <Switch
                checked={ann.isActive}
                onCheckedChange={() => handleToggleActive(ann.id)}
              />
            </div>
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header Banner */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-secondary p-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Megaphone className="size-6" />
              </div>
              <div>
                <h2 className="font-semibold">Platform Announcements</h2>
                <p className="text-sm opacity-90">Broadcast messages to users and agents</p>
              </div>
            </div>
            <Button onClick={openCreate} className="gap-2 bg-white text-primary hover:bg-white/90">
              <Plus className="size-4" />
              New Announcement
            </Button>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm">
            <div className="text-center">
              <p className="text-lg font-semibold">{activeCount}</p>
              <p className="text-xs opacity-80">Active</p>
            </div>
            <div className="text-center border-x border-white/20">
              <p className="text-lg font-semibold">{totalViews.toLocaleString()}</p>
              <p className="text-xs opacity-80">Total Views</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold">{avgDismissRate}%</p>
              <p className="text-xs opacity-80">Avg Dismiss Rate</p>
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
                  <p className="text-xl font-semibold">{count}</p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Announcements List */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="all">All ({announcements.length})</TabsTrigger>
          <TabsTrigger value="active">Active ({activeCount})</TabsTrigger>
          <TabsTrigger value="inactive">Inactive ({announcements.length - activeCount})</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="agents">Agents</TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4 space-y-3">
          {filtered.length === 0 ? (
            <Card className="p-8 text-center">
              <Megaphone className="mx-auto size-12 text-muted-foreground" />
              <p className="mt-4 font-medium">No announcements</p>
              <p className="mt-1 text-sm text-muted-foreground">Create your first announcement</p>
              <Button className="mt-4 gap-2" onClick={openCreate}>
                <Plus className="size-4" />
                Create Announcement
              </Button>
            </Card>
          ) : (
            filtered.map((ann) => <AnnCard key={ann.id} ann={ann} />)
          )}
        </TabsContent>
      </Tabs>

      {/* Create/Edit Dialog */}
      <Dialog open={showForm} onOpenChange={(o) => { if (!o) setShowForm(false); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Announcement" : "Create New Announcement"}</DialogTitle>
            <DialogDescription>
              {editingId ? "Update announcement content and settings" : "Broadcast a message to platform users"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            {/* Live Preview */}
            {form.title && (
              <div className={`flex items-start gap-3 rounded-xl border p-3 ${typeConfig[form.type].bg}`}>
                {(() => { const Icon = typeConfig[form.type].icon; return <Icon className={`size-5 mt-0.5 shrink-0 ${typeConfig[form.type].color}`} />; })()}
                <div className="flex-1">
                  <p className={`text-sm font-medium ${typeConfig[form.type].color}`}>{form.title || "Title preview"}</p>
                  <p className="text-xs opacity-80 mt-0.5">{form.message || "Message preview..."}</p>
                  {form.actionLabel && (
                    <p className={`text-xs mt-1 underline ${typeConfig[form.type].color}`}>{form.actionLabel} →</p>
                  )}
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Announcement Type</Label>
                <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as AnnType })}>
                  <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">Info</SelectItem>
                    <SelectItem value="warning">Warning</SelectItem>
                    <SelectItem value="success">Success / Achievement</SelectItem>
                    <SelectItem value="promotion">Promotion / Bonus</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Target Audience</Label>
                <Select value={form.targetRole} onValueChange={(v) => setForm({ ...form, targetRole: v as any })}>
                  <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Users</SelectItem>
                    <SelectItem value="user">Users Only</SelectItem>
                    <SelectItem value="agent">Agents Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="ann-title">Title <span className="text-destructive">*</span></Label>
              <Input
                id="ann-title"
                placeholder="e.g., 🎉 New Bonus Tasks Available!"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="mt-2"
              />
              <p className="mt-1 text-xs text-muted-foreground">{form.title.length}/80 chars — emojis recommended</p>
            </div>

            <div>
              <Label htmlFor="ann-message">Message <span className="text-destructive">*</span></Label>
              <Textarea
                id="ann-message"
                placeholder="Detailed announcement message..."
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                className="mt-2"
                rows={3}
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
                  className="mt-2"
                />
              </div>
              <div>
                <Label htmlFor="ann-action-tab">Navigate to Tab (Optional)</Label>
                <Select value={form.actionTab} onValueChange={(v) => setForm({ ...form, actionTab: v })}>
                  <SelectTrigger className="mt-2"><SelectValue placeholder="Select tab..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="home">Home</SelectItem>
                    <SelectItem value="tasks">Tasks</SelectItem>
                    <SelectItem value="earnings">Earnings</SelectItem>
                    <SelectItem value="wallet">Wallet</SelectItem>
                    <SelectItem value="referral">Referral</SelectItem>
                    <SelectItem value="leaderboard">Leaderboard</SelectItem>
                    <SelectItem value="withdraw">Withdraw</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="font-medium">Active & Visible</p>
                <p className="text-sm text-muted-foreground">Show this announcement to users immediately</p>
              </div>
              <Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowForm(false)}>
              <X className="mr-1 size-3.5" />
              Cancel
            </Button>
            <Button onClick={handleSave} className="gap-2">
              <Save className="size-4" />
              {editingId ? "Save Changes" : "Publish Announcement"}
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
                <button className="opacity-60">
                  <X className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Target</p>
                  <p className="font-medium capitalize">{previewAnn.targetRole === "all" ? "All Users" : previewAnn.targetRole + "s"}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Status</p>
                  <Badge variant="outline" className={previewAnn.isActive ? "text-success" : "text-muted-foreground"}>
                    {previewAnn.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Total Views</p>
                  <p className="font-medium">{previewAnn.views.toLocaleString()}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Dismiss Rate</p>
                  <p className="font-medium">{previewAnn.views > 0 ? Math.round((previewAnn.dismissals / previewAnn.views) * 100) : 0}%</p>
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
    </div>
  );
}
