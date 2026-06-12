import { useState, useEffect } from "react";
import {
  CheckCircle, XCircle, Eye, Search, Download,
  Clock, Send, RefreshCw, Banknote,
  AlertTriangle,
} from "lucide-react";
import { PaymentMethodIcon } from "../../components/PaymentMethodIcon";
import { paymentMethodLabel } from "@/lib/paymentMethods";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Badge } from "../../components/ui/badge";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Checkbox } from "../../components/ui/checkbox";
import { Progress } from "../../components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogFooter,
} from "../../components/ui/dialog";
import { StatCard } from "../../components/StatCard";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import {
  fetchWithdrawalsForAdmin,
  logAdminExportRemote,
} from "@/lib/api/mutationApi";
import {
  approveWithdrawalRemote,
  rejectWithdrawalRemote,
} from "@/lib/api/safeFinancialApi";
import { fetchWithdrawalRiskScoreRemote } from "@/lib/api/remoteData";
import { datedCsvName, downloadCsv } from "@/lib/exportCsv";
import type { Transaction } from "@/lib/models";

type WStatus = "pending" | "processing" | "completed" | "rejected";

interface Withdrawal {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userAvatar: string;
  amountUSD: number;
  walletBalance: number;
  method: string;
  accountNumber: string;
  submittedAt: string;
  status: WStatus;
  fraudRisk: "low" | "medium" | "high";
  riskScore: number;
  adminNote?: string;
  processedAt?: string;
  completedTasksCount?: number;
}

function mapTransactionToWithdrawal(t: Transaction): Withdrawal {
  const meta = (t.meta ?? {}) as Record<string, string>;
  // Resolve method via the shared helper — accepts both new ids ("bkash",
  // "usdt_trc20") and legacy display labels persisted on older transactions.
  const rawMethod = meta.method ?? t.description ?? "bank";
  const method = paymentMethodLabel(rawMethod);

  const txStatus = t.status as string;
  let status: WStatus = "pending";
  if (txStatus === "processing") status = "processing";
  else if (txStatus === "completed" || txStatus === "approved") status = "completed";
  else if (txStatus === "rejected") status = "rejected";

  return {
    id: t.id,
    userId: t.userId,
    userName: meta.account_name ?? t.userId,
    userEmail: meta.user_email ?? "",
    userAvatar: (meta.account_name ?? t.userId).charAt(0).toUpperCase(),
    amountUSD: t.amountUSD,
    walletBalance: 0,
    method,
    accountNumber: meta.account_number ?? "",
    submittedAt: t.date,
    status,
    fraudRisk: "low",
    riskScore: 0,
    adminNote: t.rejectionReason,
    processedAt: t.reviewedAt,
  };
}

async function applyWithdrawalRiskScores(rows: Withdrawal[]): Promise<Withdrawal[]> {
  return Promise.all(rows.map(async (row) => {
    try {
      const risk = await fetchWithdrawalRiskScoreRemote(row.id);
      return {
        ...row,
        fraudRisk: risk?.scoreLabel ?? row.fraudRisk,
        riskScore: risk?.scoreNumeric ?? row.riskScore,
      };
    } catch {
      return row;
    }
  }));
}

