import { useState, useEffect } from "react";
import {
  CheckCircle, XCircle, Eye, DollarSign, Search, Download, Filter,
  TrendingUp, Clock, AlertTriangle, Banknote, Building, Smartphone,
  ChevronRight, RefreshCw,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Checkbox } from "../../components/ui/checkbox";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogFooter,
} from "../../components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../../components/ui/select";
import { StatCard } from "../../components/StatCard";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { useApp } from "../../contexts/AppContext";
import { formatCurrency } from "../../components/CurrencyToggle";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import {
  fetchDepositsForAdmin,
  approveDepositRemote,
  rejectDepositRemote,
} from "@/lib/api/mutationApi";
import type { Transaction } from "@/lib/models";

interface Deposit {
  id: string;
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

const initialDeposits: Deposit[] = [
  {
    id: "d1", agentName: "Agent One BD", agentEmail: "agent1@example.com", agentAvatar: "A",
    amountUSD: 500, method: "bKash", accountNumber: "01712345678",
    transactionRef: "BKS2604261001", proof: "https://placehold.co/600x400/3d8bff/white?text=bKash+Receipt",
    submittedAt: "2026-04-26 02:30 PM", status: "pending",
  },
  {
    id: "d2", agentName: "Digital Task Hub", agentEmail: "digitaltask@example.com", agentAvatar: "D",
    amountUSD: 1000, method: "Bank Transfer", accountNumber: "ACC123456789",
    transactionRef: "DBB2604250043", proof: "https://placehold.co/600x400/10b981/white?text=Bank+Receipt",
    submittedAt: "2026-04-25 11:00 AM", status: "pending",
  },
  {
    id: "d3", agentName: "PromoWave BD", agentEmail: "promowave@example.com", agentAvatar: "P",
    amountUSD: 200, method: "Nagad", accountNumber: "01923456789",
    transactionRef: "NGD2604260801", proof: "https://placehold.co/600x400/f59e0b/white?text=Nagad+Receipt",
    submittedAt: "2026-04-26 08:30 AM", status: "pending",
  },
  {
    id: "d4", agentName: "Agent One BD", agentEmail: "agent1@example.com", agentAvatar: "A",
    amountUSD: 750, method: "Nagad", accountNumber: "01712345678",
    transactionRef: "NGD2604100301", proof: "https://placehold.co/600x400/34d399/white?text=Receipt",
    submittedAt: "2026-04-10 03:00 PM", status: "approved",
    adminNote: "Verified via bank statement", processedAt: "2026-04-10 04:30 PM",
  },
  {
    id: "d5", agentName: "Digital Task Hub", agentEmail: "digitaltask@example.com", agentAvatar: "D",
    amountUSD: 2000, method: "Bank Transfer", accountNumber: "ACC123456789",
    transactionRef: "DBB2604201000", proof: "https://placehold.co/600x400/8b5cf6/white?text=Bank+Transfer",
    submittedAt: "2026-04-20 10:00 AM", status: "approved",
    adminNote: "Large deposit - extra verification done", processedAt: "2026-04-20 01:00 PM",
  },
  {
    id: "d6", agentName: "PromoWave BD", agentEmail: "promowave@example.com", agentAvatar: "P",
    amountUSD: 800, method: "Bank Transfer", accountNumber: "PW456789012",
    transactionRef: "DBB2604150301", proof: "https://placehold.co/600x400/34d399/white?text=Proof",
    submittedAt: "2026-04-15 03:00 PM", status: "approved", processedAt: "2026-04-15 05:00 PM",
  },
  {
    id: "d7", agentName: "Agent One BD", agentEmail: "agent1@example.com", agentAvatar: "A",
    amountUSD: 300, method: "bKash", accountNumber: "01712345678",
    transactionRef: "BKS2604050502", proof: "https://placehold.co/600x400/ef4444/white?text=Invalid",
    submittedAt: "2026-04-05 05:00 PM", status: "rejected",
    adminNote: "Transaction reference not found in bank records", processedAt: "2026-04-05 07:00 PM",
  },
];

const methodIcon = (method: string) => {
  if (method === "bKash") return <Smartphone className="size-4 text-pink-500" />;
  if (method === "Nagad") return <Smartphone className="size-4 text-orange-500" />;
  return <Building className="size-4 text-blue-500" />;
};

function mapTransactionToDeposit(t: Transaction): Deposit {
  const desc = t.description ?? "";
  let method = "Bank Transfer";
  if (desc.toLowerCase().includes("bkash")) method = "bKash";
  else if (desc.toLowerCase().includes("nagad")) method = "Nagad";

  const status: Deposit["status"] =
    t.status === "approved" || t.status === "rejected" ? t.status : "pending";

  return {
    id: t.id,
    agentName: t.userId,
    agentEmail: "",
    agentAvatar: t.userId.charAt(0).toUpperCase(),
    amountUSD: t.amountUSD,
    method,
    accountNumber: "",
    transactionRef: t.id,
    proof: "",
    submittedAt: t.date,
    status,
  };
}

export function AdminDeposits() {
  const { currency } = useApp();
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [selectedDeposit, setSelectedDeposit] = useState<Deposit | null>(null);
  const [reviewAction, setReviewAction] = useState<"approve" | "reject" | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<"approve" | "reject" | null>(null);

  useEffect(() => {
    setIsLoading(true);
    fetchDepositsForAdmin()
      .then((data) => setDeposits(data.map(mapTransactionToDeposit)))
      .catch(console.error)
      .finally(() => setIsLoading(false));
  }, []);

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  const pending = deposits.filter(
    (d) =>
      d.status === "pending" &&
      (searchQuery ? d.agentName.toLowerCase().includes(searchQuery.toLowerCase()) || d.transactionRef.toLowerCase().includes(searchQuery.toLowerCase()) : true) &&
      (methodFilter === "all" || d.method === methodFilter)
  );
  const approved = deposits.filter((d) => d.status === "approved");
  const rejected = deposits.filter((d) => d.status === "rejected");

  const totalPending = pending.reduce((s, d) => s + d.amountUSD, 0);
  const totalApproved = approved.reduce((s, d) => s + d.amountUSD, 0);
  const totalVolume = deposits.reduce((s, d) => s + d.amountUSD, 0);

  const handleReview = async () => {
    if (!selectedDeposit || !reviewAction) return;
    if (reviewAction === "reject" && !adminNote.trim()) {
      toast.error("Please provide a rejection reason");
      return;
    }
    try {
      if (reviewAction === "approve") {
        await approveDepositRemote(selectedDeposit.id, selectedDeposit.agentName, selectedDeposit.amountUSD);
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
        return approveDepositRemote(id, deposit.agentName, deposit.amountUSD)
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
    const csv = "data:text/csv;charset=utf-8,ID,Agent,Amount (USD),Method,Ref,Status,Submitted\n" +
      deposits.map((d) => `${d.id},${d.agentName},${d.amountUSD},${d.method},${d.transactionRef},${d.status},${d.submittedAt}`).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csv));
    link.setAttribute("download", `deposits_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Deposit report exported");
  };

  const DepositCard = ({ deposit, showCheckbox = false }: { deposit: Deposit; showCheckbox?: boolean }) => (
    <Card className={`p-4 border-l-4 ${deposit.status === "pending" ? "border-l-warning" : deposit.status === "approved" ? "border-l-success" : "border-l-destructive"}`}>
      <div className="flex items-start gap-3">
        {showCheckbox && (
          <Checkbox
            checked={selected.includes(deposit.id)}
            onCheckedChange={(chk) =>
              setSelected(chk ? [...selected, deposit.id] : selected.filter((id) => id !== deposit.id))
            }
            className="mt-1"
          />
        )}
        <Avatar className="size-10">
          <AvatarFallback className="bg-primary/10 text-primary">{deposit.agentAvatar}</AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-medium">{deposit.agentName}</p>
                <Badge variant="outline" className="text-xs">{deposit.method}</Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{deposit.agentEmail}</p>
              <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                {methodIcon(deposit.method)}
                <span>{deposit.accountNumber}</span>
                <span className="font-mono">Ref: {deposit.transactionRef}</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{deposit.submittedAt}</p>
              {deposit.adminNote && (
                <div className={`mt-2 rounded-lg px-3 py-2 text-xs ${deposit.status === "rejected" ? "bg-destructive/5 border border-destructive/20 text-destructive" : "bg-success/5 border border-success/20 text-success"}`}>
                  {deposit.adminNote}
                </div>
              )}
            </div>
            <div className="text-right shrink-0">
              <p className="text-lg font-semibold text-success">{fmt(deposit.amountUSD)}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {currency === "USD" ? `≈ ৳${convertCurrency(deposit.amountUSD, "USD", "BDT").toFixed(0)}` : `≈ $${deposit.amountUSD.toFixed(2)}`}
              </p>
            </div>
          </div>

          {deposit.status === "pending" && (
            <div className="mt-3 flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setSelectedDeposit(deposit)}>
                <Eye className="size-3.5" /> View Proof
              </Button>
              <Button size="sm" className="gap-1.5 bg-success hover:bg-success/90" onClick={() => { setSelectedDeposit(deposit); setReviewAction("approve"); }}>
                <CheckCircle className="size-3.5" /> Approve
              </Button>
              <Button size="sm" variant="destructive" className="gap-1.5" onClick={() => { setSelectedDeposit(deposit); setReviewAction("reject"); }}>
                <XCircle className="size-3.5" /> Reject
              </Button>
            </div>
          )}
          {deposit.status !== "pending" && deposit.processedAt && (
            <p className="mt-2 text-xs text-muted-foreground">Processed: {deposit.processedAt}</p>
          )}
        </div>
      </div>
    </Card>
  );

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-success to-primary p-5 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Banknote className="size-6" />
              </div>
              <div>
                <h2 className="font-semibold">Deposit Management</h2>
                <p className="text-sm opacity-90">Review and approve agent deposits</p>
              </div>
            </div>
            <Button onClick={handleExport} variant="outline" size="sm" className="gap-2 border-white/30 bg-white/10 text-white hover:bg-white/20">
              <Download className="size-4" /> Export
            </Button>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm">
            <div className="text-center">
              <p className="text-lg font-semibold">{pending.length}</p>
              <p className="text-xs opacity-80">Pending</p>
            </div>
            <div className="text-center border-x border-white/20">
              <p className="text-lg font-semibold">{fmt(totalPending)}</p>
              <p className="text-xs opacity-80">Pending Volume</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold">{fmt(totalVolume)}</p>
              <p className="text-xs opacity-80">Total Volume</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={Clock} label="Pending Deposits" value={pending.length.toString()} trend={{ value: fmt(totalPending), positive: true }} iconColor="text-warning" iconBgColor="bg-warning/10" />
        <StatCard icon={CheckCircle} label="Approved Total" value={fmt(totalApproved)} trend={{ value: `${approved.length} deposits`, positive: true }} iconColor="text-success" iconBgColor="bg-success/10" />
        <StatCard icon={TrendingUp} label="All Time Volume" value={fmt(totalVolume)} iconColor="text-primary" iconBgColor="bg-primary/10" />
      </div>

      {/* Search & Filter */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by agent or transaction ref..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
        </div>
        <Select value={methodFilter} onValueChange={setMethodFilter}>
          <SelectTrigger className="w-36">
            <Filter className="mr-2 size-4" /><SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Methods</SelectItem>
            <SelectItem value="bKash">bKash</SelectItem>
            <SelectItem value="Nagad">Nagad</SelectItem>
            <SelectItem value="Bank Transfer">Bank</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Bulk actions */}
      {selected.length > 0 && (
        <Card className="p-3 border-primary/30 bg-primary/5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium">{selected.length} deposit(s) selected</p>
            <div className="flex gap-2">
              <Button size="sm" className="gap-1.5 bg-success hover:bg-success/90" onClick={() => setBulkAction("approve")}>
                <CheckCircle className="size-3.5" /> Approve All
              </Button>
              <Button size="sm" variant="destructive" className="gap-1.5" onClick={() => setBulkAction("reject")}>
                <XCircle className="size-3.5" /> Reject All
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
            </div>
          </div>
        </Card>
      )}

      {/* Tabs */}
      <Tabs defaultValue="pending">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="pending">Pending ({pending.length})</TabsTrigger>
          <TabsTrigger value="approved">Approved ({approved.length})</TabsTrigger>
          <TabsTrigger value="rejected">Rejected ({rejected.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {pending.length === 0 ? (
            <Card className="p-10 text-center">
              <CheckCircle className="mx-auto size-12 text-success" />
              <p className="mt-4 font-medium text-success">All clear!</p>
              <p className="mt-1 text-sm text-muted-foreground">No pending deposits to review</p>
            </Card>
          ) : (
            pending.map((d) => <DepositCard key={d.id} deposit={d} showCheckbox />)
          )}
        </TabsContent>

        <TabsContent value="approved" className="mt-4 space-y-3">
          {approved.map((d) => <DepositCard key={d.id} deposit={d} />)}
        </TabsContent>

        <TabsContent value="rejected" className="mt-4 space-y-3">
          {rejected.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No rejected deposits</p>
          ) : (
            rejected.map((d) => <DepositCard key={d.id} deposit={d} />)
          )}
        </TabsContent>
      </Tabs>

      {/* View Proof Dialog */}
      <Dialog open={selectedDeposit !== null && reviewAction === null} onOpenChange={() => setSelectedDeposit(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Deposit Proof</DialogTitle>
            <DialogDescription>Verify payment details before approving</DialogDescription>
          </DialogHeader>
          {selectedDeposit && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Agent</p>
                  <p className="font-medium">{selectedDeposit.agentName}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Amount</p>
                  <p className="font-semibold text-success">{fmt(selectedDeposit.amountUSD)}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Method</p>
                  <p className="font-medium flex items-center gap-2">{methodIcon(selectedDeposit.method)}{selectedDeposit.method}</p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Reference</p>
                  <p className="font-mono text-sm">{selectedDeposit.transactionRef}</p>
                </div>
              </div>
              <div>
                <Label>Payment Screenshot</Label>
                <img src={selectedDeposit.proof} alt="Payment proof" className="mt-2 w-full rounded-lg border" />
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSelectedDeposit(null)}>Close</Button>
            <Button variant="destructive" className="gap-2" onClick={() => setReviewAction("reject")}><XCircle className="size-4" />Reject</Button>
            <Button className="gap-2 bg-success hover:bg-success/90" onClick={() => setReviewAction("approve")}><CheckCircle className="size-4" />Approve</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Review Action Dialog */}
      <Dialog open={reviewAction !== null} onOpenChange={() => { setReviewAction(null); setAdminNote(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{reviewAction === "approve" ? "✅ Approve Deposit" : "❌ Reject Deposit"}</DialogTitle>
            <DialogDescription>
              {reviewAction === "approve"
                ? `Approve $${selectedDeposit?.amountUSD.toFixed(2)} from ${selectedDeposit?.agentName}? Funds will be credited to their wallet.`
                : "Provide a rejection reason. The agent will be notified via notification."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {reviewAction === "approve" ? (
              <div className="rounded-xl border border-success/30 bg-success/5 p-4 space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted-foreground">Agent</span><span className="font-medium">{selectedDeposit?.agentName}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Amount</span><span className="font-semibold text-success">{fmt(selectedDeposit?.amountUSD ?? 0)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Method</span><span>{selectedDeposit?.method}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Ref</span><span className="font-mono text-xs">{selectedDeposit?.transactionRef}</span></div>
              </div>
            ) : (
              <div>
                <Label htmlFor="admin-note">Rejection Reason <span className="text-destructive">*</span></Label>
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
            <div>
              <Label htmlFor="admin-note-optional">Admin Note {reviewAction === "approve" && "(Optional)"}</Label>
              {reviewAction === "approve" && (
                <Textarea
                  id="admin-note-optional"
                  placeholder="Internal note (optional)..."
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  className="mt-2"
                  rows={2}
                />
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setReviewAction(null); setAdminNote(""); }}>Cancel</Button>
            <Button
              variant={reviewAction === "approve" ? "default" : "destructive"}
              className={reviewAction === "approve" ? "bg-success hover:bg-success/90" : ""}
              onClick={handleReview}
            >
              Confirm {reviewAction === "approve" ? "Approval" : "Rejection"}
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
    </div>
  );
}
