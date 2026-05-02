import { useState, useEffect } from "react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { PageHeader } from "../../components/ui/page-header";
import { toast } from "sonner";
import { useApp } from "../../contexts/AppContext";
import {
  approveSubmissionRemote,
  rejectSubmissionRemote,
  fetchSubmissionsForAdmin,
} from "@/lib/api/mutationApi";
import type { Submission } from "@/lib/models";

const SUBMISSION_REJECTION_TEMPLATES: { value: string; label: string }[] = [
  { value: "Proof image is unclear or cropped — please resubmit with the full screen visible.", label: "Proof image unclear / cropped" },
  { value: "Proof does not match the task requirements.", label: "Doesn't match requirements" },
  { value: "Image appears edited or manipulated.", label: "Image edited / manipulated" },
  { value: "This task has already been completed by you on a different account.", label: "Duplicate / multi-accounting" },
  { value: "Account violation detected; submission rejected.", label: "Account violation" },
];

export function AdminSubmissions() {
  const { submissions: contextSubmissions } = useApp();
  const [localSubmissions, setLocalSubmissions] = useState<Submission[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSubmissions, setSelectedSubmissions] = useState<string[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const [showBulkRejectConfirm, setShowBulkRejectConfirm] = useState(false);

  useEffect(() => {
    setIsLoading(true);
    fetchSubmissionsForAdmin()
      .then((data) => setLocalSubmissions(data))
      .catch(() => {
        // Fall back to context submissions if fetch fails
        setLocalSubmissions(contextSubmissions);
      })
      .finally(() => setIsLoading(false));
  }, [contextSubmissions]);

  const _unused = isLoading;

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

  const handleBulkApprove = async () => {
    const ids = [...selectedSubmissions];
    setSelectedSubmissions([]);
    let failed = 0;
    await Promise.all(
      ids.map((id) =>
        approveSubmissionRemote(id)
          .then(() =>
            setLocalSubmissions((prev) =>
              prev.map((s) => (s.id === id ? { ...s, status: "approved" as const } : s))
            )
          )
          .catch(() => { failed++; })
      )
    );
    if (failed > 0) toast.error(`${failed} approval(s) failed`);
    else toast.success(`${ids.length} submissions approved`);
  };

  const handleBulkReject = async () => {
    const ids = [...selectedSubmissions];
    setSelectedSubmissions([]);
    setShowBulkRejectConfirm(false);
    let failed = 0;
    await Promise.all(
      ids.map((id) =>
        rejectSubmissionRemote(id, "Bulk rejected by admin")
          .then(() =>
            setLocalSubmissions((prev) =>
              prev.map((s) => (s.id === id ? { ...s, status: "rejected" as const } : s))
            )
          )
          .catch(() => { failed++; })
      )
    );
    if (failed > 0) toast.error(`${failed} rejection(s) failed`);
    else toast.success(`${ids.length} submissions rejected`);
  };

  const handleReview = async () => {
    if (!selectedSubmission || !reviewAction) return;
    try {
      if (reviewAction === "approve") {
        await approveSubmissionRemote(selectedSubmission.id);
        setLocalSubmissions((prev) =>
          prev.map((s) => (s.id === selectedSubmission.id ? { ...s, status: "approved" as const } : s))
        );
        toast.success("Submission approved");
      } else {
        await rejectSubmissionRemote(selectedSubmission.id, note || "Rejected by admin");
        setLocalSubmissions((prev) =>
          prev.map((s) =>
            s.id === selectedSubmission.id
              ? { ...s, status: "rejected" as const, rejectionReason: note || "Rejected by admin" }
              : s
          )
        );
        toast.success("Submission rejected");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    }
    setSelectedSubmission(null);
    setReviewAction(null);
    setNote("");
  };

  const SubmissionCard = ({ submission, showCheckbox = false }: { submission: Submission; showCheckbox?: boolean }) => (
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
              <p className="font-semibold text-success">${submission.rewardUSD.toFixed(2)}</p>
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
      <PageHeader
        eyebrow="Admin"
        title="Submissions"
        description="Review proof submissions from workers. Approve to credit the worker; reject to refund the slot."
      />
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
                    <p className="font-semibold text-success">${s.rewardUSD.toFixed(2)}</p>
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
            flaggedList.map((s) => <SubmissionCard key={s.id} submission={s} showCheckbox />)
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
              <p className="text-sm text-muted-foreground">Reward will be credited to user. Agent budget was reserved at task creation; this approval consumes one slot.</p>
            ) : (
              <div className="space-y-3">
                <Label>Reason for Rejection</Label>
                <Select value="" onValueChange={(v) => setNote(v)}>
                  <SelectTrigger><SelectValue placeholder="Pick a template (optional)" /></SelectTrigger>
                  <SelectContent>
                    {SUBMISSION_REJECTION_TEMPLATES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Textarea placeholder="Explain why..." value={note} onChange={(e) => setNote(e.target.value)} rows={4} />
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