export function AdminWithdrawals() {
  const { currency } = useApp();
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedW, setSelectedW] = useState<Withdrawal | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [adminNote, setAdminNote] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<"approve" | "reject" | null>(null);
  const [riskFilter, setRiskFilter] = useState<"all" | "high" | "medium" | "low">("all");

  useEffect(() => {
    setIsLoading(true);
    setLoadError(false);
    fetchWithdrawalsForAdmin()
      .then((data) => applyWithdrawalRiskScores(data.map(mapTransactionToWithdrawal)))
      .then((rows) => setWithdrawals(rows))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false));
  }, []);

  const retryLoad = () => {
    setIsLoading(true);
    setLoadError(false);
    fetchWithdrawalsForAdmin()
      .then((data) => applyWithdrawalRiskScores(data.map(mapTransactionToWithdrawal)))
      .then((rows) => setWithdrawals(rows))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false));
  };

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  const filterW = (status: WStatus) =>
    withdrawals.filter(
      (w) =>
        w.status === status &&
        (riskFilter === "all" || w.fraudRisk === riskFilter) &&
        (searchQuery ? w.userName.toLowerCase().includes(searchQuery.toLowerCase()) || w.accountNumber.includes(searchQuery) : true)
    );

  const pending = filterW("pending");
  const processing = filterW("processing");
  const completed = filterW("completed");
  const rejected = filterW("rejected");

  const totalPendingUSD = pending.reduce((s, w) => s + w.amountUSD, 0);
  const totalProcessingUSD = processing.reduce((s, w) => s + w.amountUSD, 0);
  const totalCompletedUSD = completed.reduce((s, w) => s + w.amountUSD, 0);
  const highRiskPendingCount = pending.filter((w) => w.fraudRisk === "high").length;

  const handleReview = async () => {
    if (!selectedW || !reviewAction || isProcessing) return;
    if (reviewAction === "reject" && !adminNote.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    setIsProcessing(true);
    try {
      if (reviewAction === "approve") {
        await approveWithdrawalRemote(selectedW.id);
        setWithdrawals((prev) =>
          prev.map((w) =>
            w.id === selectedW.id
              ? { ...w, status: "processing" as WStatus, adminNote, processedAt: new Date().toLocaleString() }
              : w
          )
        );
        toast.success(`Withdrawal of ${fmt(selectedW.amountUSD)} approved — moved to processing`);
      } else {
        await rejectWithdrawalRemote(selectedW.id, adminNote);
        setWithdrawals((prev) =>
          prev.map((w) =>
            w.id === selectedW.id
              ? { ...w, status: "rejected" as WStatus, adminNote, processedAt: new Date().toLocaleString() }
              : w
          )
        );
        toast.success("Withdrawal rejected — user notified");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setIsProcessing(false);
    }
    setSelectedW(null);
    setReviewAction(null);
    setAdminNote("");
  };

  const handleMarkCompleted = async (id: string) => {
    try {
      await approveWithdrawalRemote(id);
      setWithdrawals((prev) =>
        prev.map((w) => w.id === id ? { ...w, status: "completed" as WStatus, processedAt: new Date().toLocaleString() } : w)
      );
      toast.success("Withdrawal marked as completed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    }
  };

  const handleBulkApprove = async () => {
    const ids = [...selected];
    setSelected([]);
    setBulkAction(null);
    let failed = 0;
    await Promise.all(
      ids.map((id) =>
        approveWithdrawalRemote(id)
          .then(() =>
            setWithdrawals((prev) =>
              prev.map((w) =>
                w.id === id ? { ...w, status: "processing" as WStatus, processedAt: new Date().toLocaleString() } : w
              )
            )
          )
          .catch(() => { failed++; })
      )
    );
    if (failed > 0) toast.error(`${failed} approval(s) failed`);
    else toast.success(`${ids.length} withdrawals approved — moved to processing`);
  };

  const handleBulkReject = async () => {
    const ids = [...selected];
    setSelected([]);
    setBulkAction(null);
    let failed = 0;
    await Promise.all(
      ids.map((id) =>
        rejectWithdrawalRemote(id, "Bulk rejected by admin")
          .then(() =>
            setWithdrawals((prev) =>
              prev.map((w) =>
                w.id === id
                  ? { ...w, status: "rejected" as WStatus, adminNote: "Bulk rejected by admin", processedAt: new Date().toLocaleString() }
                  : w
              )
            )
          )
          .catch(() => { failed++; })
      )
    );
    if (failed > 0) toast.error(`${failed} rejection(s) failed`);
    else toast.success(`${ids.length} withdrawals rejected`);
  };

  const handleExport = () => {
    downloadCsv(
      datedCsvName("admin_withdrawals"),
      withdrawals.map((w) => ({
        id: w.id,
        user_id: w.userId,
        user_name: w.userName,
        amount_usd: w.amountUSD,
        method: w.method,
        account_number: w.accountNumber,
        status: w.status,
        submitted_at: w.submittedAt,
        processed_at: w.processedAt,
        admin_note: w.adminNote,
      })),
    );
    void logAdminExportRemote("admin_withdrawals", withdrawals.length, {});
    toast.success("Withdrawal report exported");
  };

  const WithdrawalCard = ({ w, showCheckbox = false, showComplete = false }: { w: Withdrawal; showCheckbox?: boolean; showComplete?: boolean }) => {
    const pct = Math.min(100, (w.amountUSD / w.walletBalance) * 100);
    return (
      <Card className="p-4 border-l-4 border-l-border">
        <div className="flex items-start gap-3">
          {showCheckbox && (
            <Checkbox
              checked={selected.includes(w.id)}
              onCheckedChange={(chk) =>
                setSelected(chk ? [...selected, w.id] : selected.filter((id) => id !== w.id))
              }
              className="mt-1"
            />
          )}
          <Avatar className="size-10">
            <AvatarFallback className="bg-primary/10 text-primary">{w.userAvatar}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium">{w.userName}</p>
                  <Badge
                    variant="outline"
                    className={w.fraudRisk === "high"
                      ? "border-destructive/30 bg-destructive/10 text-destructive"
                      : w.fraudRisk === "medium"
                        ? "border-warning/30 bg-warning/10 text-warning"
                        : "border-success/30 bg-success/10 text-success"}
                  >
                    <AlertTriangle className="mr-1 size-3" />
                    {w.fraudRisk} risk {w.riskScore > 0 ? `(${w.riskScore})` : ""}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">{w.userEmail}</p>
                <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                  <PaymentMethodIcon method={w.method} className="size-5 rounded-md" hideBadge />
                  <span>{w.method}</span>
                  <span>{w.accountNumber}</span>
                </div>
                {w.completedTasksCount !== undefined && (
                  <p className="mt-1 text-xs text-muted-foreground">{w.completedTasksCount} tasks completed</p>
                )}
                <div className="mt-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span>Withdrawing {Math.round(pct)}% of balance</span>
                    <span>Bal: {fmt(w.walletBalance)}</span>
                  </div>
                  <Progress value={pct} className="h-1.5" />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{w.submittedAt}</p>
                {w.adminNote && (
                  <div className={`mt-2 rounded-lg px-3 py-1.5 text-xs ${w.status === "rejected" ? "bg-destructive/5 border border-destructive/20 text-destructive" : "bg-info/5 border border-info/20 text-info"}`}>
                    {w.adminNote}
                  </div>
                )}
              </div>
              <div className="shrink-0 text-left sm:text-right">
                <p className="text-lg font-semibold">{fmt(w.amountUSD)}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {currency === "USD" ? `≈ ৳${convertCurrency(w.amountUSD, "USD", "BDT").toFixed(0)}` : `≈ $${w.amountUSD.toFixed(2)}`}
                </p>
              </div>
            </div>

            {w.status === "pending" && (
              <div className="mt-3 flex gap-2 flex-wrap">
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setSelectedW(w)}>
                  <Eye className="size-3.5" /> Details
                </Button>
                <Button size="sm" className="gap-1.5 bg-success hover:bg-success/90" onClick={() => { setSelectedW(w); setReviewAction("approve"); }}>
                  <CheckCircle className="size-3.5" /> Approve
                </Button>
                <Button size="sm" variant="destructive" className="gap-1.5" onClick={() => { setSelectedW(w); setReviewAction("reject"); }}>
                  <XCircle className="size-3.5" /> Reject
                </Button>
              </div>
            )}
            {showComplete && w.status === "processing" && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" className="gap-1.5" onClick={() => handleMarkCompleted(w.id)}>
                  <Send className="size-3.5" /> Mark Completed
                </Button>
              </div>
            )}
            {w.processedAt && w.status !== "pending" && (
              <p className="mt-2 text-xs text-muted-foreground capitalize">{w.status === "completed" ? "Completed" : w.status === "processing" ? "Processing since" : "Rejected"}: {w.processedAt}</p>
            )}
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-secondary p-5 text-white">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Banknote className="size-6" />
              </div>
              <div>
                <h2 className="font-semibold">Withdrawal Management</h2>
                <p className="text-sm opacity-90">Process user withdrawal requests</p>
              </div>
            </div>
            <Button onClick={handleExport} variant="outline" size="sm" className="w-full gap-2 border-white/30 bg-white/10 text-white hover:bg-white/20 sm:w-auto">
              <Download className="size-4" /> Export
            </Button>
          </div>

          <div className="mt-4 grid gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm sm:grid-cols-3">
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-lg font-semibold">{pending.length}</p>
              <p className="text-xs opacity-80">Pending</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-lg font-semibold">{fmt(totalPendingUSD)}</p>
              <p className="text-xs opacity-80">Pending Value</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-lg font-semibold">{fmt(totalCompletedUSD)}</p>
              <p className="text-xs opacity-80">Paid Out</p>
            </div>
          </div>
        </div>
      </Card>

      {isLoading && (
        <p className="py-6 text-center text-sm text-muted-foreground">Loading withdrawals…</p>
      )}
      {!isLoading && loadError && (
        <Card className="p-4">
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <p className="text-sm text-destructive">Failed to load withdrawals.</p>
            <Button size="sm" variant="outline" onClick={retryLoad}>Retry</Button>
          </div>
        </Card>
      )}

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Clock} label="Pending" value={`${pending.length} (${fmt(totalPendingUSD)})`} iconColor="text-warning" iconBgColor="bg-warning/10" />
        <StatCard icon={RefreshCw} label="Processing" value={`${processing.length} (${fmt(totalProcessingUSD)})`} iconColor="text-info" iconBgColor="bg-info/10" />
        <StatCard icon={CheckCircle} label="Completed" value={fmt(totalCompletedUSD)} iconColor="text-success" iconBgColor="bg-success/10" />
        <StatCard icon={AlertTriangle} label="High Risk (Pending)" value={highRiskPendingCount.toString()} iconColor="text-destructive" iconBgColor="bg-destructive/10" />
      </div>

      {/* Search */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by user or account..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
        </div>
        <Select value={riskFilter} onValueChange={(value) => setRiskFilter(value as "all" | "high" | "medium" | "low")}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue placeholder="Risk" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Risks</SelectItem>
            <SelectItem value="high">High Risk</SelectItem>
            <SelectItem value="medium">Medium Risk</SelectItem>
            <SelectItem value="low">Low Risk</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Bulk actions */}
      {selected.length > 0 && (
        <Card className="p-3 border-primary/30 bg-primary/5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium">{selected.length} withdrawal(s) selected</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="gap-1.5 bg-success hover:bg-success/90" onClick={() => setBulkAction("approve")}>
                <CheckCircle className="size-3.5" /> Approve
              </Button>
              <Button size="sm" variant="destructive" className="gap-1.5" onClick={() => setBulkAction("reject")}>
                <XCircle className="size-3.5" /> Reject
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
            </div>
          </div>
        </Card>
      )}

      {/* Tabs */}
      <Tabs defaultValue="pending">
        <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/50 p-1 lg:grid lg:grid-cols-4">
          <TabsTrigger value="pending" className="whitespace-nowrap">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="processing" className="whitespace-nowrap">Processing ({processing.length})</TabsTrigger>
          <TabsTrigger value="completed" className="whitespace-nowrap">Completed ({completed.length})</TabsTrigger>
          <TabsTrigger value="rejected" className="whitespace-nowrap">Rejected ({rejected.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pending.length === 0 ? (
            <Card className="p-10 text-center">
              <CheckCircle className="mx-auto size-12 text-success" />
              <p className="mt-4 font-medium">All caught up!</p>
              <p className="mt-1 text-sm text-muted-foreground">No pending withdrawals</p>
            </Card>
          ) : (
            pending.map((w) => <WithdrawalCard key={w.id} w={w} showCheckbox />)
          )}
        </TabsContent>

        <TabsContent value="processing" className="mt-4 space-y-3">
          {processing.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No withdrawals in processing</p>
          ) : (
            processing.map((w) => <WithdrawalCard key={w.id} w={w} showComplete />)
          )}
        </TabsContent>

        <TabsContent value="completed" className="mt-4 space-y-3">
          {completed.map((w) => <WithdrawalCard key={w.id} w={w} />)}
        </TabsContent>

        <TabsContent value="rejected" className="mt-4 space-y-3">
          {rejected.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No rejected withdrawals</p>
          ) : (
            rejected.map((w) => <WithdrawalCard key={w.id} w={w} />)
          )}
        </TabsContent>
      </Tabs>

      {/* Detail / Review Dialogs */}
      <Dialog open={selectedW !== null && reviewAction === null} onOpenChange={() => setSelectedW(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Withdrawal Details</DialogTitle>
            <DialogDescription>Review user and transaction details</DialogDescription>
          </DialogHeader>
          {selectedW && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar className="size-12"><AvatarFallback className="text-lg">{selectedW.userAvatar}</AvatarFallback></Avatar>
                <div>
                  <p className="font-semibold">{selectedW.userName}</p>
                  <p className="text-sm text-muted-foreground">{selectedW.userEmail}</p>
                </div>
              </div>
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Amount</p><p className="font-semibold">{fmt(selectedW.amountUSD)}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Wallet Balance</p><p className="font-semibold">{fmt(selectedW.walletBalance)}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Method</p><p className="font-medium flex items-center gap-2"><PaymentMethodIcon method={selectedW.method} className="size-5 rounded-md" hideBadge />{selectedW.method}</p></div>
                <div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Account</p><p className="font-mono text-sm">{selectedW.accountNumber}</p></div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Fraud Risk</p>
                  <p className="font-medium capitalize">{selectedW.fraudRisk} {selectedW.riskScore > 0 ? `(${selectedW.riskScore})` : ""}</p>
                </div>
              </div>
              {selectedW.completedTasksCount !== undefined && (
                <div className="rounded-lg border p-3 text-sm"><p className="text-xs text-muted-foreground">Tasks Completed</p><p className="font-medium">{selectedW.completedTasksCount} tasks</p></div>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSelectedW(null)}>Close</Button>
            <Button variant="destructive" onClick={() => setReviewAction("reject")}><XCircle className="mr-1 size-4" />Reject</Button>
            <Button className="bg-success hover:bg-success/90" onClick={() => setReviewAction("approve")}><CheckCircle className="mr-1 size-4" />Approve</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reviewAction !== null} onOpenChange={() => { setReviewAction(null); setAdminNote(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewAction === "approve" ? "✅ Approve Withdrawal" : "❌ Reject Withdrawal"}</DialogTitle>
            <DialogDescription>
              {reviewAction === "approve"
                ? `Move ${fmt(selectedW?.amountUSD ?? 0)} withdrawal to processing queue`
                : "Reject and notify the user"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {reviewAction === "approve" ? (
              <div className="rounded-xl border border-success/30 bg-success/5 p-4 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">User</span><span className="font-medium">{selectedW?.userName}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Amount</span><span className="font-semibold text-success">{fmt(selectedW?.amountUSD ?? 0)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Method</span><span>{selectedW?.method}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Account</span><span className="font-mono">{selectedW?.accountNumber}</span></div>
              </div>
            ) : (
              <div>
                <Label>Rejection Reason <span className="text-destructive">*</span></Label>
                <Textarea placeholder="e.g., Suspicious activity detected..." value={adminNote} onChange={(e) => setAdminNote(e.target.value)} className="mt-2" rows={3} />
              </div>
            )}
            {reviewAction === "approve" && (
              <div>
                <Label>Admin Note (Optional)</Label>
                <Textarea placeholder="Internal note..." value={adminNote} onChange={(e) => setAdminNote(e.target.value)} className="mt-2" rows={2} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReviewAction(null); setAdminNote(""); }}>Cancel</Button>
            <Button
              variant={reviewAction === "approve" ? "default" : "destructive"}
              className={reviewAction === "approve" ? "bg-success hover:bg-success/90" : ""}
              onClick={handleReview}
              disabled={isProcessing}
            >
              {isProcessing ? "Processing…" : `Confirm ${reviewAction === "approve" ? "Approval" : "Rejection"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={bulkAction === "approve"}
        onOpenChange={(o) => { if (!o) setBulkAction(null); }}
        title={`Approve ${selected.length} Withdrawals?`}
        description={`${selected.length} withdrawal(s) will be moved to processing. Total: ${fmt(withdrawals.filter((w) => selected.includes(w.id)).reduce((s, w) => s + w.amountUSD, 0))}`}
        confirmLabel="Approve All"
        onConfirm={handleBulkApprove}
      />
      <ConfirmDialog
        open={bulkAction === "reject"}
        onOpenChange={(o) => { if (!o) setBulkAction(null); }}
        title={`Reject ${selected.length} Withdrawals?`}
        description="All selected withdrawals will be rejected and users notified. Funds remain in their wallets."
        confirmLabel="Reject All"
        variant="destructive"
        onConfirm={handleBulkReject}
      />
    </div>
  );
}
