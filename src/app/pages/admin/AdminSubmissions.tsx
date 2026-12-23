import { useState, useEffect } from "react";
import { CheckCircle, XCircle, Eye, AlertTriangle, FileText } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Checkbox } from "../../components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "../../components/ui/dialog";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { BulkActionBar } from "../../components/ui/bulk-action-bar";
import { SearchInput } from "../../components/ui/filter-bar";
import { EmptyState } from "../../components/EmptyState";
import { TaskCardSkeleton } from "../../components/LoadingSkeletons";
import { toast } from "sonner";
import { useApp } from "../../contexts/AppContext";
import {
  approveSubmissionRemote,
  rejectSubmissionRemote,
  fetchSubmissionsForAdmin,
} from "@/lib/api/mutationApi";
import { useSupabaseRemoteData } from "@/lib/api/remoteData";
import type { Submission } from "@/lib/models";

const SUBMISSION_REJECTION_TEMPLATES: { value: string; label: string }[] = [
  { value: "Proof image is unclear or cropped — please resubmit with the full screen visible.", label: "Proof image unclear / cropped" },
  { value: "Proof does not match the task requirements.", label: "Doesn't match requirements" },
  { value: "Image appears edited or manipulated.", label: "Image edited / manipulated" },
  { value: "This task has already been completed by you on a different account.", label: "Duplicate / multi-accounting" },
  { value: "Account violation detected; submission rejected.", label: "Account violation" },
];

