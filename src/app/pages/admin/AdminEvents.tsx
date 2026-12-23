import { useEffect, useMemo, useRef, useState } from "react";
import {
  Trophy, Plus, Pencil, Trash2, Loader2, Upload, Eye, CheckCircle2, XCircle, Truck, Gift, AlertTriangle,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Badge } from "../../components/ui/badge";
import { Switch } from "../../components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "../../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState";
import { TaskCardSkeleton } from "../../components/LoadingSkeletons";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { toast } from "sonner";
import { fetchAdminEventClaimsRemote, fetchEventsRemote } from "@/lib/api/remoteData";
import {
  createEventRemote, updateEventRemote, deleteEventRemote, uploadEventImageAndUpdate,
  approveEventClaimRemote, rejectEventClaimRemote, markEventClaimShippedRemote,
} from "@/lib/api/mutationApi";
import type { EventClaim, EventClaimStatus, PrizeEvent } from "@/lib/models";
import { cn } from "@/lib/utils";

const CLAIM_STATUS_BADGE: Record<EventClaimStatus, string> = {
  pending:  "bg-warning/10 text-warning-text border-warning/30",
  approved: "bg-info/10 text-info border-info/30",
  shipped:  "bg-success/10 text-success-text border-success/30",
  rejected: "bg-destructive/10 text-destructive-text border-destructive/30",
};

const EMPTY_FORM = {
  title: "",
  prizeName: "",
  prizeImageUrl: "",
  prizeValueUsd: "",
  description: "",
  thresholdTasks: "",
  active: true,
  sortOrder: "0",
};

