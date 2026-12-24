import { useState, useEffect } from "react";
import {
  CheckCircle, XCircle, Eye, Download, Filter,
  Clock, Banknote, TrendingUp,
} from "lucide-react";
import { PaymentMethodIcon } from "../../components/PaymentMethodIcon";
import { paymentMethodLabel, PAYMENT_METHODS } from "@/lib/paymentMethods";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Checkbox } from "../../components/ui/checkbox";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { BulkActionBar } from "../../components/ui/bulk-action-bar";
import { FilterBar, SearchInput } from "../../components/ui/filter-bar";
import { EmptyState } from "../../components/EmptyState";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogFooter,
} from "../../components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../../components/ui/select";
import { StatCard } from "../../components/StatCard";
import { TransactionItemSkeleton } from "../../components/LoadingSkeletons";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import {
  fetchDepositsForAdmin,
  logAdminExportRemote,
  rejectDepositRemote,
} from "@/lib/api/mutationApi";
import { approveDepositRemote } from "@/lib/api/safeFinancialApi";
import { datedCsvName, downloadCsv } from "@/lib/exportCsv";
import type { Transaction } from "@/lib/models";

interface Deposit {
  id: string;
  agentId: string;
  agentName: string;
  agentEmail: string;
  agentAvatar: string;
  amountUSD: number;
  method: string;
  accountNumber: string;
  transactionRef: string;
  proof: string;
  submittedAt: string;
  status: "pending" | "approved" | "rejected";
  adminNote?: string;
  processedAt?: string;
}

function mapTransactionToDeposit(t: Transaction): Deposit {
  const meta = (t.meta ?? {}) as Record<string, string>;
  // Resolve via the shared helper so legacy ("bKash") and new ("usdt_trc20")
  // values both render with the proper brand label.
  const rawMethod = meta.method ?? t.description ?? "bank";
  const method = paymentMethodLabel(rawMethod);

  const status: Deposit["status"] =
    t.status === "approved" || t.status === "rejected" ? t.status : "pending";

  return {
    id: t.id,
    agentId: t.userId,
    agentName: meta.account_name ?? t.userId,
    agentEmail: meta.user_email ?? "",
    agentAvatar: (meta.account_name ?? t.userId).charAt(0).toUpperCase(),
    amountUSD: t.amountUSD,
    method,
    accountNumber: meta.account_number ?? "",
    transactionRef: meta.transaction_id ?? t.id,
    proof: meta.proof_url ?? "",
    submittedAt: t.date,
    status,
    adminNote: t.rejectionReason,
    processedAt: t.reviewedAt,
  };
}

