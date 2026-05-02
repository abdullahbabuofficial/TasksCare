import { useState, useEffect } from "react";
import { CheckCircle, XCircle, Eye } from "lucide-react";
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
import { toast } from "sonner";
import { useApp } from "../../contexts/AppContext";
import {
  fetchSubmissionsForAgent,
  agentApproveSubmissionRemote,
  agentRejectSubmissionRemote,
} from "@/lib/api/mutationApi";
import type { Submission } from "@/lib/models";

export function AgentReviews() {
  const { user } = useApp();
  const [localSubmissions, setLocalSubmissions] = useState<Submission[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");

  useEffect(() => {
    if (!user.id) return;
    void fetchSubmissionsForAgent(user.id).then((data) => setLocalSubmissions(data));
  }, [user.id]);

  const pendingList = localSubmissions.filter(s => s.status === "pending");
  const approvedList = localSubmissions.filter(s => s.status === "approved");
  const rejectedList = localSubmissions.filter(s => s.status === "rejected");

  const handleReview = async () => {
    if (!selectedSubmission) return;
    if (reviewAction === "reject" && !rejectionReason) {
      toast.error("Please provide rejection reason");
      return;
    }
    try {
      if (reviewAction === "approve") {
        await agentApproveSubmissionRemote(selectedSubmission.id);
        setLocalSubmissions((prev) =>
          prev.map((s) => s.id === selectedSubmission.id ? { ...s, status: "approved" as const } : s)
        );
        toast.success("Submission approved. Reward credited to worker, balance debited from your wallet.");
      } else {
        await agentRejectSubmissionRemote(selectedSubmission.id, rejectionReason);
        setLocalSubmissions((prev) =>
          prev.map((s) => s.id === selectedSubmission.id ? { ...s, status: "rejected" as const, rejectionReason } : s)
        );
        toast.success("Submission rejected. User notified.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setSelectedSubmission(null);
      setReviewAction(null);
      setRejectionReason("");
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <Card className="p-4">
        <Tabs defaultValue="pending">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="pending">Pending ({pendingList.length})</TabsTrigger>
            <TabsTrigger value="approved">Approved ({approvedList.length})</TabsTrigger>
            <TabsTrigger value="rejected">Rejected ({rejectedList.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="mt-4 space-y-3">
            {/* ✅ FIX #35: Show only pending items in pending tab */}
            {pendingList.map((submission) => (
              <Card key={submission.id} className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar>
                    <AvatarFallback>{submission.userAvatar}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-medium">{submission.userName}</p>
                        <p className="text-sm text-muted-foreground">{submission.taskTitle}</p>
                      </div>
                      <Badge variant="outline" className="bg-warning/10 text-warning">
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
                    <div className="mt-3 flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-2"
                        onClick={() => setSelectedSubmission(submission)}
                      >
                        <Eye className="size-3.5" />
                        Review
                      </Button>
                      <Button
                        size="sm"
                        className="gap-2"
                        onClick={() => {
                          setSelectedSubmission(submission);
                          setReviewAction("approve");
                        }}
                      >
                        <CheckCircle className="size-3.5" />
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
                        <XCircle className="size-3.5" />
                        Reject
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="approved" className="mt-4 space-y-3">
            {approvedList.map((submission) => (
              <Card key={submission.id} className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar>
                    <AvatarFallback>{submission.userAvatar}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-medium">{submission.userName}</p>
                        <p className="text-sm text-muted-foreground">{submission.taskTitle}</p>
                      </div>
                      <Badge variant="outline" className="bg-success/10 text-success">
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
            {rejectedList.map((submission) => (
              <Card key={submission.id} className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar>
                    <AvatarFallback>{submission.userAvatar}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-medium">{submission.userName}</p>
                        <p className="text-sm text-muted-foreground">{submission.taskTitle}</p>
                      </div>
                      <Badge variant="outline" className="bg-destructive/10 text-destructive">
                        Rejected
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Submitted {submission.submittedAt}
                    </p>
                    {submission.rejectionReason && (
                      <div className="mt-3 rounded-lg bg-destructive/5 border border-destructive/20 p-3">
                        <p className="text-xs font-medium text-destructive">Rejection Reason:</p>
                        <p className="mt-1 text-sm text-muted-foreground">{submission.rejectionReason}</p>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      </Card>

      <Dialog
        open={selectedSubmission !== null && reviewAction === null}
        onOpenChange={() => setSelectedSubmission(null)}
      >
        <DialogContent className="max-w-2xl">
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
              <XCircle className="size-4" />
              Reject
            </Button>
            <Button className="gap-2" onClick={() => setReviewAction("approve")}>
              <CheckCircle className="size-4" />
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
              variant={reviewAction === "approve" ? "default" : "destructive"}
              onClick={handleReview}
            >
              Confirm {reviewAction === "approve" ? "Approval" : "Rejection"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}