export function AdminEvents() {
  const [events, setEvents] = useState<PrizeEvent[]>([]);
  const [claims, setClaims] = useState<EventClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form / dialog state
  const [editing, setEditing] = useState<PrizeEvent | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<PrizeEvent | null>(null);

  // Claim review state
  const [reviewClaim, setReviewClaim] = useState<EventClaim | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | "ship" | null>(null);
  const [reviewTracking, setReviewTracking] = useState("");
  const [reviewReason, setReviewReason] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [claimStatusFilter, setClaimStatusFilter] = useState<"all" | EventClaimStatus>("pending");

  const refresh = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [evs, cls] = await Promise.all([
        fetchEventsRemote({ includeInactive: true }),
        fetchAdminEventClaimsRemote(),
      ]);
      setEvents(evs ?? []);
      setClaims(cls ?? []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not load events";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const filteredClaims = useMemo(() => {
    if (claimStatusFilter === "all") return claims;
    return claims.filter((c) => c.status === claimStatusFilter);
  }, [claims, claimStatusFilter]);

  const claimCounts = useMemo(() => {
    return {
      pending:  claims.filter((c) => c.status === "pending").length,
      approved: claims.filter((c) => c.status === "approved").length,
      shipped:  claims.filter((c) => c.status === "shipped").length,
      rejected: claims.filter((c) => c.status === "rejected").length,
    };
  }, [claims]);

  // ── Form helpers ──────────────────────────────────────────────────────────

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEdit = (event: PrizeEvent) => {
    setEditing(event);
    setForm({
      title: event.title,
      prizeName: event.prizeName,
      prizeImageUrl: event.prizeImageUrl ?? "",
      prizeValueUsd: String(event.prizeValueUsd),
      description: event.description ?? "",
      thresholdTasks: String(event.thresholdTasks),
      active: event.active,
      sortOrder: String(event.sortOrder),
    });
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditing(null);
  };

  const handleSave = async () => {
    if (form.title.trim().length < 2 || form.prizeName.trim().length < 2) {
      toast.error("Title and prize name are required");
      return;
    }
    const threshold = parseInt(form.thresholdTasks, 10);
    if (!Number.isFinite(threshold) || threshold <= 0) {
      toast.error("Threshold must be a positive integer");
      return;
    }
    const value = parseFloat(form.prizeValueUsd || "0");
    if (!Number.isFinite(value) || value < 0) {
      toast.error("Prize value must be 0 or greater");
      return;
    }
    const sort = parseInt(form.sortOrder || "0", 10);

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        prize_name: form.prizeName.trim(),
        prize_image_url: form.prizeImageUrl.trim() || null,
        prize_value_usd: value,
        description: form.description.trim() || null,
        threshold_tasks: threshold,
        active: form.active,
        sort_order: Number.isFinite(sort) ? sort : 0,
      };
      if (editing) {
        await updateEventRemote(editing.id, payload);
        toast.success("Event updated");
      } else {
        await createEventRemote(payload);
        toast.success("Event created");
      }
      setShowForm(false);
      setEditing(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save event");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteEventRemote(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.prizeName}"`);
      setDeleteTarget(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cannot delete event (claims may exist)");
    }
  };

  const handleToggleActive = async (event: PrizeEvent) => {
    try {
      await updateEventRemote(event.id, { active: !event.active });
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle active");
    }
  };

  const onPickImage = () => fileInputRef.current?.click();

  const onImageSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!editing) {
      // Stage on the form only — actual upload requires an event id, so prompt save first.
      const reader = new FileReader();
      reader.onload = () => setForm((f) => ({ ...f, prizeImageUrl: reader.result as string }));
      reader.readAsDataURL(file);
      toast.message("Save the event first to upload the image to Storage. The preview is local for now.");
      return;
    }
    setUploading(true);
    try {
      const url = await uploadEventImageAndUpdate(editing.id, file);
      setForm((f) => ({ ...f, prizeImageUrl: url }));
      toast.success("Image uploaded");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  // ── Claim review ──────────────────────────────────────────────────────────

  const submitReview = async () => {
    if (!reviewClaim || !reviewAction) return;
    setReviewSubmitting(true);
    try {
      if (reviewAction === "approve") {
        await approveEventClaimRemote(reviewClaim.id, reviewTracking.trim() || undefined);
        toast.success("Claim approved");
      } else if (reviewAction === "reject") {
        if (!reviewReason.trim()) {
          toast.error("Reason is required");
          setReviewSubmitting(false);
          return;
        }
        await rejectEventClaimRemote(reviewClaim.id, reviewReason.trim());
        toast.success("Claim rejected");
      } else if (reviewAction === "ship") {
        await markEventClaimShippedRemote(reviewClaim.id, reviewTracking.trim() || undefined);
        toast.success("Marked as shipped");
      }
      setReviewClaim(null);
      setReviewAction(null);
      setReviewTracking("");
      setReviewReason("");
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setReviewSubmitting(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={Trophy}
        title="Events"
        description="Schedule prize-event milestones and review claim shipping for top earners."
        action={(
          <Button onClick={openCreate} className="gap-2">
            <Plus className="size-4" aria-hidden="true" />
            New Event
          </Button>
        )}
      />
      {loadError && !loading && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Failed to load events</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button size="sm" variant="outline" onClick={() => void refresh()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <Tabs defaultValue="events">
        <TabsList className="grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="events">
            <Trophy className="mr-1.5 size-3.5" />
            Events ({events.length})
          </TabsTrigger>
          <TabsTrigger value="claims">
            Claims
            {claimCounts.pending > 0 && (
              <Badge variant="outline" className="ml-2 border-warning/40 text-warning-text">{claimCounts.pending}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* ── Events tab ── */}
        <TabsContent value="events" className="mt-4 space-y-3">
          {loading ? (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <TaskCardSkeleton key={i} />
              ))}
            </div>
          ) : loadError ? null : events.length === 0 ? (
            <Card className="gap-0 px-4">
              <EmptyState
                compact
                icon={Gift}
                title="No events yet"
                description="Create milestone prize events for top-performing workers."
                actionLabel="New Event"
                onAction={openCreate}
              />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {events.map((event) => (
                <Card key={event.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                  <div className="flex flex-1 min-w-0 items-start gap-3">
                    <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
                      {event.prizeImageUrl ? (
                        <img src={event.prizeImageUrl} alt={event.prizeName} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <Gift className="size-6" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium break-words">{event.prizeName}</p>
                        <Badge variant="outline" className={event.active ? "bg-success/10 text-success-text border-success/30" : "bg-muted text-muted-foreground"}>
                          {event.active ? "Active" : "Hidden"}
                        </Badge>
                        <Badge variant="outline" className="tabular-nums">{event.thresholdTasks.toLocaleString()} tasks</Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{event.title}</p>
                      {event.description && (
                        <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{event.description}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => openEdit(event)}>
                          <Pencil className="size-3.5" />
                          Edit
                        </Button>
                        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void handleToggleActive(event)}>
                          <Eye className="size-3.5" />
                          {event.active ? "Hide" : "Activate"}
                        </Button>
                        <Button size="sm" variant="destructive-ghost" className="gap-1.5" onClick={() => setDeleteTarget(event)}>
                          <Trash2 className="size-3.5" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between border-t pt-2 sm:block sm:shrink-0 sm:border-t-0 sm:pt-0 sm:text-right">
                    <p className="text-xs text-muted-foreground">Value</p>
                    <p className="text-sm font-semibold tabular-nums">${event.prizeValueUsd.toLocaleString()}</p>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── Claims tab ── */}
        <TabsContent value="claims" className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={claimStatusFilter} onValueChange={(v) => setClaimStatusFilter(v as typeof claimStatusFilter)}>
              <SelectTrigger aria-label="Filter claims by status" className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="pending">Pending ({claimCounts.pending})</SelectItem>
                <SelectItem value="approved">Approved ({claimCounts.approved})</SelectItem>
                <SelectItem value="shipped">Shipped ({claimCounts.shipped})</SelectItem>
                <SelectItem value="rejected">Rejected ({claimCounts.rejected})</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <TaskCardSkeleton key={i} />
              ))}
            </div>
          ) : loadError ? null : filteredClaims.length === 0 ? (
            <Card className="gap-0 px-4">
              <EmptyState
                compact
                icon={Trophy}
                title="No claims found"
                description={
                  claimStatusFilter === "all"
                    ? "Prize claims submitted by eligible workers will appear here."
                    : `No ${claimStatusFilter} claims match the current filter.`
                }
              />
            </Card>
          ) : (
            filteredClaims.map((claim) => (
              <Card key={claim.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-muted">
                  {claim.prizeImageUrl ? (
                    <img src={claim.prizeImageUrl} alt={claim.prizeName} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <Gift className="size-6" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{claim.prizeName ?? "Prize"}</p>
                    <Badge variant="outline" className={cn(CLAIM_STATUS_BADGE[claim.status])}>{claim.status}</Badge>
                    <span className="text-xs tabular-nums text-muted-foreground">{claim.thresholdTasks?.toLocaleString()} tasks</span>
                  </div>
                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    {claim.workerName} ({claim.workerEmail}) · submitted {new Date(claim.claimedAt).toLocaleString()}
                  </p>
                  {claim.shippingAddress && (
                    <p className="mt-1 break-words text-xs text-muted-foreground">
                      Ship to: {claim.shippingName} · {claim.shippingPhone} · {claim.shippingAddress}, {claim.shippingCity}, {claim.shippingCountry}
                    </p>
                  )}
                  {claim.shippingNotes && (
                    <p className="mt-1 break-words text-xs italic text-muted-foreground">"{claim.shippingNotes}"</p>
                  )}
                  {claim.trackingId && (
                    <p className="mt-1 break-all font-mono text-xs text-success-text">Tracking: {claim.trackingId}</p>
                  )}
                  {claim.rejectionReason && (
                    <p className="mt-1 text-xs text-destructive-text">Reason: {claim.rejectionReason}</p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(claim.status === "pending" || claim.status === "rejected") && (
                      <Button size="sm" variant="success" className="gap-1.5" onClick={() => { setReviewClaim(claim); setReviewAction("approve"); setReviewTracking(claim.trackingId ?? ""); }}>
                        <CheckCircle2 className="size-3.5" />
                        Approve
                      </Button>
                    )}
                    {claim.status === "pending" && (
                      <Button size="sm" variant="destructive" className="gap-1.5" onClick={() => { setReviewClaim(claim); setReviewAction("reject"); setReviewReason(""); }}>
                        <XCircle className="size-3.5" />
                        Reject
                      </Button>
                    )}
                    {(claim.status === "approved" || claim.status === "pending") && (
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { setReviewClaim(claim); setReviewAction("ship"); setReviewTracking(claim.trackingId ?? ""); }}>
                        <Truck className="size-3.5" />
                        Mark shipped
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* ── Event form dialog ── */}
      <Dialog open={showForm} onOpenChange={(open) => { if (!open) closeForm(); }}>
        <DialogContent className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
            <DialogTitle>{editing ? "Edit Event" : "New Event"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Update the prize details. Edits are visible to workers immediately."
                : "Define a new milestone prize. Save first, then upload a custom image."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
            <div className="space-y-1.5">
              <Label htmlFor="ev-title">Internal title</Label>
              <Input id="ev-title" value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="MacBook Air M2 Milestone"
                className="text-base lg:text-sm" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ev-prize">Prize name (visible to worker)</Label>
                <Input id="ev-prize" value={form.prizeName}
                  onChange={(e) => setForm({ ...form, prizeName: e.target.value })}
                  placeholder="MacBook Air M2"
                  className="text-base lg:text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ev-threshold">Threshold (approved tasks)</Label>
                <Input id="ev-threshold" type="number" inputMode="numeric" min={1} value={form.thresholdTasks}
                  onChange={(e) => setForm({ ...form, thresholdTasks: e.target.value })}
                  className="text-base lg:text-sm" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ev-value">Prize value (USD)</Label>
                <Input id="ev-value" type="number" inputMode="decimal" min={0} step="0.01" value={form.prizeValueUsd}
                  onChange={(e) => setForm({ ...form, prizeValueUsd: e.target.value })}
                  className="text-base lg:text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ev-sort">Sort order</Label>
                <Input id="ev-sort" type="number" inputMode="numeric" value={form.sortOrder}
                  onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                  className="text-base lg:text-sm" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-desc">Description</Label>
              <Textarea id="ev-desc" rows={3} value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Short worker-facing pitch line."
                className="text-base lg:text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-image">Prize image</Label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input id="ev-image" type="url" inputMode="url" value={form.prizeImageUrl}
                  onChange={(e) => setForm({ ...form, prizeImageUrl: e.target.value })}
                  placeholder="https://… (or upload below)"
                  className="text-base lg:text-sm" />
                <input type="file" accept="image/*" ref={fileInputRef} className="hidden" onChange={onImageSelected} />
                <Button type="button" variant="outline" className="gap-1.5 shrink-0" onClick={onPickImage} disabled={uploading}>
                  {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-3.5" />}
                  Upload
                </Button>
              </div>
              {form.prizeImageUrl && (
                <div className="mt-2 h-36 w-full overflow-hidden rounded-lg border bg-muted/30">
                  <img src={form.prizeImageUrl} alt="Prize preview" className="h-full w-full object-contain" />
                </div>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="min-w-0">
                <Label htmlFor="ev-active" className="cursor-pointer">Active</Label>
                <p className="text-xs text-muted-foreground">Hidden events stay drafted; only active events are listed for workers.</p>
              </div>
              <Switch
                id="ev-active"
                aria-label="Active event"
                checked={form.active}
                onCheckedChange={(v) => setForm({ ...form, active: v })}
              />
            </div>
          </div>

          <DialogFooter className="shrink-0 gap-2 border-t bg-card px-4 py-3 sm:px-6">
            <Button variant="outline" onClick={closeForm} disabled={saving}>Cancel</Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving ? "Saving..." : editing ? "Save changes" : "Create event"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete confirm ── */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={`Delete "${deleteTarget?.prizeName}"?`}
        description="If any claims reference this event the database will refuse the delete. Hide it instead if you want to retain history."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => void handleDelete()}
      />

      {/* ── Claim review dialog ── */}
      <Dialog open={reviewAction !== null} onOpenChange={(open) => { if (!open) { setReviewAction(null); setReviewClaim(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewAction === "approve" ? "Approve claim"
                : reviewAction === "reject" ? "Reject claim"
                : "Mark as shipped"}
            </DialogTitle>
            <DialogDescription>
              {reviewClaim ? `${reviewClaim.workerName ?? "Worker"} → ${reviewClaim.prizeName ?? "Prize"}` : ""}
            </DialogDescription>
          </DialogHeader>

          {reviewAction === "reject" ? (
            <div>
              <Label htmlFor="rev-reason">Rejection reason</Label>
              <Textarea id="rev-reason" rows={4} value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
                placeholder="Address looks invalid, please re-submit with correct details..." />
            </div>
          ) : (
            <div>
              <Label htmlFor="rev-tracking">Tracking ID (optional)</Label>
              <Input id="rev-tracking" value={reviewTracking}
                onChange={(e) => setReviewTracking(e.target.value)}
                placeholder="DHL-123456789" />
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => { setReviewAction(null); setReviewClaim(null); }} disabled={reviewSubmitting}>
              Cancel
            </Button>
            <Button
              variant={
                reviewAction === "reject"
                  ? "destructive"
                  : reviewAction === "approve"
                    ? "success"
                    : "default"
              }
              disabled={reviewSubmitting}
              onClick={() => void submitReview()}
            >
              {reviewSubmitting ? "Working..." :
                reviewAction === "approve" ? "Approve" :
                reviewAction === "reject"  ? "Reject" :
                                              "Mark shipped"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
