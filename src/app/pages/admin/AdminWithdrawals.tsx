import { useState, useEffect } from "react";
import {
  CheckCircle, XCircle, Eye, Download,
  Clock, RefreshCw, Banknote,
  AlertTriangle,
} from "lucide-react";
import { PaymentMethodIcon } from "../../components/PaymentMethodIcon";
import { paymentMethodLabel } from "@/lib/paymentMethods";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Checkbox } from "../../components/ui/checkbox";
import { Progress } from "../../components/ui/progress";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { BulkActionBar } from "../../components/ui/bulk-action-bar";
import { FilterBar, SearchInput } from "../../components/ui/filter-bar";
import { EmptyState } from "../../components/EmptyState";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogFooter,
} from "../../components/ui/dialog";
import { StatCard } from "../../components/StatCard";
import { TransactionItemSkeleton } from "../../components/LoadingSkeletons";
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
import { fetchWithdrawalRiskScoresBatchRemote } from "@/lib/api/remoteData";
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
  const pendingIds = rows.filter((r) => r.status === "pending").map((r) => r.id);
  if (pendingIds.length === 0) return rows;
  const scores = await fetchWithdrawalRiskScoresBatchRemote(pendingIds);
  return rows.map((row) => {
    const risk = scores[row.id];
    if (!risk) return row;
    return {
      ...row,
      fraudRisk: risk.scoreLabel,
      riskScore: risk.scoreNumeric,
    };
  });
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

  const WithdrawalCard = ({ w, showCheckbox = false }: { w: Withdrawal; showCheckbox?: boolean }) => {
    const hasBalance = w.walletBalance > 0 && Number.isFinite(w.amountUSD);
    const pct = hasBalance
      ? Math.min(100, Math.max(0, (w.amountUSD / w.walletBalance) * 100))
      : 0;
    const statusBorderClass =
      w.status === "pending"
        ? "border-l-warning"
        : w.status === "processing"
          ? "border-l-info"
          : w.status === "completed"
            ? "border-l-success"
            : "border-l-destructive";
    return (
      <Card className={`gap-3 border-l-4 ${statusBorderClass} p-4`}>
        {/* Top row: checkbox + avatar + identity + amount */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            {showCheckbox && (
              <Checkbox
                checked={selected.includes(w.id)}
                onCheckedChange={(chk) =>
                  setSelected(chk ? [...selected, w.id] : selected.filter((id) => id !== w.id))
                }
                aria-label={`Select withdrawal for ${w.userName} (${fmt(w.amountUSD)})`}
                className="mt-1 shrink-0"
              />
            )}
            <Avatar className="size-10 shrink-0">
              <AvatarFallback className="bg-primary/10 text-primary">{w.userAvatar}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{w.userName}</p>
              <p className="truncate text-xs text-muted-foreground">{w.userEmail}</p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-base font-semibold tabular-nums sm:text-lg">{fmt(w.amountUSD)}</p>
            <p className="text-xs tabular-nums text-muted-foreground">
              {currency === "USD" ? `≈ ৳${convertCurrency(w.amountUSD, "USD", "BDT").toFixed(0)}` : `≈ $${w.amountUSD.toFixed(2)}`}
            </p>
          </div>
        </div>

        {/* Full-width body */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={w.fraudRisk === "high"
                ? "border-destructive/30 bg-destructive/10 text-destructive-text"
                : w.fraudRisk === "medium"
                  ? "border-warning/30 bg-warning/10 text-warning-text"
                  : "border-success/30 bg-success/10 text-success-text"}
            >
              <AlertTriangle className="mr-1 size-3" />
              <span className="tabular-nums">{w.fraudRisk} risk {w.riskScore > 0 ? `(${w.riskScore})` : ""}</span>
            </Badge>
            <span className="text-xs tabular-nums text-muted-foreground">{w.submittedAt}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <PaymentMethodIcon method={w.method} className="size-5 shrink-0 rounded-md" hideBadge />
            <span>{w.method}</span>
            <span className="break-all font-mono tabular-nums">{w.accountNumber}</span>
          </div>

          {w.completedTasksCount !== undefined && (
            <p className="text-xs tabular-nums text-muted-foreground">{w.completedTasksCount} tasks completed</p>
          )}

          {hasBalance && (
            <div>
              <div className="mb-1 flex items-center justify-between text-xs tabular-nums text-muted-foreground">
                <span>Withdrawing {Math.round(pct)}% of balance</span>
                <span>Bal: {fmt(w.walletBalance)}</span>
              </div>
              <Progress value={pct} className="h-1.5" />
            </div>
          )}

          {w.adminNote && (
            <div className={`rounded-lg px-3 py-1.5 text-xs break-words ${w.status === "rejected" ? "bg-destructive/5 border border-destructive/20 text-destructive-text" : "bg-info/5 border border-info/20 text-info"}`}>
              {w.adminNote}
            </div>
          )}
        </div>

        {/* Full-width action footer */}
        {w.status === "pending" && (
          <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:flex-wrap">
            <Button size="sm" variant="outline" className="col-span-2 sm:col-span-1" onClick={() => setSelectedW(w)}>
              <Eye className="size-3.5" /> Details
            </Button>
            <Button size="sm" variant="success" onClick={() => { setSelectedW(w); setReviewAction("approve"); }}>
              <CheckCircle className="size-3.5" /> Approve
            </Button>
            <Button size="sm" variant="destructive" onClick={() => { setSelectedW(w); setReviewAction("reject"); }}>
              <XCircle className="size-3.5" /> Reject
            </Button>
          </div>
        )}
        {w.processedAt && w.status !== "pending" && (
          <p className="text-xs tabular-nums text-muted-foreground capitalize">{w.status === "completed" ? "Completed" : w.status === "processing" ? "Processing since" : "Rejected"}: {w.processedAt}</p>
        )}
      </Card>
    );
  };

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={Banknote}
        title="Withdrawal Management"
        description="Process user withdrawal requests"
        action={(
          <Button onClick={handleExport} variant="outline" size="sm">
            <Download className="size-4" />
            Export
          </Button>
        )}
      />

      {isLoading && (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <TransactionItemSkeleton key={i} />
          ))}
        </div>
      )}
      {!isLoading && loadError && (
        <Card role="alert" className="gap-0 border-destructive/30 bg-destructive/5 p-4">
          <div className="flex flex-col items-center gap-3 py-2 text-center sm:flex-row sm:justify-between sm:text-left">
            <p className="text-sm font-medium text-destructive-text">Failed to load withdrawals. Please try again.</p>
            <Button size="sm" variant="outline" onClick={retryLoad}>Retry</Button>
          </div>
        </Card>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 tabular-nums">
        <StatCard icon={Clock} label={`Pending (${pending.length})`} value={fmt(totalPendingUSD)} iconColor="text-warning-text" iconBgColor="bg-warning/10" />
        <StatCard icon={RefreshCw} label={`Processing (${processing.length})`} value={fmt(totalProcessingUSD)} iconColor="text-info" iconBgColor="bg-info/10" />
        <StatCard icon={CheckCircle} label="Completed" value={fmt(totalCompletedUSD)} iconColor="text-success-text" iconBgColor="bg-success/10" />
        <StatCard icon={AlertTriangle} label="High Risk (Pending)" value={highRiskPendingCount.toString()} iconColor="text-destructive-text" iconBgColor="bg-destructive/10" />
      </div>

      {/* Search */}
      <FilterBar>
        <SearchInput
          placeholder="Search by user or account..."
          value={searchQuery}
          onValueChange={setSearchQuery}
        />
        <Select value={riskFilter} onValueChange={(value) => setRiskFilter(value as "all" | "high" | "medium" | "low")}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Filter by risk level">
            <SelectValue placeholder="Risk" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Risks</SelectItem>
            <SelectItem value="high">High Risk</SelectItem>
            <SelectItem value="medium">Medium Risk</SelectItem>
            <SelectItem value="low">Low Risk</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      {/* Bulk actions */}
      <BulkActionBar
        count={selected.length}
        itemLabel={selected.length === 1 ? "withdrawal selected" : "withdrawals selected"}
        onClear={() => setSelected([])}
      >
        <Button size="sm" variant="success" onClick={() => setBulkAction("approve")}>
          <CheckCircle className="size-3.5" /> Approve
        </Button>
        <Button size="sm" variant="destructive" onClick={() => setBulkAction("reject")}>
          <XCircle className="size-3.5" /> Reject
        </Button>
      </BulkActionBar>

      {/* Tabs */}
      <Tabs defaultValue="pending">
        <TabsList variant="scrollable">
          <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="processing">Processing ({processing.length})</TabsTrigger>
          <TabsTrigger value="completed">Completed ({completed.length})</TabsTrigger>
          <TabsTrigger value="rejected">Rejected ({rejected.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pending.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/50 px-3 py-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium tabular-nums">
                <Checkbox
                  checked={pending.length > 0 && pending.every((w) => selected.includes(w.id))}
                  onCheckedChange={(chk) => setSelected(chk ? pending.map((w) => w.id) : [])}
                  aria-label="Select all pending withdrawals"
                />
                <span>Select all pending ({pending.length})</span>
              </label>
            </div>
          )}
          {pending.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={CheckCircle}
                title="All caught up!"
                description="No pending withdrawals to process."
              />
            </Card>
          ) : (
            pending.map((w) => <WithdrawalCard key={w.id} w={w} showCheckbox />)
          )}
        </TabsContent>

        <TabsContent value="processing" className="mt-4 space-y-3">
          {processing.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={RefreshCw}
                title="No withdrawals in processing"
                description="Approved withdrawals awaiting payout will appear here."
              />
            </Card>
          ) : (
            processing.map((w) => <WithdrawalCard key={w.id} w={w} />)
          )}
        </TabsContent>

        <TabsContent value="completed" className="mt-4 space-y-3">
          {completed.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={CheckCircle}
                title="No completed withdrawals"
                description="Paid out withdrawals will appear here."
              />
            </Card>
          ) : (
            completed.map((w) => <WithdrawalCard key={w.id} w={w} />)
          )}
        </TabsContent>

        <TabsContent value="rejected" className="mt-4 space-y-3">
          {rejected.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={XCircle}
                title="No rejected withdrawals"
                description="Rejected withdrawal requests will appear here."
              />
            </Card>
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
                <Avatar className="size-12 shrink-0"><AvatarFallback className="text-lg">{selectedW.userAvatar}</AvatarFallback></Avatar>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold">{selectedW.userName}</p>
                  <p className="break-all text-sm text-muted-foreground">{selectedW.userEmail}</p>
                </div>
              </div>
              <div className="grid gap-3 text-sm sm:grid-cols-2 tabular-nums">
                <div className="min-w-0 rounded-lg border p-3"><p className="text-xs text-muted-foreground">Amount</p><p className="font-semibold">{fmt(selectedW.amountUSD)}</p></div>
                <div className="min-w-0 rounded-lg border p-3"><p className="text-xs text-muted-foreground">Wallet Balance</p><p className="font-semibold">{fmt(selectedW.walletBalance)}</p></div>
                <div className="min-w-0 rounded-lg border p-3"><p className="text-xs text-muted-foreground">Method</p><p className="font-medium flex items-center gap-2"><PaymentMethodIcon method={selectedW.method} className="size-5 shrink-0 rounded-md" hideBadge />{selectedW.method}</p></div>
                <div className="min-w-0 rounded-lg border p-3"><p className="text-xs text-muted-foreground">Account</p><p className="font-mono text-sm break-all">{selectedW.accountNumber}</p></div>
                <div className="min-w-0 rounded-lg border p-3 sm:col-span-2">
                  <p className="text-xs text-muted-foreground">Fraud Risk</p>
                  <p className="font-medium capitalize">{selectedW.fraudRisk} {selectedW.riskScore > 0 ? `(${selectedW.riskScore})` : ""}</p>
                </div>
              </div>
              {selectedW.completedTasksCount !== undefined && (
                <div className="rounded-lg border p-3 text-sm"><p className="text-xs text-muted-foreground">Tasks Completed</p><p className="font-medium tabular-nums">{selectedW.completedTasksCount} tasks</p></div>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSelectedW(null)}>Close</Button>
            <Button variant="destructive" onClick={() => setReviewAction("reject")}><XCircle className="size-4" />Reject</Button>
            <Button variant="success" onClick={() => setReviewAction("approve")}><CheckCircle className="size-4" />Approve</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reviewAction !== null} onOpenChange={() => { setReviewAction(null); setAdminNote(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewAction === "approve" ? "Approve Withdrawal" : "Reject Withdrawal"}</DialogTitle>
            <DialogDescription>
              {reviewAction === "approve"
                ? `Move ${fmt(selectedW?.amountUSD ?? 0)} withdrawal to processing queue`
                : "Reject and notify the user"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {reviewAction === "approve" ? (
              <div className="rounded-xl border border-success/30 bg-success/5 p-4 space-y-2 text-sm">
                <div className="flex justify-between gap-3"><span className="shrink-0 text-muted-foreground">User</span><span className="min-w-0 break-words text-right font-medium">{selectedW?.userName}</span></div>
                <div className="flex justify-between gap-3"><span className="shrink-0 text-muted-foreground">Amount</span><span className="font-semibold tabular-nums text-success-text">{fmt(selectedW?.amountUSD ?? 0)}</span></div>
                <div className="flex justify-between gap-3"><span className="shrink-0 text-muted-foreground">Method</span><span className="text-right">{selectedW?.method}</span></div>
                <div className="flex justify-between gap-3"><span className="shrink-0 text-muted-foreground">Account</span><span className="min-w-0 break-all text-right font-mono text-xs">{selectedW?.accountNumber}</span></div>
              </div>
            ) : (
              <div>
                <Label htmlFor="withdrawal-rejection-reason">Rejection Reason <span className="text-destructive-text">*</span></Label>
                <Textarea id="withdrawal-rejection-reason" placeholder="e.g., Suspicious activity detected..." value={adminNote} onChange={(e) => setAdminNote(e.target.value)} className="mt-2" rows={3} />
              </div>
            )}
            {reviewAction === "approve" && (
              <div>
                <Label htmlFor="withdrawal-admin-note">Admin Note (Optional)</Label>
                <Textarea id="withdrawal-admin-note" placeholder="Internal note..." value={adminNote} onChange={(e) => setAdminNote(e.target.value)} className="mt-2" rows={2} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReviewAction(null); setAdminNote(""); }}>Cancel</Button>
            <Button
              variant={reviewAction === "approve" ? "success" : "destructive"}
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
    </PageContainer>
  );
}
