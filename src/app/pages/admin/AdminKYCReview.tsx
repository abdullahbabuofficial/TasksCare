import { useState, useEffect } from "react";
import {
  Shield, CheckCircle, XCircle, Eye, Clock, User,
  FileText, Camera, CreditCard, Search,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogFooter,
} from "../../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { StatCard } from "../../components/StatCard";
import { toast } from "sonner";
import { approveKYCRemote, rejectKYCRemote, fetchKYCApplications } from "@/lib/api/mutationApi";
import { fetchKycRiskScoreRemote } from "@/lib/api/remoteData";

const KYC_REJECTION_TEMPLATES: { value: string; label: string }[] = [
  { value: "NID document photo is too blurry to verify. Please resubmit with a clearer scan or photo.", label: "Document photo unclear" },
  { value: "Selfie does not match the photo on the NID document.", label: "Selfie doesn't match NID" },
  { value: "Document appears expired or invalid.", label: "Document expired / invalid" },
  { value: "Wrong document type submitted. Please upload a valid government-issued NID.", label: "Wrong document type" },
  { value: "Submitted documents appear to be edited or fraudulent.", label: "Suspected fraudulent documents" },
  { value: "Personal details on the document do not match the account profile.", label: "Details don't match profile" },
];

type KYCStatus = "pending" | "approved" | "rejected";

interface KYCApplication {
  id: string;
  userId: string;
  name: string;
  email: string;
  avatar: string;
  role: "user" | "agent";
  submittedAt: string;
  status: KYCStatus;
  nidFront: string;
  nidBack: string;
  selfie: string;
  nidNumber?: string;
  dob?: string;
  address?: string;
  phone?: string;
  businessName?: string;
  businessType?: string;
  reviewedAt?: string;
  reviewNote?: string;
  riskLabel: "low" | "medium" | "high";
  riskScore: number;
}

function mapKYCRow(row: {
  id: string;
  full_name: string | null;
	  email: string | null;
	  role: string | null;
	  kyc_status: string | null;
  kyc_nid_url: string | null;
  kyc_selfie_url: string | null;
  created_at: string | null;
}): KYCApplication {
  const name = row.full_name || row.email || "User";
  const status: KYCStatus =
    row.kyc_status === "approved" || row.kyc_status === "rejected"
      ? row.kyc_status
      : "pending";
  return {
    id: row.id,
    userId: row.id,
    name,
    email: row.email || "",
    avatar: name.charAt(0).toUpperCase(),
	    role: row.role === "agent" ? "agent" : "user",
    submittedAt: row.created_at ? new Date(row.created_at).toLocaleString() : "",
    status,
    nidFront: row.kyc_nid_url || "",
    nidBack: "",
    selfie: row.kyc_selfie_url || "",
    riskLabel: "low",
    riskScore: 0,
  };
}

async function applyKycRiskScores(rows: KYCApplication[]): Promise<KYCApplication[]> {
  return Promise.all(rows.map(async (row) => {
    try {
      const risk = await fetchKycRiskScoreRemote(row.userId);
      return {
        ...row,
        riskLabel: risk?.scoreLabel ?? row.riskLabel,
        riskScore: risk?.scoreNumeric ?? row.riskScore,
      };
    } catch {
      return row;
    }
  }));
}

