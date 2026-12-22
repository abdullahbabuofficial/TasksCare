import { useState, useEffect, useCallback } from "react";
import { CheckCircle, XCircle, Eye, Loader2, Clock } from "lucide-react";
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

  const pendingList = localSubmissions.filter(s => s.status === "pending");
  const approvedList = localSubmissions.filter(s => s.status === "approved");
  const rejectedList = localSubmissions.filter(s => s.status === "rejected");

  const handleReview = async () => {
    if (!selectedSubmission || isReviewing) return;
    if (reviewAction === "reject" && !rejectionReason) {
      toast.error("Please provide rejection reason");
      return;
    }
    setIsReviewing(true);
    try {
      if (reviewAction === "approve") {
        await agentApproveSubmissionRemote(selectedSubmission.id);
        toast.success("Submission approved. Reward credited to the worker.");
      } else {
        await agentRejectSubmissionRemote(selectedSubmission.id, rejectionReason);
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

  return (
    <PageContainer variant="dashboard">
      {loadError && (
        <Card className="border-warning/40 bg-warning/10 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-warning-text">{loadError}</p>
            <Button size="sm" variant="outline" onClick={() => void loadSubmissions()} disabled={isLoading}>
              Retry
            </Button>
          </div>
        </Card>
      )}

      <Card className="p-4">
        {isLoading ? (
          <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
            Loading submissions…
          </div>
        ) : loadError && localSubmissions.length === 0 ? (
          <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-muted-foreground">Could not load submissions.</p>
            <Button variant="outline" onClick={() => void loadSubmissions()}>
              Retry
            </Button>
          </div>
        ) : (
          <Tabs defaultValue="pending">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="pending">Pending ({pendingList.length})</TabsTrigger>
              <TabsTrigger value="approved">Approved ({approvedList.length})</TabsTrigger>
              <TabsTrigger value="rejected">Rejected ({rejectedList.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="mt-4 space-y-3">
              {pendingList.length === 0 ? (
                <EmptyState
                  compact
                  icon={Clock}
                  title="No pending submissions"
                  description="Worker submissions awaiting your review will appear here."
                />
              ) : pendingList.map((submission) => (
                <Card key={submission.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar className="shrink-0">
                      <AvatarFallback>{submission.userAvatar}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium">{submission.userName}</p>
                          <p className="truncate text-sm text-muted-foreground">{submission.taskTitle}</p>
                        </div>
                        <Badge variant="outline" className="shrink-0 border-warning/20 bg-warning/10 text-warning-text">
                          Pending
                        </Badge>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Submitted {submission.submittedAt}
                      </p>
                      {submission.note && (
                        <p className="mt-2 text-sm text-muted-foreground italic">
                          "{submission.note}"
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-2"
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
                    </div>
                  </div>
                </Card>
              ))}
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
                <Card key={submission.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar className="shrink-0">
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
                      <p className="mt-2 text-xs text-muted-foreground">
                        Submitted {submission.submittedAt}
                      </p>
                      {submission.note && (
                        <p className="mt-2 text-sm text-muted-foreground italic">
                          "{submission.note}"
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
                <Card key={submission.id} className="p-4">
                  <div className="flex items-start gap-3">
                    <Avatar className="shrink-0">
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
                      <p className="mt-2 text-xs text-muted-foreground">
                        Submitted {submission.submittedAt}
                      </p>
                      {submission.rejectionReason && (
                        <div className="mt-3 rounded-lg border border-destructive/20 bg-destructive/5 p-3">
                          <p className="text-xs font-medium text-destructive-text">Rejection Reason:</p>
                          <p className="mt-1 text-sm text-muted-foreground">{submission.rejectionReason}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </TabsContent>
          </Tabs>
        )}
      </Card>

      <Dialog
        open={selectedSubmission !== null && reviewAction === null}
        onOpenChange={() => setSelectedSubmission(null)}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Review Submission</DialogTitle>
            <DialogDescription>View submitted proof and user notes</DialogDescription>
          </DialogHeader>
          {selectedSubmission && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar>
                  <AvatarFallback>{selectedSubmission.userAvatar}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium">{selectedSubmission.userName}</p>
                  <p className="text-sm text-muted-foreground">{selectedSubmission.taskTitle}</p>
                </div>
              </div>
              <div>
                <Label>Submitted Proof</Label>
                <img
                  src={selectedSubmission.proof}
                  alt="Proof"
                  className="mt-2 w-full rounded-lg border"
                />
              </div>
              {selectedSubmission.note && (
                <div>
                  <Label>User Note</Label>
                  <p className="mt-2 text-sm text-muted-foreground">{selectedSubmission.note}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSelectedSubmission(null)}>
              Close
            </Button>
            <Button
              variant="destructive"
              className="gap-2"
              onClick={() => setReviewAction("reject")}
            >
              <XCircle className="size-4" aria-hidden="true" />
              Reject
            </Button>
            <Button variant="success" className="gap-2" onClick={() => setReviewAction("approve")}>
              <CheckCircle className="size-4" aria-hidden="true" />
              Approve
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
                <Label>Rejection Reason</Label>
                <Textarea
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
              disabled={isReviewing}
            >
              {isReviewing ? "Processing…" : `Confirm ${reviewAction === "approve" ? "Approval" : "Rejection"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}