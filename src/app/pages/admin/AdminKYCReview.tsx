import { useState } from "react";
import {
  Shield, CheckCircle, XCircle, Eye, Clock, User, AlertTriangle,
  FileText, Camera, CreditCard, Download, Search, RefreshCw,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Progress } from "../../components/ui/progress";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogFooter,
} from "../../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { StatCard } from "../../components/StatCard";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { toast } from "sonner";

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
  nidNumber: string;
  dob: string;
  address: string;
  phone: string;
  nidFront: string;
  nidBack: string;
  selfie: string;
  businessName?: string;
  businessType?: string;
  reviewedAt?: string;
  reviewNote?: string;
  riskScore: number;
}

const mockKYC: KYCApplication[] = [
  {
    id: "kyc1", userId: "u3", name: "Yasin Ahmed", email: "yasin@example.com", avatar: "Y", role: "user",
    submittedAt: "2026-04-25 02:30 PM", status: "pending",
    nidNumber: "1234567890", dob: "1995-06-15",
    address: "House 12, Road 5, Mirpur-10, Dhaka", phone: "01876543210",
    nidFront: "https://placehold.co/600x380/3d8bff/white?text=NID+Front",
    nidBack: "https://placehold.co/600x380/2a6bdd/white?text=NID+Back",
    selfie: "https://placehold.co/400x500/34d399/white?text=Selfie+Photo",
    riskScore: 82,
  },
  {
    id: "kyc2", userId: "u7", name: "Arafat Hossain", email: "arafat@example.com", avatar: "A", role: "user",
    submittedAt: "2026-04-24 10:00 AM", status: "pending",
    nidNumber: "9876543210", dob: "1998-11-20",
    address: "Flat 3B, Block C, Uttara, Dhaka", phone: "01634567890",
    nidFront: "https://placehold.co/600x380/f59e0b/white?text=NID+Front",
    nidBack: "https://placehold.co/600x380/d97706/white?text=NID+Back",
    selfie: "https://placehold.co/400x500/f59e0b/white?text=Selfie",
    riskScore: 45,
  },
  {
    id: "kyc3", userId: "a1", name: "Agent One BD", email: "agent1@example.com", avatar: "A", role: "agent",
    submittedAt: "2026-02-01 09:00 AM", status: "approved",
    nidNumber: "5544332211", dob: "1990-03-10",
    address: "Office Suite 4, Banani, Dhaka", phone: "01712345678",
    nidFront: "https://placehold.co/600x380/10b981/white?text=NID+Front",
    nidBack: "https://placehold.co/600x380/059669/white?text=NID+Back",
    selfie: "https://placehold.co/400x500/10b981/white?text=Selfie",
    businessName: "Agent One BD", businessType: "Digital Marketing",
    reviewedAt: "2026-02-02 11:00 AM",
    reviewNote: "All documents verified. Business registration checked.",
    riskScore: 95,
  },
  {
    id: "kyc4", userId: "a2", name: "Digital Task Hub", email: "digitaltask@example.com", avatar: "D", role: "agent",
    submittedAt: "2026-01-15 11:30 AM", status: "approved",
    nidNumber: "7788996655", dob: "1988-07-25",
    address: "Level 8, FCA Building, Gulshan 2, Dhaka", phone: "01856789012",
    nidFront: "https://placehold.co/600x380/8b5cf6/white?text=NID+Front",
    nidBack: "https://placehold.co/600x380/7c3aed/white?text=NID+Back",
    selfie: "https://placehold.co/400x500/8b5cf6/white?text=Selfie",
    businessName: "Digital Task Hub", businessType: "Task Distribution",
    reviewedAt: "2026-01-16 09:00 AM",
    reviewNote: "Verified. Company registration confirmed.",
    riskScore: 98,
  },
  {
    id: "kyc5", userId: "u5x", name: "Zahid Alam", email: "zahid@example.com", avatar: "Z", role: "user",
    submittedAt: "2026-04-22 04:00 PM", status: "rejected",
    nidNumber: "0011223344", dob: "2005-09-01",
    address: "Village Kanda, Narsingdi", phone: "01900123456",
    nidFront: "https://placehold.co/600x380/ef4444/white?text=Blurry+NID",
    nidBack: "https://placehold.co/600x380/dc2626/white?text=Unreadable",
    selfie: "https://placehold.co/400x500/ef4444/white?text=Low+Quality",
    reviewedAt: "2026-04-23 10:00 AM",
    reviewNote: "NID documents are blurry and unreadable. Selfie does not match NID photo. Please resubmit.",
    riskScore: 22,
  },
];

