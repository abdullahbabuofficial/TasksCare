import { useState } from "react";
import { Search, CheckCircle, XCircle, Eye, AlertTriangle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Checkbox } from "../../components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "../../components/ui/dialog";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { toast } from "sonner";

export function AdminSubmissions() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubmissions, setSelectedSubmissions] = useState<string[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<any>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const [showBulkRejectConfirm, setShowBulkRejectConfirm] = useState(false);

  const submissions = [
    { id: "s1", taskTitle: "Install CashFlow App", userName: "Abdullah Mamun", userAvatar: "A", agentName: "Agent One BD", reward: 0.5, submittedAt: "2026-04-26 10:30 AM", proof: "https://placehold.co/600x400/3d8bff/white?text=Screenshot", note: "Completed all steps", status: "pending", fraudRisk: "low" },
    { id: "s2", taskTitle: "YouTube Subscribe", userName: "Rakib Hasan", userAvatar: "R", agentName: "Digital Task Hub", reward: 0.3, submittedAt: "2026-04-26 09:15 AM", proof: "https://placehold.co/600x400/10b981/white?text=Screenshot", note: "", status: "pending", fraudRisk: "medium" },
    { id: "s3", taskTitle: "Facebook Page Like", userName: "Yasin Ahmed", userAvatar: "Y", agentName: "Agent One BD", reward: 0.25, submittedAt: "2026-04-25 03:20 PM", proof: "https://placehold.co/600x400/34d399/white?text=Screenshot", note: "Done successfully", status: "approved", fraudRisk: "low" },
    { id: "s4", taskTitle: "Instagram Follow", userName: "Tanvir Islam", userAvatar: "T", agentName: "Digital Task Hub", reward: 0.3, submittedAt: "2026-04-25 02:10 PM", proof: "https://placehold.co/600x400/f59e0b/white?text=Screenshot", note: "Please check", status: "rejected", fraudRisk: "low", rejectionReason: "Screenshot does not show completion" },
    { id: "s5", taskTitle: "Survey Completion", userName: "Nazmul Hasan", userAvatar: "N", agentName: "Agent One BD", reward: 1.5, submittedAt: "2026-04-24 11:00 AM", proof: "https://placehold.co/600x400/ef4444/white?text=Flagged", note: "Completed", status: "flagged", fraudRisk: "high" },
  ];

  // ✅ FIX #1: Apply search + proper tab filtering
  const filtered = (status: string) =>
    submissions.filter((s) => {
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

  const handleBulkApprove = () => { toast.success(`${selectedSubmissions.length} submissions approved`); setSelectedSubmissions([]); };
  const handleBulkReject = () => { toast.success(`${selectedSubmissions.length} submissions rejected`); setSelectedSubmissions([]); setShowBulkRejectConfirm(false); };
  const handleReview = () => {
    toast.success(reviewAction === "approve" ? "Submission approved" : "Submission rejected");
    setSelectedSubmission(null);
    setReviewAction(null);
    setNote("");
  };

  const SubmissionCard = ({ submission, showCheckbox = false }: { submission: any; showCheckbox?: boolean }) => (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        {showCheckbox && (
          <Checkbox
            checked={selectedSubmissions.includes(submission.id)}
            onCheckedChange={(checked) => {
              setSelectedSubmissions(checked
                ? [...selectedSubmissions, submission.id]
                : selectedSubmissions.filter((id) => id !== submission.id));
            }}
          />
        )}
        <Avatar><AvatarFallback>{submission.userAvatar}</AvatarFallback></Avatar>
        <div className="flex-1">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-medium">{submission.userName}</p>
              <p className="text-sm text-muted-foreground">{submission.taskTitle}</p>
              <p className="mt-1 text-xs text-muted-foreground">Agent: {submission.agentName} • {submission.submittedAt}</p>
            </div>
            <div className="text-right">
              <p className="font-semibold text-success">${submission.reward.toFixed(2)}</p>
              {submission.fraudRisk !== "low" && (
                <Badge variant="outline" className="mt-1 bg-warning/10 text-warning">
                  <AlertTriangle className="mr-1 size-3" />{submission.fraudRisk} risk
                </Badge>
              )}
            </div>
          </div>
          {submission.note && <p className="mt-2 text-sm italic text-muted-foreground">"{submission.note}"</p>}
          {submission.rejectionReason && (
            <div className="mt-2 rounded bg-destructive/5 border border-destructive/20 p-2">
              <p className="text-xs text-destructive">{submission.rejectionReason}</p>
            </div>
          )}
          {(submission.status === "pending" || submission.status === "flagged") && (
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="outline" className="gap-2" onClick={() => setSelectedSubmission(submission)}>
                <Eye className="size-3.5" />Review
              </Button>
              <Button size="sm" className="gap-2" onClick={() => { setSelectedSubmission(submission); setReviewAction("approve"); }}>
                <CheckCircle className="size-3.5" />Approve
              </Button>
              <Button size="sm" variant="destructive" className="gap-2" onClick={() => { setSelectedSubmission(submission); setReviewAction("reject"); }}>
                <XCircle className="size-3.5" />Reject
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  );

  return (
    <div className="space-y-4 pb-20 md:pb-6">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search by user or task..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
      </div>

      {selectedSubmissions.length > 0 && (
        <Card className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm font-medium">{selectedSubmissions.length} submissions selected</span>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={handleBulkApprove}><CheckCircle className="mr-1 size-3.5" />Approve All</Button>
              <Button size="sm" variant="destructive" onClick={() => setShowBulkRejectConfirm(true)}><XCircle className="mr-1 size-3.5" />Reject All</Button>
            </div>
          </div>
        </Card>
      )}

      <Tabs defaultValue="pending">
        <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/50 p-1 lg:grid lg:grid-cols-4">
          <TabsTrigger value="pending" className="whitespace-nowrap">Pending ({pendingList.length})</TabsTrigger>
          <TabsTrigger value="approved" className="whitespace-nowrap">Approved ({approvedList.length})</TabsTrigger>
          <TabsTrigger value="rejected" className="whitespace-nowrap">Rejected ({rejectedList.length})</TabsTrigger>
          <TabsTrigger value="flagged" className="whitespace-nowrap">Flagged ({flaggedList.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pendingList.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No pending submissions</p>
          ) : (
            pendingList.map((s) => <SubmissionCard key={s.id} submission={s} showCheckbox />)
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-4 space-y-3">
          {approvedList.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No approved submissions</p>
          ) : (
            approvedList.map((s) => (
              <Card key={s.id} className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar><AvatarFallback>{s.userAvatar}</AvatarFallback></Avatar>
                    <div>
                      <p className="font-medium">{s.userName}</p>
                      <p className="text-sm text-muted-foreground">{s.taskTitle}</p>
                      <p className="mt-1 text-xs text-muted-foreground">Agent: {s.agentName} • {s.submittedAt}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-success">${s.reward.toFixed(2)}</p>
                    <Badge variant="outline" className="mt-1 bg-success/10 text-success">Approved</Badge>
                  </div>
                </div>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="rejected" className="mt-4 space-y-3">
          {rejectedList.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No rejected submissions</p>
          ) : (
            rejectedList.map((s) => <SubmissionCard key={s.id} submission={s} />)
          )}
        </TabsContent>

        <TabsContent value="flagged" className="mt-4 space-y-3">
          {flaggedList.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No flagged submissions</p>
          ) : (
            flaggedList.map((s) => <SubmissionCard key={s.id} submission={s} />)
          )}
        </TabsContent>
      </Tabs>

      {/* Bulk Reject Confirm */}
      <ConfirmDialog
        open={showBulkRejectConfirm}
        onOpenChange={setShowBulkRejectConfirm}
        title={`Reject ${selectedSubmissions.length} submissions?`}
        description="This will reject all selected submissions. Users will be notified and no rewards will be credited. This cannot be undone."
        confirmLabel="Reject All"
        onConfirm={handleBulkReject}
      />

      {/* View Proof Dialog */}
      <Dialog open={selectedSubmission !== null && reviewAction === null} onOpenChange={() => setSelectedSubmission(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Review Submission</DialogTitle>
            <DialogDescription>View submitted proof and user notes</DialogDescription>
          </DialogHeader>
          {selectedSubmission && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar><AvatarFallback>{selectedSubmission.userAvatar}</AvatarFallback></Avatar>
                <div>
                  <p className="font-medium">{selectedSubmission.userName}</p>
                  <p className="text-sm text-muted-foreground">{selectedSubmission.taskTitle}</p>
                </div>
              </div>
              <div>
                <Label>Submitted Proof</Label>
                <img src={selectedSubmission.proof} alt="Proof" className="mt-2 w-full rounded-lg border" />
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
            <Button variant="outline" onClick={() => setSelectedSubmission(null)}>Close</Button>
            <Button variant="destructive" onClick={() => setReviewAction("reject")}>Reject</Button>
            <Button onClick={() => setReviewAction("approve")}>Approve</Button>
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
              <p className="text-sm text-muted-foreground">Reward will be credited to user and agent will be charged.</p>
            ) : (
              <div>
                <Label>Reason for Rejection</Label>
                <Textarea placeholder="Explain why..." value={note} onChange={(e) => setNote(e.target.value)} className="mt-2" rows={4} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReviewAction(null); setNote(""); }}>Cancel</Button>
            <Button variant={reviewAction === "approve" ? "default" : "destructive"} onClick={handleReview}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}