export function AdminDeposits() {
  const { currency } = useApp();
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [selectedDeposit, setSelectedDeposit] = useState<Deposit | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<"approve" | "reject" | null>(null);

  useEffect(() => {
    setIsLoading(true);
    setLoadError(false);
    fetchDepositsForAdmin()
      .then((data) => setDeposits(data.map(mapTransactionToDeposit)))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false));
  }, []);

  const retryLoad = () => {
    setIsLoading(true);
    setLoadError(false);
    fetchDepositsForAdmin()
      .then((data) => setDeposits(data.map(mapTransactionToDeposit)))
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false));
  };

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  const matchesFilters = (d: Deposit) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q ||
      d.agentName.toLowerCase().includes(q) ||
      d.agentEmail.toLowerCase().includes(q) ||
      d.transactionRef.toLowerCase().includes(q) ||
      d.accountNumber.toLowerCase().includes(q);
    const matchesMethod = methodFilter === "all" || d.method === methodFilter;
    return matchesSearch && matchesMethod;
  };

  const pending = deposits.filter((d) => d.status === "pending" && matchesFilters(d));
  const approved = deposits.filter((d) => d.status === "approved" && matchesFilters(d));
  const rejected = deposits.filter((d) => d.status === "rejected" && matchesFilters(d));

  const totalPending = pending.reduce((s, d) => s + d.amountUSD, 0);
  const totalApproved = approved.reduce((s, d) => s + d.amountUSD, 0);
  const totalVolume = deposits.reduce((s, d) => s + d.amountUSD, 0);

  const handleReview = async () => {
    if (!selectedDeposit || !reviewAction || isProcessing) return;
    if (reviewAction === "reject" && !adminNote.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    setIsProcessing(true);
    try {
      if (reviewAction === "approve") {
        await approveDepositRemote(selectedDeposit.id, selectedDeposit.agentId, selectedDeposit.amountUSD);
        setDeposits((prev) =>
          prev.map((d) =>
            d.id === selectedDeposit.id
              ? { ...d, status: "approved" as const, adminNote, processedAt: new Date().toLocaleString() }
              : d
          )
        );
        toast.success(`$${selectedDeposit.amountUSD} deposit approved — wallet credited`);
      } else {
        await rejectDepositRemote(selectedDeposit.id, adminNote);
        setDeposits((prev) =>
          prev.map((d) =>
            d.id === selectedDeposit.id
              ? { ...d, status: "rejected" as const, adminNote, processedAt: new Date().toLocaleString() }
              : d
          )
        );
        toast.success("Deposit rejected — agent notified");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setIsProcessing(false);
    }
    setSelectedDeposit(null);
    setReviewAction(null);
    setAdminNote("");
  };

  const handleBulkApprove = async () => {
    const ids = [...selected];
    setSelected([]);
    setBulkAction(null);
    let failed = 0;
    await Promise.all(
      ids.map((id) => {
        const deposit = deposits.find((d) => d.id === id);
        if (!deposit) return Promise.resolve();
        return approveDepositRemote(id, deposit.agentId, deposit.amountUSD)
          .then(() =>
            setDeposits((prev) =>
              prev.map((d) =>
                d.id === id ? { ...d, status: "approved" as const, processedAt: new Date().toLocaleString() } : d
              )
            )
          )
          .catch(() => { failed++; });
      })
    );
    if (failed > 0) toast.error(`${failed} approval(s) failed`);
    else toast.success(`${ids.length} deposits approved`);
  };

  const handleBulkReject = async () => {
    const ids = [...selected];
    setSelected([]);
    setBulkAction(null);
    let failed = 0;
    await Promise.all(
      ids.map((id) =>
        rejectDepositRemote(id, "Bulk rejected by admin")
          .then(() =>
            setDeposits((prev) =>
              prev.map((d) =>
                d.id === id
                  ? { ...d, status: "rejected" as const, adminNote: "Bulk rejected by admin", processedAt: new Date().toLocaleString() }
                  : d
              )
            )
          )
          .catch(() => { failed++; })
      )
    );
    if (failed > 0) toast.error(`${failed} rejection(s) failed`);
    else toast.success(`${ids.length} deposits rejected`);
  };

  const handleExport = () => {
    downloadCsv(
      datedCsvName("admin_deposits"),
      deposits.map((d) => ({
        id: d.id,
        agent_id: d.agentId,
        agent_name: d.agentName,
        agent_email: d.agentEmail,
        amount_usd: d.amountUSD,
        method: d.method,
        account_number: d.accountNumber,
        transaction_ref: d.transactionRef,
        status: d.status,
        submitted_at: d.submittedAt,
        processed_at: d.processedAt,
        admin_note: d.adminNote,
      })),
    );
    void logAdminExportRemote("admin_deposits", deposits.length, { methodFilter });
    toast.success("Deposit report exported");
  };

  const DepositCard = ({ deposit, showCheckbox = false }: { deposit: Deposit; showCheckbox?: boolean }) => (
    <Card className={`gap-3 border-l-4 p-4 ${deposit.status === "pending" ? "border-l-warning" : deposit.status === "approved" ? "border-l-success" : "border-l-destructive"}`}>
      {/* Top row: checkbox + avatar + identity + amount */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {showCheckbox && (
            <Checkbox
              checked={selected.includes(deposit.id)}
              onCheckedChange={(chk) =>
                setSelected(chk ? [...selected, deposit.id] : selected.filter((id) => id !== deposit.id))
              }
              aria-label={`Select deposit from ${deposit.agentName} (${fmt(deposit.amountUSD)})`}
              className="mt-1 shrink-0"
            />
          )}
          <Avatar className="size-10 shrink-0">
            <AvatarFallback className="bg-primary/10 text-primary">{deposit.agentAvatar}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{deposit.agentName}</p>
            <p className="truncate text-xs text-muted-foreground">{deposit.agentEmail}</p>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-base font-semibold tabular-nums text-success-text sm:text-lg">{fmt(deposit.amountUSD)}</p>
          <p className="text-xs tabular-nums text-muted-foreground">
            {currency === "USD" ? `≈ ৳${convertCurrency(deposit.amountUSD, "USD", "BDT").toFixed(0)}` : `≈ $${deposit.amountUSD.toFixed(2)}`}
          </p>
        </div>
      </div>

      {/* Full-width body */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="text-xs">{deposit.method}</Badge>
          <span className="text-xs tabular-nums text-muted-foreground">{deposit.submittedAt}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
          <PaymentMethodIcon method={deposit.method} className="size-5 shrink-0 rounded-md" hideBadge />
          {deposit.accountNumber && <span className="break-all font-mono tabular-nums">{deposit.accountNumber}</span>}
          <span className="break-all font-mono">Ref: {deposit.transactionRef}</span>
        </div>
        {deposit.adminNote && (
          <div className={`rounded-lg px-3 py-2 text-xs break-words ${deposit.status === "rejected" ? "bg-destructive/5 border border-destructive/20 text-destructive-text" : "bg-success/5 border border-success/20 text-success-text"}`}>
            {deposit.adminNote}
          </div>
        )}
      </div>

      {/* Full-width action footer */}
      {deposit.status === "pending" && (
        <div className="grid grid-cols-2 gap-2 pt-1 sm:flex sm:flex-wrap">
          <Button size="sm" variant="outline" className="col-span-2 sm:col-span-1" onClick={() => setSelectedDeposit(deposit)}>
            <Eye className="size-3.5" /> View Proof
          </Button>
          <Button size="sm" variant="success" onClick={() => { setSelectedDeposit(deposit); setReviewAction("approve"); }}>
            <CheckCircle className="size-3.5" /> Approve
          </Button>
          <Button size="sm" variant="destructive" onClick={() => { setSelectedDeposit(deposit); setReviewAction("reject"); }}>
            <XCircle className="size-3.5" /> Reject
          </Button>
        </div>
      )}
      {deposit.status !== "pending" && deposit.processedAt && (
        <p className="text-xs tabular-nums text-muted-foreground">Processed: {deposit.processedAt}</p>
      )}
    </Card>
  );

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={Banknote}
        title="Deposit Management"
        description="Review and approve agent deposits"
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
        <Card className="gap-0 p-4">
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <p className="text-sm text-destructive-text">Failed to load deposits.</p>
            <Button size="sm" variant="outline" onClick={retryLoad}>Retry</Button>
          </div>
        </Card>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 tabular-nums">
        <StatCard icon={Clock} label="Pending Deposits" value={pending.length.toString()} subtitle={fmt(totalPending)} iconColor="text-warning-text" iconBgColor="bg-warning/10" />
        <StatCard icon={CheckCircle} label="Approved Total" value={fmt(totalApproved)} subtitle={`${approved.length} deposits`} iconColor="text-success-text" iconBgColor="bg-success/10" />
        <div className="col-span-2 sm:col-span-1">
          <StatCard icon={TrendingUp} label="All Time Volume" value={fmt(totalVolume)} iconColor="text-primary" iconBgColor="bg-primary/10" />
        </div>
      </div>

      {/* Search & Filter */}
      <FilterBar>
        <SearchInput
          placeholder="Search by agent or transaction ref..."
          value={searchQuery}
          onValueChange={setSearchQuery}
        />
        <Select value={methodFilter} onValueChange={setMethodFilter}>
          <SelectTrigger className="w-full sm:w-44" aria-label="Filter by payment method">
            <Filter className="size-4 shrink-0" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Methods</SelectItem>
            {PAYMENT_METHODS.map((m) => (
              <SelectItem key={m.id} value={m.label}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBar>

      {/* Bulk actions */}
      <BulkActionBar
        count={selected.length}
        itemLabel={selected.length === 1 ? "deposit selected" : "deposits selected"}
        onClear={() => setSelected([])}
      >
        <Button size="sm" variant="success" onClick={() => setBulkAction("approve")}>
          <CheckCircle className="size-3.5" /> Approve All
        </Button>
        <Button size="sm" variant="destructive" onClick={() => setBulkAction("reject")}>
          <XCircle className="size-3.5" /> Reject All
        </Button>
      </BulkActionBar>

      {/* Tabs */}
      <Tabs defaultValue="pending">
        <TabsList variant="scrollable">
          <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="approved">Approved ({approved.length})</TabsTrigger>
          <TabsTrigger value="rejected">Rejected ({rejected.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pending.length > 0 && (
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/50 px-3 py-2">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium tabular-nums">
                <Checkbox
                  checked={pending.length > 0 && pending.every((d) => selected.includes(d.id))}
                  onCheckedChange={(chk) => setSelected(chk ? pending.map((d) => d.id) : [])}
                  aria-label="Select all pending deposits"
                />
                <span>Select all pending ({pending.length})</span>
              </label>
            </div>
          )}
          {pending.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={CheckCircle}
                title="All clear!"
                description="No pending deposits to review."
              />
            </Card>
          ) : (
            pending.map((d) => <DepositCard key={d.id} deposit={d} showCheckbox />)
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-4 space-y-3">
          {approved.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={Banknote}
                title="No approved deposits"
                description="Approved agent deposits will appear here."
              />
            </Card>
          ) : (
            approved.map((d) => <DepositCard key={d.id} deposit={d} />)
          )}
        </TabsContent>

        <TabsContent value="rejected" className="mt-4 space-y-3">
          {rejected.length === 0 ? (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={XCircle}
                title="No rejected deposits"
                description="Rejected deposit requests will appear here."
              />
            </Card>
          ) : (
            rejected.map((d) => <DepositCard key={d.id} deposit={d} />)
          )}
        </TabsContent>
      </Tabs>

      {/* View Proof Dialog */}
      <Dialog open={selectedDeposit !== null && reviewAction === null} onOpenChange={() => setSelectedDeposit(null)}>
        <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
          <DialogHeader className="shrink-0 border-b px-4 py-4 sm:px-6">
            <DialogTitle>Deposit Proof</DialogTitle>
            <DialogDescription>Verify payment details before approving</DialogDescription>
          </DialogHeader>
          {selectedDeposit && (
            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="min-w-0 rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Agent</p>
                  <p className="break-words font-medium">{selectedDeposit.agentName}</p>
                </div>
                <div className="min-w-0 rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Amount</p>
                  <p className="font-semibold tabular-nums text-success-text">{fmt(selectedDeposit.amountUSD)}</p>
                </div>
                <div className="min-w-0 rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Method</p>
                  <p className="font-medium flex items-center gap-2"><PaymentMethodIcon method={selectedDeposit.method} className="size-5 shrink-0 rounded-md" hideBadge />{selectedDeposit.method}</p>
                </div>
                <div className="min-w-0 rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Reference</p>
                  <p className="font-mono text-xs break-all sm:text-sm">{selectedDeposit.transactionRef}</p>
                </div>
              </div>
              <div>
                <Label>Payment Screenshot</Label>
                {selectedDeposit.proof ? (
                  <img src={selectedDeposit.proof} alt="Payment proof" className="mt-2 max-h-[55dvh] w-full rounded-lg border bg-muted/30 object-contain" />
                ) : (
                  <p className="mt-2 rounded-lg border p-3 text-sm text-muted-foreground">No screenshot attached.</p>
                )}
              </div>
            </div>
          )}
          <DialogFooter className="shrink-0 gap-2 border-t bg-card px-4 py-3 sm:px-6">
            <Button variant="outline" onClick={() => setSelectedDeposit(null)}>Close</Button>
            <Button variant="destructive" onClick={() => setReviewAction("reject")}><XCircle className="size-4" />Reject</Button>
            <Button variant="success" onClick={() => setReviewAction("approve")}><CheckCircle className="size-4" />Approve</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Action Dialog */}
      <Dialog open={reviewAction !== null} onOpenChange={() => { setReviewAction(null); setAdminNote(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewAction === "approve" ? "Approve Deposit" : "Reject Deposit"}</DialogTitle>
            <DialogDescription>
              {reviewAction === "approve"
                ? `Approve $${selectedDeposit?.amountUSD.toFixed(2)} from ${selectedDeposit?.agentName}? Funds will be credited to their wallet.`
                : "Provide a rejection reason. The agent will be notified via notification."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {reviewAction === "approve" ? (
              <div className="rounded-xl border border-success/30 bg-success/5 p-4 space-y-2 text-sm">
                <div className="flex justify-between gap-3"><span className="shrink-0 text-muted-foreground">Agent</span><span className="min-w-0 break-words text-right font-medium">{selectedDeposit?.agentName}</span></div>
                <div className="flex justify-between gap-3"><span className="shrink-0 text-muted-foreground">Amount</span><span className="font-semibold tabular-nums text-success-text">{fmt(selectedDeposit?.amountUSD ?? 0)}</span></div>
                <div className="flex justify-between gap-3"><span className="shrink-0 text-muted-foreground">Method</span><span className="text-right">{selectedDeposit?.method}</span></div>
                <div className="flex justify-between gap-3"><span className="shrink-0 text-muted-foreground">Ref</span><span className="min-w-0 break-all text-right font-mono text-xs">{selectedDeposit?.transactionRef}</span></div>
              </div>
            ) : (
              <div>
                <Label htmlFor="admin-note">Rejection Reason <span className="text-destructive-text">*</span></Label>
                <Textarea
                  id="admin-note"
                  placeholder="e.g., Transaction reference not found in records..."
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  className="mt-2"
                  rows={3}
                />
              </div>
            )}
            {reviewAction === "approve" && (
              <div>
                <Label htmlFor="admin-note-optional">Admin Note (Optional)</Label>
                <Textarea
                  id="admin-note-optional"
                  placeholder="Internal note (optional)..."
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  className="mt-2"
                  rows={2}
                />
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

      {/* Bulk Confirm Dialogs */}
      <ConfirmDialog
        open={bulkAction === "approve"}
        onOpenChange={(o) => { if (!o) setBulkAction(null); }}
        title={`Approve ${selected.length} Deposits?`}
        description={`Funds will be credited to ${selected.length} agent wallets immediately. Total: ${fmt(deposits.filter((d) => selected.includes(d.id)).reduce((s, d) => s + d.amountUSD, 0))}`}
        confirmLabel="Approve All"
        onConfirm={handleBulkApprove}
      />
      <ConfirmDialog
        open={bulkAction === "reject"}
        onOpenChange={(o) => { if (!o) setBulkAction(null); }}
        title={`Reject ${selected.length} Deposits?`}
        description="All selected deposits will be rejected and agents notified. This cannot be undone."
        confirmLabel="Reject All"
        variant="destructive"
        onConfirm={handleBulkReject}
      />
    </PageContainer>
  );
}
