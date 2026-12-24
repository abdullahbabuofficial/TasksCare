import { useState, useEffect } from "react";
import {
  Shield, CheckCircle, XCircle, Eye, Clock, User,
  FileText, Camera, CreditCard,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { FilterBar, SearchInput } from "../../components/ui/filter-bar";
import { EmptyState } from "../../components/EmptyState";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogFooter,
} from "../../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { StatCard } from "../../components/StatCard";
import { TaskCardSkeleton } from "../../components/LoadingSkeletons";
import { toast } from "sonner";
import { approveKYCRemote, rejectKYCRemote, fetchKYCApplications } from "@/lib/api/mutationApi";
import { createKycSignedUrl } from "@/lib/api/auth";
import { fetchKycRiskScoresBatchRemote, useSupabaseRemoteData } from "@/lib/api/remoteData";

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
    selfie: row.kyc_selfie_url || "",
    riskLabel: "low",
    riskScore: 0,
  };
}

async function applyKycRiskScores(rows: KYCApplication[]): Promise<KYCApplication[]> {
  const userIds = rows.map((r) => r.userId);
  if (userIds.length === 0) return rows;
  const scores = await fetchKycRiskScoresBatchRemote(userIds);
  return rows.map((row) => {
    const risk = scores[row.userId];
    if (!risk) return row;
    return {
      ...row,
      riskLabel: risk.scoreLabel,
      riskScore: risk.scoreNumeric,
    };
  });
}

