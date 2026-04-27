import { useState } from "react";
import { Upload, DollarSign, Smartphone, Building } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { Badge } from "../../components/ui/badge";
import { UploadProof } from "../../components/UploadProof";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { formatCurrency } from "../../components/CurrencyToggle";
import { toast } from "sonner";
import { submitDepositRemote } from "@/lib/api/mutationApi";

const MIN_DEPOSIT_USD = 10;

export function AgentDeposit() {
  const { currency, user, transactions } = useApp();
  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState("");
  const [method, setMethod] = useState("bkash");
  const [proof, setProof] = useState<string | undefined>();
  const [transactionId, setTransactionId] = useState("");

  // ✅ FIX #40: Minimum deposit validation
  const validateAmount = (val: string) => {
    if (!val) { setAmountError("Amount is required"); return false; }
    const num = parseFloat(val);
    if (isNaN(num) || num <= 0) { setAmountError("Please enter a valid amount"); return false; }
    const usd = currency === "BDT" ? convertCurrency(num, "BDT", "USD") : num;
    if (usd < MIN_DEPOSIT_USD) {
      setAmountError(`Minimum deposit is ${formatCurrency(MIN_DEPOSIT_USD, "USD")} (≈ ৳${convertCurrency(MIN_DEPOSIT_USD, "USD", "BDT").toFixed(0)})`);
      return false;
    }
    setAmountError("");
    return true;
  };

  const handleSubmit = async () => {
    if (!validateAmount(amount)) return;
    if (!transactionId.trim()) { toast.error("Please enter the transaction/reference ID"); return; }
    if (!proof) { toast.error("Please upload payment proof"); return; }
    const amountUSD = currency === "BDT"
      ? convertCurrency(parseFloat(amount), "BDT", "USD")
      : parseFloat(amount);
    try {
      await submitDepositRemote({
        amount_usd: amountUSD,
        method,
        transaction_id: transactionId.trim(),
        proof_url: proof,
      });
      toast.success("Deposit request submitted for admin approval");
      setAmount(""); setAmountError(""); setProof(undefined); setTransactionId("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit deposit");
    }
  };

  const convertedAmount = amount
    ? currency === "USD" ? convertCurrency(parseFloat(amount), "USD", "BDT")
      : convertCurrency(parseFloat(amount), "BDT", "USD")
    : 0;

  // ✅ FIX #22: Recent deposits from context transactions
  const recentDeposits = transactions
    .filter(t => t.userId === user.id && t.type === "deposit")
    .slice(0, 5)
    .map(t => ({ amountUSD: t.amountUSD, status: t.status, date: t.date }));

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-20 md:pb-6">
      <Card className="p-6">
        <div className="mb-6">
          <h2 className="font-semibold">Deposit Funds</h2>
          <p className="mt-1 text-sm text-muted-foreground">Add funds to your agent wallet to create tasks</p>
        </div>

        <div className="space-y-6">
          <div>
            <Label>Amount ({currency}) <span className="text-xs text-muted-foreground ml-1">Min: {currency === "USD" ? `$${MIN_DEPOSIT_USD}` : `৳${convertCurrency(MIN_DEPOSIT_USD, "USD", "BDT").toFixed(0)}`}</span></Label>
            <Input
              type="number"
              placeholder={currency === "USD" ? "Enter amount in USD" : "Enter amount in BDT"}
              value={amount}
              onChange={(e) => { setAmount(e.target.value); if (amountError) validateAmount(e.target.value); }}
              onBlur={() => validateAmount(amount)}
              className={`mt-2 ${amountError ? "border-destructive" : ""}`}
            />
            {amountError && <p className="mt-1 text-xs text-destructive">{amountError}</p>}
            {amount && !amountError && (
              <p className="mt-2 text-sm text-muted-foreground">
                ≈ {currency === "USD" ? `৳${convertedAmount.toFixed(0)}` : `$${convertedAmount.toFixed(2)}`}
              </p>
            )}
          </div>

          <div>
            <Label>Payment Method</Label>
            <RadioGroup value={method} onValueChange={setMethod} className="mt-2 space-y-3">
              <div className="flex items-center space-x-3 rounded-lg border p-3">
                <RadioGroupItem value="bkash" id="bkash" />
                <Label htmlFor="bkash" className="flex flex-1 cursor-pointer items-center gap-2">
                  <Smartphone className="size-5 text-pink-500" /><span>bKash</span>
                </Label>
              </div>
              <div className="flex items-center space-x-3 rounded-lg border p-3">
                <RadioGroupItem value="nagad" id="nagad" />
                <Label htmlFor="nagad" className="flex flex-1 cursor-pointer items-center gap-2">
                  <Smartphone className="size-5 text-orange-500" /><span>Nagad</span>
                </Label>
              </div>
              <div className="flex items-center space-x-3 rounded-lg border p-3">
                <RadioGroupItem value="bank" id="bank" />
                <Label htmlFor="bank" className="flex flex-1 cursor-pointer items-center gap-2">
                  <Building className="size-5 text-blue-500" /><span>Bank Transfer</span>
                </Label>
              </div>
            </RadioGroup>
          </div>

          <div>
            <Label>Transaction / Reference ID <span className="text-destructive">*</span></Label>
            <Input
              type="text"
              placeholder="e.g. 8N7A2XB3K1"
              value={transactionId}
              onChange={(e) => setTransactionId(e.target.value)}
              className="mt-2"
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

          <Button className="w-full gap-2" onClick={handleSubmit} disabled={!amount || !transactionId || !proof}>
            <DollarSign className="size-4" />Submit Deposit Request
          </Button>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 font-medium">Deposit Instructions</h3>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>1. Make payment to the provided agent account</p>
          <p>2. Upload screenshot/proof of payment</p>
          <p>3. Admin will review and approve within 24 hours</p>
          <p>4. Funds will be added to your wallet after approval</p>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 font-medium">Recent Deposits</h3>
        <div className="space-y-3">
          {/* ✅ FIX #22: Currency-aware display */}
          {recentDeposits.map((deposit, idx) => (
            <div key={`deposit-${idx}-${deposit.date}`} className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="font-medium">
                  {currency === "USD"
                    ? `$${deposit.amountUSD.toFixed(2)}`
                    : `৳${convertCurrency(deposit.amountUSD, "USD", "BDT").toFixed(0)}`}
                </p>
                <p className="text-xs text-muted-foreground">{deposit.date}</p>
              </div>
              <Badge variant="outline" className={deposit.status === "approved" ? "bg-success/10 text-success" : "bg-warning/10 text-warning"}>
                {deposit.status}
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
