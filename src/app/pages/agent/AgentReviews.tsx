import { useState, useEffect, useCallback } from "react";
import { CheckCircle, XCircle, Eye, Loader2, Clock, Flag, AlertTriangle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Textarea } from "../../components/ui/textarea";
import { Label } from "../../components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../../components/ui/dialog";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { EmptyState } from "../../components/EmptyState";
import { toast } from "sonner";
import { useApp } from "../../contexts/AppContext";
import {
  fetchSubmissionsForAgent,
  agentApproveSubmissionRemote,
  agentRejectSubmissionRemote,
} from "@/lib/api/mutationApi";
import type { Submission } from "@/lib/models";

export function AgentReviews() {
  const { user, refreshTasks, refreshSubmissions, refreshProfile } = useApp();
  const [localSubmissions, setLocalSubmissions] = useState<Submission[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isReviewing, setIsReviewing] = useState(false);
  const [loadError, setLoadError] = useState("");

  const loadSubmissions = useCallback(async () => {
    if (!user.id) {
      setLocalSubmissions([]);
      setLoadError("");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError("");

    try {
      const data = await fetchSubmissionsForAgent(user.id);
      setLocalSubmissions(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load submissions");
    } finally {
      setIsLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    void loadSubmissions();
  }, [loadSubmissions]);

  const refreshAfterReview = async () => {
    await loadSubmissions();
    void refreshTasks();
    void refreshSubmissions();
    void refreshProfile();
  };

  const pendingList = localSubmissions.filter((s) => s.status === "pending");
  const flaggedList = localSubmissions.filter((s) => s.status === "flagged");
  const approvedList = localSubmissions.filter((s) => s.status === "approved");
  const rejectedList = localSubmissions.filter((s) => s.status === "rejected");

  const handleReview = async () => {
    if (!selectedSubmission || isReviewing) return;
    if (reviewAction === "reject" && !rejectionReason.trim()) {
      toast.error("Please provide rejection reason");
      return;
    }
    setIsReviewing(true);
    try {
      if (reviewAction === "approve") {
        await agentApproveSubmissionRemote(selectedSubmission.id);
        toast.success("Submission approved. Reward credited to the worker.");
      } else {
        await agentRejectSubmissionRemote(selectedSubmission.id, rejectionReason.trim());
        toast.success("Submission rejected. User notified.");
      }
      await refreshAfterReview();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setIsReviewing(false);
      setSelectedSubmission(null);
      setReviewAction(null);
      setRejectionReason("");
    }
  };

  const renderReviewableCard = (submission: Submission, isFlagged = false) => (
    <Card key={submission.id} className="gap-0 p-3.5 sm:p-4">
      <div className="flex items-start gap-3">
        <Avatar className="size-9 shrink-0 sm:size-10">
          <AvatarFallback>{submission.userAvatar}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{submission.userName}</p>
              <p className="truncate text-sm text-muted-foreground">{submission.taskTitle}</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {isFlagged ? (
                <Badge
                  variant="outline"
                  className="border-destructive/30 bg-destructive/10 text-destructive-text"
                >
                  <Flag className="mr-1 size-3" aria-hidden="true" />
                  Flagged
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-warning/20 bg-warning/10 text-warning-text"
                >
                  Pending
                </Badge>
              )}
              {submission.fraudRisk && (
                <Badge
                  variant="outline"
                  className={
                    submission.fraudRisk === "high"
                      ? "border-destructive/30 text-destructive-text"
                      : submission.fraudRisk === "medium"
                        ? "border-warning/30 text-warning-text"
                        : "border-success/30 text-success-text"
                  }
                >
                  {submission.fraudRisk} risk
                </Badge>
              )}
            </div>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Submitted {submission.submittedAt}
          </p>
          {submission.note && (
            <p className="mt-2 break-words text-sm italic text-muted-foreground">
              &ldquo;{submission.note}&rdquo;
            </p>
          )}
        </div>
      </div>

      {isFlagged ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button
            size="sm"
            variant="outline"
            className="w-full gap-2 sm:w-auto"
            onClick={() => setSelectedSubmission(submission)}
          >
            <Eye className="size-3.5" aria-hidden="true" />
            View Proof
          </Button>
          <Badge
            variant="outline"
            className="w-fit border-warning/30 bg-warning/10 text-warning-text"
          >
            Under Admin Review
          </Badge>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Button
            size="sm"
            variant="outline"
            className="col-span-2 gap-2 sm:col-span-1 sm:w-auto"
            onClick={() => setSelectedSubmission(submission)}
          >
            <Eye className="size-3.5" aria-hidden="true" />
            Review
          </Button>
          <Button
            size="sm"
            variant="success"
            className="gap-2"
            onClick={() => {
              setSelectedSubmission(submission);
              setReviewAction("approve");
            }}
          >
            <CheckCircle className="size-3.5" aria-hidden="true" />
            Approve
          </Button>
          <Button
            size="sm"
            variant="destructive"
            className="gap-2"
            onClick={() => {
              setSelectedSubmission(submission);
              setReviewAction("reject");
            }}
          >
            <XCircle className="size-3.5" aria-hidden="true" />
            Reject
          </Button>
        </div>
      )}
    </Card>
  );

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        title="Submission Reviews"
        description="Verify worker proofs, resolve flagged submissions, and approve payouts"
        icon={CheckCircle}
      />

      {loadError && (
        <Card role="alert" className="gap-0 border-destructive/30 bg-destructive/10 p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-sm text-destructive-text">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <Button size="sm" variant="outline" className="w-full sm:w-auto" onClick={() => void loadSubmissions()} disabled={isLoading}>
              Retry
            </Button>
          </div>
        </Card>
      )}

      {isLoading ? (
        <Card className="gap-0 p-4">
          <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground" role="status">
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
            Loading submissions…
          </div>
        </Card>
      ) : loadError && localSubmissions.length === 0 ? (
        <Card className="gap-0 p-4">
          <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-muted-foreground">Could not load submissions.</p>
            <Button variant="outline" onClick={() => void loadSubmissions()}>
              Retry
            </Button>
          </div>
        </Card>
      ) : (
        <Tabs defaultValue="pending">
          <TabsList variant="scrollable">
            <TabsTrigger
              value="pending"
              className="gap-1.5"
              aria-label={`Pending (${pendingList.length})`}
            >
              <span>Pending</span>
              <Badge
                variant="outline"
                aria-hidden="true"
                className={
                  pendingList.length > 0
                    ? "border-warning/30 bg-warning/10 px-1.5 py-0 text-[11px] tabular-nums text-warning-text"
                    : "px-1.5 py-0 text-[11px] tabular-nums text-muted-foreground"
                }
              >
                {pendingList.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="flagged"
              className="gap-1.5"
              aria-label={`Flagged (${flaggedList.length})`}
            >
              <span>Flagged</span>
              <Badge
                variant="outline"
                aria-hidden="true"
                className={
                  flaggedList.length > 0
                    ? "border-destructive/30 bg-destructive/10 px-1.5 py-0 text-[11px] tabular-nums text-destructive-text"
                    : "px-1.5 py-0 text-[11px] tabular-nums text-muted-foreground"
                }
              >
                {flaggedList.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="approved"
              className="gap-1.5"
              aria-label={`Approved (${approvedList.length})`}
            >
              <span>Approved</span>
              <Badge
                variant="outline"
                aria-hidden="true"
                className="px-1.5 py-0 text-[11px] tabular-nums text-muted-foreground"
              >
                {approvedList.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="rejected"
              className="gap-1.5"
              aria-label={`Rejected (${rejectedList.length})`}
            >
              <span>Rejected</span>
              <Badge
                variant="outline"
                aria-hidden="true"
                className="px-1.5 py-0 text-[11px] tabular-nums text-muted-foreground"
              >
                {rejectedList.length}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="mt-4 space-y-3">
            {pendingList.length === 0 ? (
              <EmptyState
                compact
                icon={Clock}
                title="No pending submissions"
                description="Worker submissions awaiting your review will appear here."
              />
            ) : pendingList.map((submission) => renderReviewableCard(submission, false))}
          </TabsContent>

          <TabsContent value="flagged" className="mt-4 space-y-3">
            {flaggedList.length === 0 ? (
              <EmptyState
                compact
                icon={Flag}
                title="No flagged submissions"
                description="Submissions flagged for closer review will appear here."
              />
            ) : flaggedList.map((submission) => renderReviewableCard(submission, true))}
          </TabsContent>

          <TabsContent value="approved" className="mt-4 space-y-3">
            {approvedList.length === 0 ? (
              <EmptyState
                compact
                icon={CheckCircle}
                title="No approved submissions"
                description="Submissions you approve will be listed here."
              />
            ) : approvedList.map((submission) => (
              <Card key={submission.id} className="gap-0 p-3.5 sm:p-4">
                <div className="flex items-start gap-3">
                  <Avatar className="size-9 shrink-0 sm:size-10">
                    <AvatarFallback>{submission.userAvatar}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{submission.userName}</p>
                        <p className="truncate text-sm text-muted-foreground">{submission.taskTitle}</p>
                      </div>
                      <Badge variant="outline" className="shrink-0 border-success/20 bg-success/10 text-success-text">
                        Approved
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Submitted {submission.submittedAt}
                    </p>
                    {submission.note && (
                      <p className="mt-2 break-words text-sm italic text-muted-foreground">
                        &ldquo;{submission.note}&rdquo;
                      </p>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="rejected" className="mt-4 space-y-3">
            {rejectedList.length === 0 ? (
              <EmptyState
                compact
                icon={XCircle}
                title="No rejected submissions"
                description="Submissions you reject will be listed here."
              />
            ) : rejectedList.map((submission) => (
              <Card key={submission.id} className="gap-0 p-3.5 sm:p-4">
                <div className="flex items-start gap-3">
                  <Avatar className="size-9 shrink-0 sm:size-10">
                    <AvatarFallback>{submission.userAvatar}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{submission.userName}</p>
                        <p className="truncate text-sm text-muted-foreground">{submission.taskTitle}</p>
                      </div>
                      <Badge variant="outline" className="shrink-0 border-destructive/20 bg-destructive/10 text-destructive-text">
                        Rejected
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Submitted {submission.submittedAt}
                    </p>
                    {submission.rejectionReason && (
                      <div className="mt-3 rounded-lg border border-destructive/20 bg-destructive/5 p-3">
                        <p className="text-xs font-medium text-destructive-text">Rejection Reason:</p>
                        <p className="mt-1 break-words text-sm text-muted-foreground">{submission.rejectionReason}</p>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      )}

      <Dialog
        open={selectedSubmission !== null && reviewAction === null}
        onOpenChange={() => setSelectedSubmission(null)}
      >
        <DialogContent className="flex max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b border-border/80 px-4 py-3.5 pr-12 sm:px-6 sm:py-4">
            <DialogTitle>Review Submission</DialogTitle>
            <DialogDescription>View submitted proof and user notes</DialogDescription>
          </DialogHeader>
          {selectedSubmission && (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <Avatar className="shrink-0">
                  <AvatarFallback>{selectedSubmission.userAvatar}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{selectedSubmission.userName}</p>
                  <p className="truncate text-sm text-muted-foreground">{selectedSubmission.taskTitle}</p>
                </div>
              </div>
              <div>
                <p className="text-sm font-medium">Submitted Proof</p>
                {selectedSubmission.proof ? (
                  <img
                    src={selectedSubmission.proof}
                    alt={`Proof submitted by ${selectedSubmission.userName}`}
                    className="mt-2 max-h-[45dvh] w-full rounded-lg border bg-muted/30 object-contain"
                  />
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">No proof image attached.</p>
                )}
              </div>
              {selectedSubmission.note && (
                <div>
                  <p className="text-sm font-medium">User Note</p>
                  <p className="mt-2 break-words text-sm text-muted-foreground">{selectedSubmission.note}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="shrink-0 flex-col gap-2 border-t border-border/80 bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-6 sm:py-4">
            {selectedSubmission?.status !== "flagged" && (
              <div className="grid grid-cols-2 gap-2 sm:order-2 sm:flex sm:items-center">
                <Button
                  variant="destructive"
                  className="gap-2"
                  onClick={() => setReviewAction("reject")}
                >
                  <XCircle className="size-4" aria-hidden="true" />
                  Reject
                </Button>
                <Button
                  variant="success"
                  className="gap-2"
                  onClick={() => setReviewAction("approve")}
                >
                  <CheckCircle className="size-4" aria-hidden="true" />
                  Approve
                </Button>
              </div>
            )}
            <Button
              variant="outline"
              className="w-full sm:order-1 sm:w-auto"
              onClick={() => setSelectedSubmission(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={reviewAction !== null}
        onOpenChange={() => {
          setReviewAction(null);
          setSelectedSubmission(null);
          setRejectionReason("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {reviewAction === "approve" ? "Approve Submission" : "Reject Submission"}
            </DialogTitle>
            <DialogDescription>
              {reviewAction === "approve"
                ? "Confirm to credit reward to user wallet and mark task as completed"
                : "Provide a reason for rejecting this submission"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {reviewAction === "approve" ? (
              <p className="text-sm text-muted-foreground">
                Confirming this will credit the reward to user's wallet and mark the task as completed.
              </p>
            ) : (
              <div>
                <Label htmlFor="reject-reason">
                  Rejection Reason <span className="text-destructive-text">*</span>
                </Label>
                <Textarea
                  id="reject-reason"
                  aria-required="true"
                  required
                  placeholder="Explain why this submission is rejected..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="mt-2"
                  rows={4}
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setReviewAction(null);
                setRejectionReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant={reviewAction === "approve" ? "success" : "destructive"}
              onClick={handleReview}
              disabled={isReviewing || (reviewAction === "reject" && !rejectionReason.trim())}
            >
              {isReviewing ? "Processing…" : `Confirm ${reviewAction === "approve" ? "Approval" : "Rejection"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}