export function AdminKYCReview() {
  const [applications, setApplications] = useState<KYCApplication[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [selectedApp, setSelectedApp] = useState<KYCApplication | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [proofLabel, setProofLabel] = useState("");
  const [signedUrls, setSignedUrls] = useState<Record<string, string | null>>({});

  useEffect(() => {
    if (!selectedApp) return;
    const rawPaths = [selectedApp.nidFront, selectedApp.selfie].filter(
      (path): path is string => Boolean(path && !(path in signedUrls)),
    );
    if (rawPaths.length === 0) return;

    let cancelled = false;
    void Promise.all(
      rawPaths.map(async (rawPath) => {
        const signed = await createKycSignedUrl(rawPath);
        return [rawPath, signed] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      setSignedUrls((prev) => {
        const next = { ...prev };
        for (const [key, value] of entries) {
          next[key] = value;
        }
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [selectedApp, signedUrls]);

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

  const matchesFilters = (a: KYCApplication) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q ||
      a.name.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q) ||
      (a.nidNumber ?? "").toLowerCase().includes(q);
    const matchesRole = roleFilter === "all" || a.role === roleFilter;
    return matchesSearch && matchesRole;
  };

  const pending = applications.filter((a) => a.status === "pending" && matchesFilters(a));
  const approved = applications.filter((a) => a.status === "approved" && matchesFilters(a));
  const rejected = applications.filter((a) => a.status === "rejected" && matchesFilters(a));

  const handleReview = async () => {
    if (!selectedApp || !reviewAction || isProcessing) return;
    if (reviewAction === "reject" && !reviewNote.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    if (!useSupabaseRemoteData) {
      toast.message("Connect Supabase to review KYC in production.");
      return;
    }
    setIsProcessing(true);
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
          ? `KYC approved for ${selectedApp.name}`
          : `KYC rejected for ${selectedApp.name}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setIsProcessing(false);
    }
    setSelectedApp(null);
    setReviewAction(null);
    setReviewNote("");
  };

  const KYCCard = ({ app }: { app: KYCApplication }) => (
    <Card className={`gap-3 border-l-4 p-4 ${app.status === "pending" ? "border-l-warning" : app.status === "approved" ? "border-l-success" : "border-l-destructive"}`}>
      {/* Top row: avatar + name + role */}
      <div className="flex items-start gap-3">
        <Avatar className="size-11 shrink-0">
          <AvatarFallback className={`text-base ${app.role === "agent" ? "bg-success text-success-foreground" : "bg-primary/10 text-primary"}`}>{app.avatar}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-medium">{app.name}</p>
            <Badge variant="outline" className="capitalize text-xs">{app.role}</Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground">{app.email}</p>
        </div>
      </div>

      {/* Full-width metadata */}
      <div className="space-y-1 text-xs text-muted-foreground">
        {(app.nidNumber || app.dob) && (
          <p className="tabular-nums">
            {app.nidNumber ? `NID: ${app.nidNumber}` : ""}
            {app.nidNumber && app.dob ? " • " : ""}
            {app.dob ? `DOB: ${app.dob}` : ""}
          </p>
        )}
        {app.address && <p className="truncate">{app.address}</p>}
        {app.businessName && (
          <p>Business: {app.businessName} ({app.businessType})</p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="tabular-nums">Submitted: {app.submittedAt}</span>
          <span>
            KYC risk: <span className="font-medium capitalize tabular-nums text-foreground">{app.riskLabel}{app.riskScore > 0 ? ` (${app.riskScore})` : ""}</span>
          </span>
        </div>
        {app.reviewNote && (
          <div className={`mt-2 rounded px-3 py-1.5 text-xs break-words ${app.status === "rejected" ? "bg-destructive/5 border border-destructive/20 text-destructive-text" : "bg-success/5 border border-success/20 text-success-text"}`}>
            {app.reviewNote}
          </div>
        )}
      </div>

      {/* Full-width action footer */}
      <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:flex-wrap sm:items-center">
        <Button size="sm" variant="outline" className={app.status === "pending" ? "col-span-2 sm:col-span-1" : "col-span-2 sm:w-auto"} onClick={() => setSelectedApp(app)}>
          <Eye className="size-3.5" /> Review
        </Button>
        {app.status === "pending" && (
          <>
            <Button size="sm" variant="success" onClick={() => { setSelectedApp(app); setReviewAction("approve"); }}>
              <CheckCircle className="size-3.5" /> Approve
            </Button>
            <Button size="sm" variant="destructive" onClick={() => { setSelectedApp(app); setReviewAction("reject"); }}>
              <XCircle className="size-3.5" /> Reject
            </Button>
          </>
        )}
        {app.reviewedAt && (
          <span className="col-span-2 text-xs tabular-nums text-muted-foreground sm:ml-auto">Reviewed: {app.reviewedAt}</span>
        )}
      </div>
    </Card>
  );

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={Shield}
        title="KYC Review Center"
        description="Verify identity documents and approve accounts"
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 tabular-nums">
        <StatCard icon={Clock} label="Pending Review" value={pending.length.toString()} subtitle="~24h SLA" iconColor="text-warning-text" iconBgColor="bg-warning/10" />
        <StatCard icon={CheckCircle} label="Approved" value={approved.length.toString()} iconColor="text-success-text" iconBgColor="bg-success/10" />
        <div className="col-span-2 sm:col-span-1">
          <StatCard icon={XCircle} label="Rejected" value={rejected.length.toString()} iconColor="text-destructive-text" iconBgColor="bg-destructive/10" />
        </div>
      </div>

      {/* Search & Filter */}
      <FilterBar>
        <SearchInput
          placeholder="Search by name or NID..."
          value={searchQuery}
          onValueChange={setSearchQuery}
        />
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-full sm:w-36" aria-label="Filter by role"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Roles</SelectItem>
            <SelectItem value="user">Users</SelectItem>
            <SelectItem value="agent">Agents</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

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
            <p className="text-sm text-destructive-text">Failed to load KYC applications.</p>
            <Button size="sm" variant="outline" onClick={retryLoad}>Retry</Button>
          </div>
        </Card>
      )}

      {/* Tabs */}
      <Tabs defaultValue="pending">
        <TabsList variant="scrollable">
          <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="approved">Approved ({approved.length})</TabsTrigger>
          <TabsTrigger value="rejected">Rejected ({rejected.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pending.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={CheckCircle}
                title="All KYC applications reviewed!"
                description="New applications will appear here."
              />
            </Card>
          ) : (
            pending.map((a) => <KYCCard key={a.id} app={a} />)
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-4 space-y-3">
          {approved.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={Shield}
                title="No approved KYC applications"
                description="Verified user and agent accounts will appear here."
              />
            </Card>
          ) : (
            approved.map((a) => <KYCCard key={a.id} app={a} />)
          )}
        </TabsContent>

        <TabsContent value="rejected" className="mt-4 space-y-3">
          {rejected.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={XCircle}
                title="No rejected applications"
                description="Rejected KYC submissions will appear here."
              />
            </Card>
          ) : (
            rejected.map((a) => <KYCCard key={a.id} app={a} />)
          )}
        </TabsContent>
      </Tabs>

      {/* Document Review Dialog */}
      <Dialog open={selectedApp !== null && reviewAction === null} onOpenChange={() => setSelectedApp(null)}>
        <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <DialogHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
            <DialogTitle>KYC Document Review</DialogTitle>
            <DialogDescription>Verify all submitted identity documents carefully</DialogDescription>
          </DialogHeader>
          {selectedApp && (
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-6">
              {/* Personal Info */}
              <Card className="gap-0 p-4">
                <div className="flex items-center gap-3 mb-3">
                  <User className="size-4 text-muted-foreground" />
                  <h3 className="font-medium">Personal Information</h3>
                </div>
                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="min-w-0"><p className="text-xs text-muted-foreground">Full Name</p><p className="break-words font-medium">{selectedApp.name}</p></div>
                  <div className="min-w-0"><p className="text-xs text-muted-foreground">Email</p><p className="font-medium break-all">{selectedApp.email}</p></div>
                  {selectedApp.nidNumber && <div className="min-w-0"><p className="text-xs text-muted-foreground">NID Number</p><p className="break-all font-mono tabular-nums">{selectedApp.nidNumber}</p></div>}
                  {selectedApp.dob && <div className="min-w-0"><p className="text-xs text-muted-foreground">Date of Birth</p><p className="font-medium tabular-nums">{selectedApp.dob}</p></div>}
                  {selectedApp.phone && <div className="min-w-0"><p className="text-xs text-muted-foreground">Phone</p><p className="font-medium tabular-nums">{selectedApp.phone}</p></div>}
                  <div className="min-w-0"><p className="text-xs text-muted-foreground">Role</p><p className="capitalize font-medium">{selectedApp.role}</p></div>
                  <div className="min-w-0"><p className="text-xs text-muted-foreground">KYC Risk</p><p className="capitalize font-medium tabular-nums">{selectedApp.riskLabel} {selectedApp.riskScore > 0 ? `(${selectedApp.riskScore})` : ""}</p></div>
                  {selectedApp.address && <div className="min-w-0 sm:col-span-2"><p className="text-xs text-muted-foreground">Address</p><p className="break-words font-medium">{selectedApp.address}</p></div>}
                </div>
                {selectedApp.businessName && (
                  <div className="mt-3 rounded-lg border border-border bg-muted/50 p-3">
                    <p className="text-xs text-muted-foreground">Business Name</p>
                    <p className="font-medium">{selectedApp.businessName}</p>
                    <p className="text-xs text-muted-foreground mt-1">Type: {selectedApp.businessType}</p>
                  </div>
                )}
              </Card>

              {/* Documents (resolved strictly via signed URLs — never fall back to raw DB path/URL) */}
              <div>
                <h3 className="mb-3 font-medium flex items-center gap-2"><CreditCard className="size-4" />Identity Documents</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-medium flex items-center gap-2"><FileText className="size-4" />NID Front</p>
                    {selectedApp.nidFront && !(selectedApp.nidFront in signedUrls) ? (
                      <div className="flex aspect-[4/3] w-full items-center justify-center rounded-lg border bg-muted/30 text-xs text-muted-foreground">
                        Loading document…
                      </div>
                    ) : selectedApp.nidFront && signedUrls[selectedApp.nidFront] ? (
                      <button
                        type="button"
                        onClick={() => {
                          const url = signedUrls[selectedApp.nidFront];
                          if (url) {
                            setProofImage(url);
                            setProofLabel("NID Front");
                          }
                        }}
                        className="block w-full overflow-hidden rounded-lg border bg-muted/30 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        <img src={signedUrls[selectedApp.nidFront] ?? undefined} alt="NID Front" className="max-h-[45dvh] w-full rounded-lg bg-muted/30 object-contain" />
                      </button>
                    ) : (
                      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed bg-muted/20 p-4 text-center text-xs text-muted-foreground">
                        <FileText className="size-5 opacity-60" aria-hidden="true" />
                        <span>Unavailable document</span>
                      </div>
                    )}
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium flex items-center gap-2"><Camera className="size-4" />Selfie with NID</p>
                    {selectedApp.selfie && !(selectedApp.selfie in signedUrls) ? (
                      <div className="flex aspect-[4/3] w-full items-center justify-center rounded-lg border bg-muted/30 text-xs text-muted-foreground">
                        Loading document…
                      </div>
                    ) : selectedApp.selfie && signedUrls[selectedApp.selfie] ? (
                      <button
                        type="button"
                        onClick={() => {
                          const url = signedUrls[selectedApp.selfie];
                          if (url) {
                            setProofImage(url);
                            setProofLabel("Selfie Photo");
                          }
                        }}
                        className="block w-full overflow-hidden rounded-lg border bg-muted/30 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                      >
                        <img src={signedUrls[selectedApp.selfie] ?? undefined} alt="Selfie" className="max-h-[45dvh] w-full rounded-lg bg-muted/30 object-contain" />
                      </button>
                    ) : (
                      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed bg-muted/20 p-4 text-center text-xs text-muted-foreground">
                        <Camera className="size-5 opacity-60" aria-hidden="true" />
                        <span>Unavailable document</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {selectedApp.reviewNote && (
                <Card className={`gap-0 p-3 ${selectedApp.status === "approved" ? "border-success/30 bg-success/5" : "border-destructive/30 bg-destructive/5"}`}>
                  <p className="text-xs font-medium text-muted-foreground">Review Note</p>
                  <p className="mt-1 break-words text-sm">{selectedApp.reviewNote}</p>
                </Card>
              )}
            </div>
          )}
          <DialogFooter className="shrink-0 gap-2 border-t bg-card px-4 py-3 sm:px-6">
            <Button variant="outline" onClick={() => setSelectedApp(null)}>Close</Button>
            {selectedApp?.status === "pending" && (
              <>
                <Button variant="destructive" onClick={() => setReviewAction("reject")}>
                  <XCircle className="size-4" />Reject
                </Button>
                <Button variant="success" onClick={() => setReviewAction("approve")}>
                  <CheckCircle className="size-4" />Approve KYC
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Proof Image Zoom */}
      <Dialog open={proofImage !== null} onOpenChange={() => setProofImage(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{proofLabel}</DialogTitle>
            <DialogDescription className="sr-only">
              Full-size preview of the submitted KYC identity document
            </DialogDescription>
          </DialogHeader>
          {proofImage && <img src={proofImage} alt={proofLabel} className="max-h-[55dvh] w-full rounded-lg bg-muted/30 object-contain" />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setProofImage(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Action Dialog */}
      <Dialog open={reviewAction !== null} onOpenChange={() => { setReviewAction(null); setReviewNote(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewAction === "approve" ? "Approve KYC" : "Reject KYC"}</DialogTitle>
            <DialogDescription>
              {reviewAction === "approve"
                ? `Verify and approve ${selectedApp?.name}'s identity. This grants full platform access.`
                : "Reject with reason. The user will be notified and can resubmit."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="kyc-review-note">{reviewAction === "approve" ? "Approval Note (Optional)" : "Rejection Reason *"}</Label>
            {reviewAction === "reject" && (
              <Select value="" onValueChange={(v) => setReviewNote(v)}>
                <SelectTrigger aria-label="Rejection reason template"><SelectValue placeholder="Pick a template (optional)" /></SelectTrigger>
                <SelectContent>
                  {KYC_REJECTION_TEMPLATES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Textarea
              id="kyc-review-note"
              placeholder={reviewAction === "approve" ? "Verified — all documents genuine" : "e.g., NID documents are blurry, selfie doesn't match NID photo..."}
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReviewAction(null); setReviewNote(""); }}>Cancel</Button>
            <Button
              variant={reviewAction === "approve" ? "success" : "destructive"}
              onClick={handleReview}
              disabled={isProcessing}
            >
              {isProcessing ? "Processing…" : reviewAction === "approve" ? "Approve KYC" : "Reject KYC"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
