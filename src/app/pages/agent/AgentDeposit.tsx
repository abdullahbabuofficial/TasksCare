import { useState } from "react";
import { DollarSign, CheckCircle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { Badge } from "../../components/ui/badge";
import { PageContainer } from "../../components/ui/page-container";
import { UploadProof } from "../../components/UploadProof";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { formatCurrency } from "../../components/CurrencyToggle";
import { toast } from "sonner";
import { submitDepositRemote } from "@/lib/api/mutationApi";
import { cn } from "@/lib/utils";
import {
  PAYMENT_METHODS,
  resolvePaymentMethod,
  paymentMethodLabel,
  type PaymentMethodId,
} from "@/lib/paymentMethods";
import { PaymentMethodIcon } from "../../components/PaymentMethodIcon";

const MIN_DEPOSIT_USD = 10;

export function AgentDeposit() {
  const { currency, user, transactions, refreshData } = useApp();
  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState("");
  const [method, setMethod] = useState<PaymentMethodId>("bkash");
  const [proof, setProof] = useState<string | undefined>();
  const [transactionId, setTransactionId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeMeta = resolvePaymentMethod(method)!;
  const isCrypto = activeMeta.kind === "crypto";

  const validateAmount = (val: string) => {
    if (!val) {
      setAmountError("Amount is required");
      return false;
    }
    const num = parseFloat(val);
    if (isNaN(num) || num <= 0) {
      setAmountError("Please enter a valid amount");
      return false;
    }
    const usd = currency === "BDT" ? convertCurrency(num, "BDT", "USD") : num;
    if (usd < MIN_DEPOSIT_USD) {
      setAmountError(
        `Minimum deposit is ${formatCurrency(MIN_DEPOSIT_USD, "USD")} (≈ ৳${convertCurrency(MIN_DEPOSIT_USD, "USD", "BDT").toFixed(0)})`,
      );
      return false;
    }
    setAmountError("");
    return true;
  };

  const handleSubmit = async () => {
    if (!validateAmount(amount)) return;
    if (!transactionId.trim()) {
      toast.error(isCrypto ? "Please paste the on-chain transaction hash" : "Please enter the transaction/reference ID");
      return;
    }
    if (!proof) {
      toast.error("Please upload payment proof");
      return;
    }
    const amountUSD =
      currency === "BDT" ? convertCurrency(parseFloat(amount), "BDT", "USD") : parseFloat(amount);
    setIsSubmitting(true);
    try {
      await submitDepositRemote({
        amount_usd: amountUSD,
        method,
        transaction_id: transactionId.trim(),
        proof_url: proof,
      });
      toast.success("Deposit request submitted for admin approval");
      setAmount("");
      setAmountError("");
      setProof(undefined);
      setTransactionId("");
      // Surface the new pending deposit in the "Recent Deposits" list right away.
      refreshData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit deposit");
    } finally {
      setIsSubmitting(false);
    }
  };

  const convertedAmount = amount
    ? currency === "USD"
      ? convertCurrency(parseFloat(amount), "USD", "BDT")
      : convertCurrency(parseFloat(amount), "BDT", "USD")
    : 0;

  const recentDeposits = transactions
    .filter((t) => t.userId === user.id && t.type === "deposit")
    .slice(0, 5)
    .map((t) => ({
      amountUSD: t.amountUSD,
      status: t.status,
      date: t.date,
      method: paymentMethodLabel((t.meta as Record<string, string> | undefined)?.method),
    }));

  return (
    <PageContainer variant="form">
      <Card className="p-6">
        <div className="mb-6">
          <h2 className="font-semibold">Deposit Funds</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Add funds to your agent wallet to create tasks
          </p>
        </div>

        <div className="space-y-6">
          <div>
            <Label htmlFor="deposit-amount">
              Amount ({currency}){" "}
              <span className="ml-1 text-xs tabular-nums text-muted-foreground">
                Min:{" "}
                {currency === "USD"
                  ? `$${MIN_DEPOSIT_USD}`
                  : `৳${convertCurrency(MIN_DEPOSIT_USD, "USD", "BDT").toFixed(0)}`}
              </span>
            </Label>
            <Input
              id="deposit-amount"
              type="number"
              placeholder={currency === "USD" ? "Enter amount in USD" : "Enter amount in BDT"}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (amountError) validateAmount(e.target.value);
              }}
              onBlur={() => validateAmount(amount)}
              className={`mt-2 tabular-nums ${amountError ? "border-destructive" : ""}`}
            />
            {amountError && <p className="mt-1 text-xs text-destructive-text">{amountError}</p>}
            {amount && !amountError && (
              <p className="mt-2 text-sm tabular-nums text-muted-foreground">
                ≈{" "}
                {currency === "USD"
                  ? `৳${convertedAmount.toFixed(0)}`
                  : `$${convertedAmount.toFixed(2)}`}
              </p>
            )}
          </div>

          {/* Method picker */}
          <div>
            <Label>Payment Method</Label>
            <RadioGroup
              value={method}
              onValueChange={(v) => setMethod(v as PaymentMethodId)}
              className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"
            >
              {PAYMENT_METHODS.map((m) => {
                const isActive = method === m.id;
                return (
                  <Label
                    key={m.id}
                    htmlFor={`dm-${m.id}`}
                    className={cn(
                      "relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border p-3 transition-colors focus-within:ring-[3px] focus-within:ring-ring/50",
                      isActive
                        ? "border-primary bg-primary/5 shadow-sm"
                        : "border-border/60 hover:bg-muted/40",
                    )}
                  >
                    <RadioGroupItem
                      value={m.id}
                      id={`dm-${m.id}`}
                      aria-label={m.label}
                      className="sr-only"
                    />
                    <PaymentMethodIcon method={m} className="size-10" />
                    <p className="text-[11px] font-medium leading-tight text-center">{m.label}</p>
                    {isActive && (
                      <CheckCircle className="absolute right-1.5 top-1.5 size-3.5 text-primary" aria-hidden="true" />
                    )}
                  </Label>
                );
              })}
            </RadioGroup>
          </div>

          <div>
            <Label htmlFor="deposit-txid">
              {isCrypto ? "On-chain transaction hash (TXID)" : "Transaction / Reference ID"}{" "}
              <span className="text-destructive-text">*</span>
            </Label>
            <Input
              id="deposit-txid"
              type="text"
              placeholder={isCrypto ? "0x… or T…" : "e.g. 8N7A2XB3K1"}
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              className={cn("mt-2", isCrypto && "font-mono text-xs")}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </div>

          <div>
            <Label>Payment Proof</Label>
            <div className="mt-2">
              <UploadProof
                preview={proof}
                onUpload={(file) => {
                  const reader = new FileReader();
                  reader.onloadend = () => setProof(reader.result as string);
                  reader.readAsDataURL(file);
                }}
                onRemove={() => setProof(undefined)}
              />
            </div>
          </div>

          <Button
            className="w-full gap-2"
            onClick={handleSubmit}
            disabled={!amount || !transactionId || !proof || isSubmitting}
          >
            <DollarSign className="size-4" />
            {isSubmitting ? "Submitting…" : "Submit Deposit Request"}
          </Button>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 font-medium">Deposit Instructions — {activeMeta.label}</h3>
        <div className="space-y-2 text-sm text-muted-foreground">
          {activeMeta.kind === "mobile_wallet" && (
            <>
              <p>1. Send the amount to the platform&apos;s {activeMeta.label} merchant number (request via support).</p>
              <p>2. Copy the transaction reference ID from the {activeMeta.label} confirmation SMS.</p>
              <p>3. Upload the screenshot/proof of the payment.</p>
              <p>4. Admin reviews and credits your wallet within 24h.</p>
            </>
          )}
          {activeMeta.kind === "bank" && (
            <>
              <p>1. Wire the funds to the platform bank account (request details via support).</p>
              <p>2. Use the bank reference ID from your slip as the Transaction ID.</p>
              <p>3. Upload the deposit slip / online-banking screenshot.</p>
              <p>4. Admin verifies with the bank and credits your wallet.</p>
            </>
          )}
          {activeMeta.kind === "crypto" && (
            <>
              <p>
                1. Send <strong>USDT</strong> on the <strong>{activeMeta.badge}</strong> network only — funds sent on
                another network are unrecoverable.
              </p>
              <p>2. Paste the on-chain transaction hash (TXID) above so we can verify it.</p>
              <p>3. Upload a screenshot from your wallet/exchange showing the send.</p>
              <p>4. Admin verifies on-chain confirmations and credits your wallet at the spot rate.</p>
            </>
          )}
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 font-medium">Recent Deposits</h3>
        <div className="space-y-3">
          {recentDeposits.length === 0 ? (
            <p className="text-sm text-muted-foreground">No deposits yet.</p>
          ) : (
            recentDeposits.map((deposit, idx) => (
              <div
                key={`deposit-${idx}-${deposit.date}`}
                className="flex items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <PaymentMethodIcon method={deposit.method} className="size-9 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium tabular-nums">
                      {currency === "USD"
                        ? `$${deposit.amountUSD.toFixed(2)}`
                        : `৳${convertCurrency(deposit.amountUSD, "USD", "BDT").toFixed(0)}`}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {deposit.method} · {deposit.date}
                    </p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className={
                    deposit.status === "approved"
                      ? "shrink-0 border-success/20 bg-success/10 capitalize text-success-text"
                      : "shrink-0 border-warning/20 bg-warning/10 capitalize text-warning-text"
                  }
                >
                  {deposit.status}
                </Badge>
              </div>
            ))
          )}
        </div>
      </Card>
    </PageContainer>
  );
}