const riskColor = (score: number) => {
  if (score >= 80) return "text-success";
  if (score >= 60) return "text-warning";
  return "text-destructive";
};

const riskLabel = (score: number) => {
  if (score >= 80) return "Low Risk";
  if (score >= 60) return "Moderate";
  return "High Risk";
};

export function AdminKYCReview() {
  const [applications, setApplications] = useState<KYCApplication[]>(mockKYC);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [selectedApp, setSelectedApp] = useState<KYCApplication | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [proofLabel, setProofLabel] = useState("");

  const pending = applications.filter(
    (a) =>
      a.status === "pending" &&
      (searchQuery ? a.name.toLowerCase().includes(searchQuery.toLowerCase()) || a.nidNumber.includes(searchQuery) : true) &&
      (roleFilter === "all" || a.role === roleFilter)
  );
  const approved = applications.filter((a) => a.status === "approved");
  const rejected = applications.filter((a) => a.status === "rejected");

  const handleReview = () => {
    if (!selectedApp || !reviewAction) return;
    if (reviewAction === "reject" && !reviewNote.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    setApplications((prev) =>
      prev.map((a) =>
        a.id === selectedApp.id
          ? { ...a, status: reviewAction === "approve" ? "approved" : "rejected", reviewNote, reviewedAt: new Date().toLocaleString() }
          : a
      )
    );
    toast.success(
      reviewAction === "approve"
        ? `✅ KYC approved for ${selectedApp.name}`
        : `❌ KYC rejected for ${selectedApp.name}`
    );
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
                {app.status === "pending" && (
                  <span className={`text-xs font-medium ${riskColor(app.riskScore)}`}>
                    {riskLabel(app.riskScore)} ({app.riskScore}%)
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{app.email}</p>
              <p className="mt-1 text-xs text-muted-foreground">NID: {app.nidNumber} • DOB: {app.dob}</p>
              <p className="text-xs text-muted-foreground truncate">{app.address}</p>
              {app.businessName && (
                <p className="mt-1 text-xs text-muted-foreground">Business: {app.businessName} ({app.businessType})</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">Submitted: {app.submittedAt}</p>
              {app.reviewNote && (
                <div className={`mt-2 rounded px-3 py-1.5 text-xs ${app.status === "rejected" ? "bg-destructive/5 border border-destructive/20 text-destructive" : "bg-success/5 border border-success/20 text-success"}`}>
                  {app.reviewNote}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:items-end">
              {app.status === "pending" && (
                <div className="w-20">
                  <Progress value={app.riskScore} className="h-1.5" />
                </div>
              )}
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
                  <div><p className="text-xs text-muted-foreground">NID Number</p><p className="font-mono">{selectedApp.nidNumber}</p></div>
                  <div><p className="text-xs text-muted-foreground">Date of Birth</p><p className="font-medium">{selectedApp.dob}</p></div>
                  <div><p className="text-xs text-muted-foreground">Phone</p><p className="font-medium">{selectedApp.phone}</p></div>
                  <div><p className="text-xs text-muted-foreground">Role</p><p className="capitalize font-medium">{selectedApp.role}</p></div>
                  <div className="col-span-2"><p className="text-xs text-muted-foreground">Address</p><p className="font-medium">{selectedApp.address}</p></div>
                </div>
                {selectedApp.businessName && (
                  <div className="mt-3 rounded-lg border border-secondary/20 bg-secondary/5 p-3">
                    <p className="text-xs text-muted-foreground">Business Name</p>
                    <p className="font-medium">{selectedApp.businessName}</p>
                    <p className="text-xs text-muted-foreground mt-1">Type: {selectedApp.businessType}</p>
                  </div>
                )}
              </Card>

              {/* Risk Score */}
              <Card className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-medium flex items-center gap-2"><Shield className="size-4" />Risk Assessment</h3>
                  <span className={`font-semibold ${riskColor(selectedApp.riskScore)}`}>{riskLabel(selectedApp.riskScore)} ({selectedApp.riskScore}/100)</span>
                </div>
                <Progress value={selectedApp.riskScore} className="h-3" />
                <p className="mt-2 text-xs text-muted-foreground">
                  {selectedApp.riskScore >= 80 ? "Documents appear genuine. Low fraud risk." :
                   selectedApp.riskScore >= 60 ? "Some inconsistencies detected. Review carefully." :
                   "High risk indicators. Verify manually before approving."}
                </p>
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
          <div className="space-y-4">
            <Label>{reviewAction === "approve" ? "Approval Note (Optional)" : "Rejection Reason *"}</Label>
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
