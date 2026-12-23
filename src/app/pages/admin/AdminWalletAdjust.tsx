import { useState, useEffect } from "react";
import {
  Wallet, Plus, Minus, Search, History, AlertTriangle, DollarSign,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { StatCard } from "../../components/StatCard";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { EmptyState } from "../../components/EmptyState";
import { PageContainer } from "../../components/ui/page-container";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Separator } from "../../components/ui/separator";
import { convertCurrency } from "@/lib/money";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import {
  adjustWalletRemote,
  fetchWalletAdjustmentsRemote,
  type AdjustmentHistoryRow,
} from "@/lib/api/mutationApi";

const EMPTY_ADJUSTMENTS: AdjustmentHistoryRow[] = [];

const reasons = [
  { value: "bonus", label: "Performance Bonus" },
  { value: "compensation", label: "Compensation" },
  { value: "correction", label: "Balance Correction" },
  { value: "fraud_penalty", label: "Fraud Penalty" },
  { value: "referral_bonus", label: "Referral Bonus" },
  { value: "promotion", label: "Promotional Credit" },
  { value: "other", label: "Other" },
];

export function AdminWalletAdjust() {
  const { currency, profiles, refreshData } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<(typeof profiles)[number] | null>(null);
  const [adjustType, setAdjustType] = useState<"credit" | "debit">("credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [amountError, setAmountError] = useState("");
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [adjustments, setAdjustments] = useState<AdjustmentHistoryRow[]>(EMPTY_ADJUSTMENTS);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(false);

  useEffect(() => {
    setHistoryLoading(true);
    setHistoryError(false);
    fetchWalletAdjustmentsRemote()
      .then(setAdjustments)
      .catch(() => setHistoryError(true))
      .finally(() => setHistoryLoading(false));
  }, []);

  const allUsers = profiles.filter((profile) => profile.role !== "admin");
  const filteredUsers = allUsers.filter(
    (u) =>
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalCredited = adjustments
    .filter((a) => a.type === "credit")
    .reduce((s, a) => s + a.amountUsd, 0);
  const totalDebited = adjustments
    .filter((a) => a.type === "debit")
    .reduce((s, a) => s + a.amountUsd, 0);

  const fmt = (usd: number) =>
    currency === "USD"
      ? `$${usd.toFixed(2)}`
      : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  const validateAmount = () => {
    if (!amount) { setAmountError("Amount is required"); return false; }
    const num = parseFloat(amount);
    if (isNaN(num) || num <= 0) { setAmountError("Enter a valid positive amount"); return false; }
    if (num > 10000) { setAmountError("Maximum adjustment is $10,000"); return false; }
    if (adjustType === "debit" && selectedUser && num > selectedUser.walletUSD) {
      setAmountError("Debit exceeds user balance"); return false;
    }
    setAmountError("");
    return true;
  };

  const handleProceed = () => {
    if (!selectedUser) { toast.error("Please select a user first"); return; }
    if (!validateAmount()) return;
    if (!reason) { toast.error("Please select a reason"); return; }
    setShowConfirm(true);
  };

  const handleConfirm = async () => {
    if (!selectedUser || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const amountUsd = parseFloat(amount);
      await adjustWalletRemote(selectedUser.id, adjustType, amountUsd, reason, note);
      toast.success(
        `${adjustType === "credit" ? "Credited" : "Debited"} $${amountUsd.toFixed(2)} ${adjustType === "credit" ? "to" : "from"} ${selectedUser.name}`
      );
      // Refresh history
      const updated = await fetchWalletAdjustmentsRemote();
      setAdjustments(updated);
      refreshData();
      // Reset form
      setAmount("");
      setReason("");
      setNote("");
      setSelectedUser(null);
      setSearchQuery("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Adjustment failed");
    } finally {
      setIsSubmitting(false);
      setShowConfirm(false);
    }
  };

  return (
    <PageContainer variant="dashboard">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary via-primary to-primary-dark p-5 text-primary-foreground dark:from-[#1d4ed8] dark:via-[#1e40af] dark:to-[#172554] dark:text-white">
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              <Wallet className="size-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold">Wallet Adjustment</h1>
              <p className="text-sm opacity-90">Manually credit or debit user balances</p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-white/15 p-3 text-sm">
            <AlertTriangle className="size-4 shrink-0" />
            <span className="opacity-90">
              All adjustments are logged and auditable. Use responsibly.
            </span>
          </div>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          icon={Plus}
          label="Total Credited"
          value={fmt(totalCredited)}
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
        <StatCard
          icon={Minus}
          label="Total Debited"
          value={fmt(totalDebited)}
          iconColor="text-destructive-text"
          iconBgColor="bg-destructive/10"
        />
        <div className="col-span-2 sm:col-span-1">
          <StatCard
            icon={History}
            label="Adjustments Made"
            value={adjustments.length.toString()}
            iconColor="text-primary"
            iconBgColor="bg-primary/10"
          />
        </div>
      </div>

      <Tabs defaultValue="adjust">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="adjust">Make Adjustment</TabsTrigger>
          <TabsTrigger value="history">History ({adjustments.length})</TabsTrigger>
        </TabsList>

        {/* Adjust Form */}
        <TabsContent value="adjust" className="mt-4 space-y-5">
          {/* Step 1: Select User */}
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">1</div>
              <h3 className="font-medium">Select User / Agent</h3>
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>

            {selectedUser ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar className="size-10 shrink-0">
                    <AvatarFallback className="bg-primary text-primary-foreground">
                      {selectedUser.name.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{selectedUser.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{selectedUser.email}</p>
                    <p className="text-xs font-medium tabular-nums text-success-text">
                      Balance: {fmt(selectedUser.walletUSD)}
                    </p>
                  </div>
                </div>
                <Button variant="ghost" size="sm" className="shrink-0" onClick={() => { setSelectedUser(null); setSearchQuery(""); }}>
                  Change
                </Button>
              </div>
            ) : searchQuery.length > 0 ? (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border">
                {filteredUsers.length === 0 ? (
                  <p className="p-4 text-center text-sm text-muted-foreground">No users found</p>
                ) : (
                  filteredUsers.slice(0, 8).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => { setSelectedUser(u); setSearchQuery(u.name); }}
                      className="flex w-full items-center gap-3 border-b p-3 text-left outline-none last:border-b-0 hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring transition-colors"
                    >
                      <Avatar className="size-9 shrink-0">
                        <AvatarFallback>{u.name.charAt(0)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{u.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums">{fmt(u.walletUSD)}</p>
                        <Badge variant="outline" className="mt-0.5 py-0 text-xs capitalize">{u.role}</Badge>
                      </div>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </Card>

          {/* Step 2: Adjustment Details */}
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">2</div>
              <h3 className="font-medium">Adjustment Details</h3>
            </div>

            <div className="space-y-5">
              {/* Credit / Debit Toggle */}
              <div>
                <Label>Adjustment Type</Label>
                <RadioGroup
                  value={adjustType}
                  onValueChange={(v) => setAdjustType(v as "credit" | "debit")}
                  className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2"
                >
                  <Label
                    htmlFor="credit"
                    className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border p-3.5 sm:p-4 transition-colors ${adjustType === "credit" ? "border-success/50 bg-success/5" : "hover:bg-muted/40"}`}
                  >
                    <RadioGroupItem value="credit" id="credit" />
                    <Plus className="size-5 shrink-0 text-success-text" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="font-medium text-success-text">Credit</p>
                      <p className="text-xs font-normal text-muted-foreground">Add funds to balance</p>
                    </div>
                  </Label>
                  <Label
                    htmlFor="debit"
                    className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border p-3.5 sm:p-4 transition-colors ${adjustType === "debit" ? "border-destructive/50 bg-destructive/5" : "hover:bg-muted/40"}`}
                  >
                    <RadioGroupItem value="debit" id="debit" />
                    <Minus className="size-5 shrink-0 text-destructive-text" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="font-medium text-destructive-text">Debit</p>
                      <p className="text-xs font-normal text-muted-foreground">Remove funds from balance</p>
                    </div>
                  </Label>
                </RadioGroup>
              </div>

              {/* Amount */}
              <div>
                <Label htmlFor="adj-amount">
                  Amount (USD) <span className="text-destructive-text">*</span>
                </Label>
                <div className="relative mt-2">
                  <DollarSign className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="adj-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => { setAmount(e.target.value); if (amountError) setAmountError(""); }}
                    onBlur={validateAmount}
                    className={`pl-9 text-base lg:text-sm ${amountError ? "border-destructive" : ""}`}
                  />
                </div>
                {amountError && <p className="mt-1 text-xs text-destructive-text">{amountError}</p>}
                {amount && !amountError && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    ≈ ৳{convertCurrency(parseFloat(amount) || 0, "USD", "BDT").toFixed(0)} BDT
                  </p>
                )}
              </div>

              {/* Reason */}
              <div>
                <Label htmlFor="adj-reason">
                  Reason <span className="text-destructive-text">*</span>
                </Label>
                <Select value={reason} onValueChange={setReason}>
                  <SelectTrigger id="adj-reason" aria-label="Adjustment reason" className="mt-2">
                    <SelectValue placeholder="Select reason..." />
                  </SelectTrigger>
                  <SelectContent>
                    {reasons.map((r) => (
                      <SelectItem key={r.value} value={r.value}>
                        {r.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Note */}
              <div>
                <Label htmlFor="adj-note">Admin Note (Optional)</Label>
                <Textarea
                  id="adj-note"
                  placeholder="Describe the reason for this adjustment..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-2"
                  rows={3}
                />
              </div>
            </div>
          </Card>

          {/* Preview & Submit */}
          {selectedUser && amount && !amountError && reason && (
            <Card className={`border-2 p-4 ${adjustType === "credit" ? "border-success/30 bg-success/5" : "border-destructive/30 bg-destructive/5"}`}>
              <h3 className="mb-3 font-medium">Adjustment Preview</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">User</span>
                  <span className="font-medium">{selectedUser.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Current Balance</span>
                  <span className="tabular-nums">{fmt(selectedUser.walletUSD)}</span>
                </div>
                <Separator />
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Adjustment</span>
                  <span className={`font-semibold tabular-nums ${adjustType === "credit" ? "text-success-text" : "text-destructive-text"}`}>
                    {adjustType === "credit" ? "+" : "-"}{fmt(parseFloat(amount))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">New Balance</span>
                  <span className="font-semibold tabular-nums">
                    {fmt(Math.max(0, selectedUser.walletUSD + (adjustType === "credit" ? 1 : -1) * parseFloat(amount)))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Reason</span>
                  <span className="capitalize">{reasons.find((r) => r.value === reason)?.label}</span>
                </div>
              </div>
            </Card>
          )}

          <Button
            variant={adjustType === "debit" ? "destructive" : "default"}
            className="w-full gap-2"
            onClick={handleProceed}
            disabled={!selectedUser || !amount || !reason}
          >
            {adjustType === "credit" ? <Plus className="size-4" /> : <Minus className="size-4" />}
            {adjustType === "credit" ? "Credit" : "Debit"} Wallet
          </Button>
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="mt-4 space-y-3">
          {historyLoading && (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading history…</p>
          )}
          {!historyLoading && historyError && (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <p className="text-sm text-destructive-text">Failed to load adjustment history.</p>
              <Button size="sm" variant="outline" onClick={() => {
                setHistoryLoading(true);
                setHistoryError(false);
                fetchWalletAdjustmentsRemote().then(setAdjustments).catch(() => setHistoryError(true)).finally(() => setHistoryLoading(false));
              }}>Retry</Button>
            </div>
          )}
          {!historyLoading && !historyError && adjustments.length === 0 && (
            <Card className="px-4">
              <EmptyState
                icon={History}
                title="No adjustments yet"
                description="Manual wallet credits and debits will appear here once recorded."
              />
            </Card>
          )}
          {!historyLoading && !historyError && adjustments.map((adj) => (
            <Card key={adj.id} className={`border-l-4 p-4 ${adj.type === "credit" ? "border-l-success" : "border-l-destructive"}`}>
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${adj.type === "credit" ? "bg-success/10" : "bg-destructive/10"}`}>
                    {adj.type === "credit" ? (
                      <Plus className="size-5 text-success-text" />
                    ) : (
                      <Minus className="size-5 text-destructive-text" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{profiles.find((p) => p.id === adj.userId)?.name ?? adj.userId}</p>
                    <p className="text-xs text-muted-foreground">
                      {reasons.find((r) => r.value === adj.reason)?.label ?? adj.reason}
                    </p>
                    {adj.note && <p className="mt-1 text-xs italic text-muted-foreground">"{adj.note}"</p>}
                    <p className="mt-1 text-xs text-muted-foreground">{new Date(adj.createdAt).toLocaleString()}</p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className={`text-lg font-semibold tabular-nums ${adj.type === "credit" ? "text-success-text" : "text-destructive-text"}`}>
                    {adj.type === "credit" ? "+" : "-"}{fmt(adj.amountUsd)}
                  </p>
                  <Badge variant="outline" className={`mt-1 ${adj.type === "credit" ? "text-success-text" : "text-destructive-text"}`}>
                    {adj.type}
                  </Badge>
                </div>
              </div>
            </Card>
          ))}
        </TabsContent>
      </Tabs>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={showConfirm}
        onOpenChange={setShowConfirm}
        title={`Confirm ${adjustType === "credit" ? "Credit" : "Debit"}`}
        description={`You are about to ${adjustType} $${parseFloat(amount || "0").toFixed(2)} ${adjustType === "credit" ? "to" : "from"} ${selectedUser?.name}'s wallet. Reason: ${reasons.find((r) => r.value === reason)?.label}. This action is logged and cannot be undone.`}
        confirmLabel={`Confirm ${adjustType === "credit" ? "Credit" : "Debit"}`}
        variant={adjustType === "debit" ? "destructive" : "default"}
        onConfirm={handleConfirm}
      />
    </PageContainer>
  );
}