export function AdminSubmissions() {
  const { submissions: contextSubmissions, refreshTasks, refreshSubmissions, refreshData } = useApp();
  const [localSubmissions, setLocalSubmissions] = useState<Submission[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubmissions, setSelectedSubmissions] = useState<string[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const [showBulkRejectConfirm, setShowBulkRejectConfirm] = useState(false);
  const [bulkRejectReason, setBulkRejectReason] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    setLoadError(false);
    fetchSubmissionsForAdmin()
      .then((data) => setLocalSubmissions(data))
      .catch(() => {
        setLoadError(true);
        setLocalSubmissions(contextSubmissions);
      })
      .finally(() => setIsLoading(false));
  }, [contextSubmissions]);

  const retryLoad = () => {
    setIsLoading(true);
    setLoadError(false);
    fetchSubmissionsForAdmin()
      .then((data) => setLocalSubmissions(data))
      .catch(() => {
        setLoadError(true);
        setLocalSubmissions(contextSubmissions);
      })
      .finally(() => setIsLoading(false));
  };

  const filtered = (status: string) =>
    localSubmissions.filter((s) => {
      const matchesStatus = s.status === status;
      const matchesSearch = searchQuery
        ? s.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.taskTitle.toLowerCase().includes(searchQuery.toLowerCase())
        : true;
      return matchesStatus && matchesSearch;
    });

  const pendingList = filtered("pending");
  const approvedList = filtered("approved");
  const rejectedList = filtered("rejected");
  const flaggedList = filtered("flagged");

  const refreshAfterAction = async () => {
    const fresh = await fetchSubmissionsForAdmin();
    setLocalSubmissions(fresh);
    void refreshTasks();
    void refreshSubmissions();
    void refreshData();
  };

  const handleBulkApprove = async () => {
    if (!useSupabaseRemoteData) {
      toast.message("Connect Supabase to moderate submissions in production.");
      return;
    }
    const ids = [...selectedSubmissions];
    setSelectedSubmissions([]);
    let failed = 0;
    await Promise.all(
      ids.map((id) =>
        approveSubmissionRemote(id).catch(() => { failed++; })
      )
    );
    await refreshAfterAction();
    if (failed > 0) toast.error(`${failed} approval(s) failed`);
    else toast.success(`${ids.length} submissions approved`);
  };

  const handleBulkReject = async () => {
    if (!useSupabaseRemoteData) {
      toast.message("Connect Supabase to moderate submissions in production.");
      return;
    }
    const ids = [...selectedSubmissions];
    const reason = bulkRejectReason.trim() || "Bulk rejected by admin";
    setSelectedSubmissions([]);
    setShowBulkRejectConfirm(false);
    setBulkRejectReason("");
    let failed = 0;
    await Promise.all(
      ids.map((id) =>
        rejectSubmissionRemote(id, reason).catch(() => { failed++; })
      )
    );
    await refreshAfterAction();
    if (failed > 0) toast.error(`${failed} rejection(s) failed`);
    else toast.success(`${ids.length} submissions rejected`);
  };

  const handleReview = async () => {
    if (!selectedSubmission || !reviewAction || isProcessing) return;
    if (!useSupabaseRemoteData) {
      toast.message("Connect Supabase to moderate submissions in production.");
      return;
    }
    setIsProcessing(true);
    try {
      if (reviewAction === "approve") {
        await approveSubmissionRemote(selectedSubmission.id);
        toast.success("Submission approved. Worker has been credited.");
      } else {
        await rejectSubmissionRemote(selectedSubmission.id, note || "Rejected by admin");
        toast.success("Submission rejected.");
      }
      await refreshAfterAction();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setIsProcessing(false);
    }
    setSelectedSubmission(null);
    setReviewAction(null);
    setNote("");
  };

  const SubmissionCard = ({ submission, showCheckbox = false }: { submission: Submission; showCheckbox?: boolean }) => (
    <Card className="gap-3 p-4">
      {/* Top row: checkbox + avatar + user + reward */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {showCheckbox && (
            <Checkbox
              checked={selectedSubmissions.includes(submission.id)}
              onCheckedChange={(checked) => {
                setSelectedSubmissions(checked
                  ? [...selectedSubmissions, submission.id]
                  : selectedSubmissions.filter((id) => id !== submission.id));
              }}
              aria-label={`Select submission from ${submission.userName} for ${submission.taskTitle}`}
              className="mt-1 shrink-0"
            />
          )}
          <Avatar className="size-10 shrink-0"><AvatarFallback>{submission.userAvatar}</AvatarFallback></Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{submission.userName}</p>
            <p className="line-clamp-2 text-sm text-muted-foreground">{submission.taskTitle}</p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-semibold tabular-nums text-success-text">${submission.rewardUSD.toFixed(2)}</p>
          {submission.fraudRisk !== "low" && (
            <Badge variant="outline" className="mt-1 bg-warning/10 text-warning-text border-warning/30">
              <AlertTriangle className="mr-1 size-3" />{submission.fraudRisk} risk
            </Badge>
          )}
        </div>
      </div>

      {/* Full-width metadata & notes */}
      <div className="space-y-2">
        <p className="text-xs tabular-nums text-muted-foreground">Agent: {submission.agentName} • {submission.submittedAt}</p>
        {submission.note && <p className="break-words text-sm italic text-muted-foreground">"{submission.note}"</p>}
        {submission.rejectionReason && (
          <div className="rounded border border-destructive/20 bg-destructive/5 p-2">
            <p className="break-words text-xs text-destructive-text">{submission.rejectionReason}</p>
          </div>
        )}
      </div>

      {/* Full-width action footer */}
      {(submission.status === "pending" || submission.status === "flagged") && (
        <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:flex-wrap">
          <Button size="sm" variant="outline" className="col-span-2 sm:col-span-1" onClick={() => setSelectedSubmission(submission)}>
            <Eye className="size-3.5" />Review
          </Button>
          <Button size="sm" variant="success" onClick={() => { setSelectedSubmission(submission); setReviewAction("approve"); }}>
            <CheckCircle className="size-3.5" />Approve
          </Button>
          <Button size="sm" variant="destructive" onClick={() => { setSelectedSubmission(submission); setReviewAction("reject"); }}>
            <XCircle className="size-3.5" />Reject
          </Button>
        </div>
      )}
    </Card>
  );

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={FileText}
        title="Submissions"
        description="Approve user task proofs, manage flagged work, and reject with reusable reason templates."
      />
      <SearchInput
        placeholder="Search by user or task..."
        value={searchQuery}
        onValueChange={setSearchQuery}
      />

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <TaskCardSkeleton key={i} />
          ))}
        </div>
      )}
      {!isLoading && loadError && (
        <Card className="gap-0 p-4">
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <p className="text-sm text-destructive-text">Failed to load submissions.</p>
            <Button size="sm" variant="outline" onClick={retryLoad}>Retry</Button>
          </div>
        </Card>
      )}

      <BulkActionBar
        count={selectedSubmissions.length}
        itemLabel={selectedSubmissions.length === 1 ? "submission selected" : "submissions selected"}
        onClear={() => setSelectedSubmissions([])}
      >
        <Button size="sm" variant="success" onClick={handleBulkApprove}>
          <CheckCircle className="size-3.5" />Approve All
        </Button>
        <Button size="sm" variant="destructive" onClick={() => setShowBulkRejectConfirm(true)}>
          <XCircle className="size-3.5" />Reject All
        </Button>
      </BulkActionBar>

      <Tabs defaultValue="pending">
        <TabsList variant="scrollable">
          <TabsTrigger value="pending">Pending ({pendingList.length})</TabsTrigger>
          <TabsTrigger value="approved">Approved ({approvedList.length})</TabsTrigger>
          <TabsTrigger value="rejected">Rejected ({rejectedList.length})</TabsTrigger>
          <TabsTrigger value="flagged">Flagged ({flaggedList.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pendingList.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/50 px-3 py-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium tabular-nums">
                <Checkbox
                  checked={pendingList.length > 0 && pendingList.every((s) => selectedSubmissions.includes(s.id))}
                  onCheckedChange={(chk) => setSelectedSubmissions(chk ? pendingList.map((s) => s.id) : [])}
                  aria-label="Select all pending submissions"
                />
                <span>Select all pending ({pendingList.length})</span>
              </label>
            </div>
          )}
          {pendingList.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={CheckCircle}
                title="No pending submissions"
                description="Submitted task proofs awaiting review will appear here."
              />
            </Card>
          ) : (
            pendingList.map((s) => <SubmissionCard key={s.id} submission={s} showCheckbox />)
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-4 space-y-3">
          {approvedList.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={CheckCircle}
                title="No approved submissions"
                description="Approved task proofs will appear here."
              />
            </Card>
          ) : (
            approvedList.map((s) => (
              <Card key={s.id} className="gap-0 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className="shrink-0"><AvatarFallback>{s.userAvatar}</AvatarFallback></Avatar>
                    <div className="min-w-0">
                      <p className="font-medium">{s.userName}</p>
                      <p className="text-sm text-muted-foreground">{s.taskTitle}</p>
                      <p className="mt-1 text-xs tabular-nums text-muted-foreground">Agent: {s.agentName} • {s.submittedAt}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-left sm:text-right">
                    <p className="font-semibold tabular-nums text-success-text">${s.rewardUSD.toFixed(2)}</p>
                    <Badge variant="outline" className="mt-1 bg-success/10 text-success-text border-success/30">Approved</Badge>
                  </div>
                </div>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="rejected" className="mt-4 space-y-3">
          {rejectedList.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={XCircle}
                title="No rejected submissions"
                description="Rejected task proofs will appear here."
              />
            </Card>
          ) : (
            rejectedList.map((s) => <SubmissionCard key={s.id} submission={s} />)
          )}
        </TabsContent>

        <TabsContent value="flagged" className="mt-4 space-y-3">
          {flaggedList.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/50 px-3 py-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium tabular-nums">
                <Checkbox
                  checked={flaggedList.length > 0 && flaggedList.every((s) => selectedSubmissions.includes(s.id))}
                  onCheckedChange={(chk) => setSelectedSubmissions(chk ? flaggedList.map((s) => s.id) : [])}
                  aria-label="Select all flagged submissions"
                />
                <span>Select all flagged ({flaggedList.length})</span>
              </label>
            </div>
          )}
          {flaggedList.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={AlertTriangle}
                title="No flagged submissions"
                description="Flagged task proofs requiring extra review will appear here."
              />
            </Card>
          ) : (
            flaggedList.map((s) => <SubmissionCard key={s.id} submission={s} showCheckbox />)
          )}
        </TabsContent>
      </Tabs>

      {/* Bulk Reject Confirm */}
      <Dialog open={showBulkRejectConfirm} onOpenChange={(open) => { setShowBulkRejectConfirm(open); if (!open) setBulkRejectReason(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {selectedSubmissions.length} submission(s)?</DialogTitle>
            <DialogDescription>This will reject all selected submissions. Users will be notified and no rewards will be credited. This cannot be undone.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="bulk-reject-reason">Reason for rejection</Label>
            <Textarea
              id="bulk-reject-reason"
              placeholder="Enter reason for bulk rejection…"
              value={bulkRejectReason}
              onChange={(e) => setBulkRejectReason(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowBulkRejectConfirm(false); setBulkRejectReason(""); }}>Cancel</Button>
            <Button variant="destructive" onClick={handleBulkReject}>Reject All</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Proof Dialog */}
      <Dialog open={selectedSubmission !== null && reviewAction === null} onOpenChange={() => setSelectedSubmission(null)}>
        <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
            <DialogTitle>Review Submission</DialogTitle>
            <DialogDescription>View submitted proof and user notes</DialogDescription>
          </DialogHeader>
          {selectedSubmission && (
            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <Avatar className="shrink-0"><AvatarFallback>{selectedSubmission.userAvatar}</AvatarFallback></Avatar>
                <div className="min-w-0">
                  <p className="truncate font-medium">{selectedSubmission.userName}</p>
                  <p className="break-words text-sm text-muted-foreground">{selectedSubmission.taskTitle}</p>
                </div>
              </div>
              <div>
                <Label>Submitted Proof</Label>
                <img src={selectedSubmission.proof} alt="Proof" className="mt-2 max-h-[55dvh] w-full rounded-lg border bg-muted/30 object-contain" />
              </div>
              {selectedSubmission.note && (
                <div>
                  <Label>User Note</Label>
                  <p className="mt-2 break-words text-sm text-muted-foreground">{selectedSubmission.note}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="shrink-0 gap-2 border-t bg-card px-4 py-3 sm:px-6">
            <Button variant="outline" onClick={() => setSelectedSubmission(null)}>Close</Button>
            <Button variant="destructive" onClick={() => setReviewAction("reject")}>Reject</Button>
            <Button variant="success" onClick={() => setReviewAction("approve")}>Approve</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Action Dialog */}
      <Dialog open={reviewAction !== null} onOpenChange={() => { setReviewAction(null); setNote(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewAction === "approve" ? "Approve Submission" : "Reject Submission"}</DialogTitle>
            <DialogDescription>
              {reviewAction === "approve" ? "Confirm to credit reward to user and charge agent" : "Provide a reason for rejecting this submission"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {reviewAction === "approve" ? (
              <p className="text-sm text-muted-foreground">Reward will be credited to user. Agent budget was reserved at task creation; this approval consumes one slot.</p>
            ) : (
              <div className="space-y-3">
                <Label htmlFor="submission-reject-reason">Reason for Rejection</Label>
                <Select value="" onValueChange={(v) => setNote(v)}>
                  <SelectTrigger aria-label="Rejection reason template"><SelectValue placeholder="Pick a template (optional)" /></SelectTrigger>
                  <SelectContent>
                    {SUBMISSION_REJECTION_TEMPLATES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Textarea id="submission-reject-reason" placeholder="Explain why..." value={note} onChange={(e) => setNote(e.target.value)} rows={4} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReviewAction(null); setNote(""); }}>Cancel</Button>
            <Button variant={reviewAction === "approve" ? "success" : "destructive"} onClick={handleReview} disabled={isProcessing}>
              {isProcessing ? "Processing…" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}