export function AdminKYCReview() {
  const [applications, setApplications] = useState<KYCApplication[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [selectedApp, setSelectedApp] = useState<KYCApplication | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [proofLabel, setProofLabel] = useState("");

  useEffect(() => {
    setIsLoading(true);
    setLoadError(false);
    fetchKYCApplications()
      .then((data) => applyKycRiskScores(data.map(mapKYCRow)))
      .then((rows) => setApplications(rows))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false));
  }, []);

  const retryLoad = () => {
    setIsLoading(true);
    setLoadError(false);
    fetchKYCApplications()
      .then((data) => applyKycRiskScores(data.map(mapKYCRow)))
      .then((rows) => setApplications(rows))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false));
  };

  const pending = applications.filter(
    (a) =>
      a.status === "pending" &&
      (searchQuery ? a.name.toLowerCase().includes(searchQuery.toLowerCase()) || (a.nidNumber ?? "").includes(searchQuery) : true) &&
      (roleFilter === "all" || a.role === roleFilter)
  );
  const approved = applications.filter((a) => a.status === "approved");
  const rejected = applications.filter((a) => a.status === "rejected");

  const handleReview = async () => {
    if (!selectedApp || !reviewAction) return;
    if (reviewAction === "reject" && !reviewNote.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    try {
      if (reviewAction === "approve") {
        await approveKYCRemote(selectedApp.userId);
      } else {
        await rejectKYCRemote(selectedApp.userId, reviewNote);
      }
      setApplications((prev) =>
        prev.map((a) =>
          a.id === selectedApp.id
            ? {
                ...a,
                status: reviewAction === "approve" ? "approved" : "rejected",
                reviewNote,
                reviewedAt: new Date().toLocaleString(),
              }
            : a
        )
      );
      toast.success(
        reviewAction === "approve"
          ? `✅ KYC approved for ${selectedApp.name}`
          : `❌ KYC rejected for ${selectedApp.name}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    }
    setSelectedApp(null);
    setReviewAction(null);
    setReviewNote("");
  };

  const KYCCard = ({ app }: { app: KYCApplication }) => (
    <Card className={`p-4 border-l-4 ${app.status === "pending" ? "border-l-warning" : app.status === "approved" ? "border-l-success" : "border-l-destructive"}`}>
      <div className="flex items-start gap-3">
        <Avatar className="size-12">
          <AvatarFallback className={`text-lg ${app.role === "agent" ? "bg-secondary/20 text-secondary" : "bg-primary/10 text-primary"}`}>{app.avatar}</AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-medium">{app.name}</p>
                <Badge variant="outline" className={`capitalize text-xs ${app.role === "agent" ? "border-secondary/30 text-secondary" : ""}`}>{app.role}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{app.email}</p>
              {(app.nidNumber || app.dob) && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {app.nidNumber ? `NID: ${app.nidNumber}` : ""}
                  {app.nidNumber && app.dob ? " • " : ""}
                  {app.dob ? `DOB: ${app.dob}` : ""}
                </p>
              )}
              {app.address && <p className="text-xs text-muted-foreground truncate">{app.address}</p>}
              {app.businessName && (
                <p className="mt-1 text-xs text-muted-foreground">Business: {app.businessName} ({app.businessType})</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">Submitted: {app.submittedAt}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                KYC risk: <span className="font-medium capitalize">{app.riskLabel}</span>{app.riskScore > 0 ? ` (${app.riskScore})` : ""}
              </p>
              {app.reviewNote && (
                <div className={`mt-2 rounded px-3 py-1.5 text-xs ${app.status === "rejected" ? "bg-destructive/5 border border-destructive/20 text-destructive" : "bg-success/5 border border-success/20 text-success"}`}>
                  {app.reviewNote}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
            </div>
          </div>

          <div className="mt-3 flex gap-2 flex-wrap">
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setSelectedApp(app)}>
              <Eye className="size-3.5" /> Review
            </Button>
            {app.status === "pending" && (
              <>
                <Button size="sm" className="gap-1.5 bg-success hover:bg-success/90" onClick={() => { setSelectedApp(app); setReviewAction("approve"); }}>
                  <CheckCircle className="size-3.5" /> Approve
                </Button>
                <Button size="sm" variant="destructive" className="gap-1.5" onClick={() => { setSelectedApp(app); setReviewAction("reject"); }}>
                  <XCircle className="size-3.5" /> Reject
                </Button>
              </>
            )}
            {app.reviewedAt && (
              <span className="ml-auto text-xs text-muted-foreground">Reviewed: {app.reviewedAt}</span>
            )}
          </div>
        </div>
      </div>
    </Card>
  );

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-secondary to-primary p-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              <Shield className="size-6" />
            </div>
            <div>
              <h2 className="font-semibold">KYC Review Center</h2>
              <p className="text-sm opacity-90">Verify identity documents and approve accounts</p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm sm:grid-cols-3">
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-lg font-semibold">{pending.length}</p>
              <p className="text-xs opacity-80">Pending</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-lg font-semibold">{approved.length}</p>
              <p className="text-xs opacity-80">Approved</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-lg font-semibold">{rejected.length}</p>
              <p className="text-xs opacity-80">Rejected</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard icon={Clock} label="Pending Review" value={pending.length.toString()} trend={{ value: "~24h SLA", positive: true }} iconColor="text-warning" iconBgColor="bg-warning/10" />
        <StatCard icon={CheckCircle} label="Approved" value={approved.length.toString()} iconColor="text-success" iconBgColor="bg-success/10" />
        <StatCard icon={XCircle} label="Rejected" value={rejected.length.toString()} iconColor="text-destructive" iconBgColor="bg-destructive/10" />
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by name or NID..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
        </div>
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-full sm:w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Roles</SelectItem>
            <SelectItem value="user">Users</SelectItem>
            <SelectItem value="agent">Agents</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading && (
        <p className="py-6 text-center text-sm text-muted-foreground">Loading KYC applications…</p>
      )}
      {!isLoading && loadError && (
        <Card className="p-4">
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <p className="text-sm text-destructive">Failed to load KYC applications.</p>
            <Button size="sm" variant="outline" onClick={retryLoad}>Retry</Button>
          </div>
        </Card>
      )}

      {/* Tabs */}
      <Tabs defaultValue="pending">
        <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/50 p-1 md:grid md:grid-cols-3">
          <TabsTrigger value="pending" className="whitespace-nowrap">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="approved" className="whitespace-nowrap">Approved ({approved.length})</TabsTrigger>
          <TabsTrigger value="rejected" className="whitespace-nowrap">Rejected ({rejected.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pending.length === 0 ? (
            <Card className="p-10 text-center">
              <CheckCircle className="mx-auto size-12 text-success" />
              <p className="mt-4 font-medium">All KYC applications reviewed!</p>
              <p className="mt-1 text-sm text-muted-foreground">New applications will appear here</p>
            </Card>
          ) : (
            pending.map((a) => <KYCCard key={a.id} app={a} />)
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-4 space-y-3">
          {approved.map((a) => <KYCCard key={a.id} app={a} />)}
        </TabsContent>

        <TabsContent value="rejected" className="mt-4 space-y-3">
          {rejected.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No rejected applications</p>
          ) : (
            rejected.map((a) => <KYCCard key={a.id} app={a} />)
          )}
        </TabsContent>
      </Tabs>

      {/* Document Review Dialog */}
      <Dialog open={selectedApp !== null && reviewAction === null} onOpenChange={() => setSelectedApp(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>KYC Document Review</DialogTitle>
            <DialogDescription>Verify all submitted identity documents carefully</DialogDescription>
          </DialogHeader>
          {selectedApp && (
            <div className="space-y-5">
              {/* Personal Info */}
              <Card className="p-4">
                <div className="flex items-center gap-3 mb-3">
                  <User className="size-4 text-muted-foreground" />
                  <h3 className="font-medium">Personal Information</h3>
                </div>
                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  <div><p className="text-xs text-muted-foreground">Full Name</p><p className="font-medium">{selectedApp.name}</p></div>
                  <div><p className="text-xs text-muted-foreground">Email</p><p className="font-medium">{selectedApp.email}</p></div>
                  {selectedApp.nidNumber && <div><p className="text-xs text-muted-foreground">NID Number</p><p className="font-mono">{selectedApp.nidNumber}</p></div>}
                  {selectedApp.dob && <div><p className="text-xs text-muted-foreground">Date of Birth</p><p className="font-medium">{selectedApp.dob}</p></div>}
                  {selectedApp.phone && <div><p className="text-xs text-muted-foreground">Phone</p><p className="font-medium">{selectedApp.phone}</p></div>}
                  <div><p className="text-xs text-muted-foreground">Role</p><p className="capitalize font-medium">{selectedApp.role}</p></div>
                  <div><p className="text-xs text-muted-foreground">KYC Risk</p><p className="capitalize font-medium">{selectedApp.riskLabel} {selectedApp.riskScore > 0 ? `(${selectedApp.riskScore})` : ""}</p></div>
                  {selectedApp.address && <div className="col-span-2"><p className="text-xs text-muted-foreground">Address</p><p className="font-medium">{selectedApp.address}</p></div>}
                </div>
                {selectedApp.businessName && (
                  <div className="mt-3 rounded-lg border border-secondary/20 bg-secondary/5 p-3">
                    <p className="text-xs text-muted-foreground">Business Name</p>
                    <p className="font-medium">{selectedApp.businessName}</p>
                    <p className="text-xs text-muted-foreground mt-1">Type: {selectedApp.businessType}</p>
                  </div>
                )}
              </Card>

              {/* Documents */}
              <div>
                <h3 className="mb-3 font-medium flex items-center gap-2"><CreditCard className="size-4" />Identity Documents</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-medium flex items-center gap-2"><FileText className="size-4" />NID Front</p>
                    <button
                      onClick={() => { setProofImage(selectedApp.nidFront); setProofLabel("NID Front"); }}
                      className="w-full overflow-hidden rounded-lg border hover:opacity-90 transition-opacity"
                    >
                      <img src={selectedApp.nidFront} alt="NID Front" className="w-full" />
                    </button>
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium flex items-center gap-2"><FileText className="size-4" />NID Back</p>
                    <button
                      onClick={() => { setProofImage(selectedApp.nidBack); setProofLabel("NID Back"); }}
                      className="w-full overflow-hidden rounded-lg border hover:opacity-90 transition-opacity"
                    >
                      <img src={selectedApp.nidBack} alt="NID Back" className="w-full" />
                    </button>
                  </div>
                </div>
                <div className="mt-3">
                  <p className="mb-2 text-sm font-medium flex items-center gap-2"><Camera className="size-4" />Selfie with NID</p>
                  <button
                    onClick={() => { setProofImage(selectedApp.selfie); setProofLabel("Selfie Photo"); }}
                    className="mx-auto block overflow-hidden rounded-lg border hover:opacity-90 transition-opacity"
                    style={{ maxWidth: "240px" }}
                  >
                    <img src={selectedApp.selfie} alt="Selfie" className="w-full" />
                  </button>
                </div>
              </div>

              {selectedApp.reviewNote && (
                <Card className={`p-3 ${selectedApp.status === "approved" ? "border-success/30 bg-success/5" : "border-destructive/30 bg-destructive/5"}`}>
                  <p className="text-xs font-medium text-muted-foreground">Review Note</p>
                  <p className="mt-1 text-sm">{selectedApp.reviewNote}</p>
                </Card>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSelectedApp(null)}>Close</Button>
            {selectedApp?.status === "pending" && (
              <>
                <Button variant="destructive" className="gap-2" onClick={() => setReviewAction("reject")}>
                  <XCircle className="size-4" />Reject
                </Button>
                <Button className="gap-2 bg-success hover:bg-success/90" onClick={() => setReviewAction("approve")}>
                  <CheckCircle className="size-4" />Approve KYC
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Proof Image Zoom */}
      <Dialog open={proofImage !== null} onOpenChange={() => setProofImage(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{proofLabel}</DialogTitle>
          </DialogHeader>
          {proofImage && <img src={proofImage} alt={proofLabel} className="w-full rounded-lg" />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setProofImage(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Action Dialog */}
      <Dialog open={reviewAction !== null} onOpenChange={() => { setReviewAction(null); setReviewNote(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewAction === "approve" ? "✅ Approve KYC" : "❌ Reject KYC"}</DialogTitle>
            <DialogDescription>
              {reviewAction === "approve"
                ? `Verify and approve ${selectedApp?.name}'s identity. This grants full platform access.`
                : "Reject with reason. The user will be notified and can resubmit."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label>{reviewAction === "approve" ? "Approval Note (Optional)" : "Rejection Reason *"}</Label>
            {reviewAction === "reject" && (
              <Select value="" onValueChange={(v) => setReviewNote(v)}>
                <SelectTrigger><SelectValue placeholder="Pick a template (optional)" /></SelectTrigger>
                <SelectContent>
                  {KYC_REJECTION_TEMPLATES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Textarea
              placeholder={reviewAction === "approve" ? "Verified — all documents genuine" : "e.g., NID documents are blurry, selfie doesn't match NID photo..."}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReviewAction(null); setReviewNote(""); }}>Cancel</Button>
            <Button
              variant={reviewAction === "approve" ? "default" : "destructive"}
              className={reviewAction === "approve" ? "bg-success hover:bg-success/90" : ""}
              onClick={handleReview}
            >
              {reviewAction === "approve" ? "Approve KYC" : "Reject KYC"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
