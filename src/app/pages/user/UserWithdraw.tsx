import { useState } from "react";
import { DollarSign, Smartphone, Building, Wallet, Info, Clock, ShieldCheck, CheckCircle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { PageContainer } from "../../components/ui/page-container";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { submitWithdrawalRemote } from "@/lib/api/safeFinancialApi";
import { cn } from "@/lib/utils";

const PHONE_REGEX = /^(\+?880|0)?1[3-9]\d{8}$/;
const BANK_ACCOUNT_REGEX = /^\d{10,20}$/;

const METHODS = [
  {
    id: "bkash",
    label: "bKash",
    desc: "Mobile wallet",
    icon: Smartphone,
    iconClass: "bg-primary/10 text-primary",
  },
  {
    id: "nagad",
    label: "Nagad",
    desc: "Mobile wallet",
    icon: Smartphone,
    iconClass: "bg-warning/10 text-warning",
  },
  {
    id: "bank",
    label: "Bank Transfer",
    desc: "Direct to bank account",
    icon: Building,
    iconClass: "bg-info/10 text-info",
  },
] as const;

export function UserWithdraw() {
  const { user, currency } = useApp();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<(typeof METHODS)[number]["id"]>("bkash");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState(user.name ?? "");
  const [note, setNote] = useState("");
  const [amountError, setAmountError] = useState("");
  const [accountError, setAccountError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const minWithdraw = 5;
  const availableBalance = user.walletUSD;
  const withdrawalsBlocked = Boolean(user.withdrawalsDisabled);

  const validateAmount = (value: string) => {
    if (!value) {
      setAmountError("Amount is required");
      return false;
    }
    const numValue = parseFloat(value);
    if (isNaN(numValue) || numValue <= 0) {
      setAmountError("Invalid amount");
      return false;
    }
    const usdAmount = currency === "USD" ? numValue : convertCurrency(numValue, "BDT", "USD");
    if (usdAmount < minWithdraw) {
      setAmountError(`Minimum withdrawal is $${minWithdraw}`);
      return false;
    }
    if (usdAmount > availableBalance) {
      setAmountError("Insufficient balance");
      return false;
    }
    setAmountError("");
    return true;
  };

  const validateAccountNumber = (value: string, paymentMethod: string) => {
    if (!value) {
      setAccountError("Account number is required");
      return false;
    }
    if (paymentMethod === "bkash" || paymentMethod === "nagad") {
      if (!PHONE_REGEX.test(value.replace(/\s/g, ""))) {
        setAccountError("Invalid phone number format (e.g., 01XXXXXXXXX)");
        return false;
      }
    } else if (paymentMethod === "bank") {
      if (!BANK_ACCOUNT_REGEX.test(value)) {
        setAccountError("Invalid bank account number (10-20 digits)");
        return false;
      }
    }
    setAccountError("");
    return true;
  };

  const handleSubmit = async () => {
    if (withdrawalsBlocked) {
      toast.error("Withdrawals are disabled for this account.");
      return;
    }
    const isAmountValid = validateAmount(amount);
    const isAccountValid = validateAccountNumber(accountNumber, method);

    if (!isAmountValid || !isAccountValid) {
      toast.error("Please fix the errors before submitting");
      return;
    }

    setIsLoading(true);
    try {
      const amountUsd =
        currency === "USD"
          ? parseFloat(amount)
          : convertCurrency(parseFloat(amount), "BDT", "USD");
      await submitWithdrawalRemote({
        amount_usd: amountUsd,
        method,
        account_number: accountNumber,
        account_name: accountName,
        note: note || undefined,
      });
      toast.success("Withdrawal request submitted for admin approval");
      setAmount("");
      setAccountNumber("");
      setAccountName(user.name ?? "");
      setNote("");
      setAmountError("");
      setAccountError("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setIsLoading(false);
    }
  };

  const convertedAmount =
    currency === "USD" && amount
      ? convertCurrency(parseFloat(amount), "USD", "BDT")
      : currency === "BDT" && amount
        ? convertCurrency(parseFloat(amount), "BDT", "USD")
        : 0;

  const balanceFmt =
    currency === "USD"
      ? `$${availableBalance.toFixed(2)}`
      : `৳${convertCurrency(availableBalance, "USD", "BDT").toFixed(0)}`;

  return (
    <PageContainer variant="form">
      {/* Balance hero is the visual top */}
      <Card className="overflow-hidden rounded-2xl border-border/60 p-0">
        <div className="flex items-center justify-between gap-4 bg-gradient-to-br from-success/15 via-card to-primary/[0.08] p-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Available
            </p>
            <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-success">
              {balanceFmt}
            </p>
          </div>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-success/20 text-success">
            <Wallet className="size-6" strokeWidth={2.25} />
          </span>
        </div>
      </Card>

      {withdrawalsBlocked && (
        <Alert>
          <AlertDescription>
            Withdrawals disabled.
            {user.accessRestrictionNote ? ` ${user.accessRestrictionNote}` : ""}
          </AlertDescription>
        </Alert>
      )}

      <Card className="rounded-2xl border-border/60 p-5 sm:p-6">
        <div className="space-y-5">
          {/* Amount */}
          <div>
            <Label htmlFor="amount" className="text-xs font-medium text-muted-foreground">
              Amount ({currency})
            </Label>
            <Input
              id="amount"
              type="number"
              inputMode="decimal"
              placeholder={currency === "USD" ? `Min $${minWithdraw}` : `Min ৳${convertCurrency(minWithdraw, "USD", "BDT")}`}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (amountError) validateAmount(e.target.value);
              }}
              onBlur={() => validateAmount(amount)}
              className={cn("mt-2 h-11 text-lg font-semibold tabular-nums", amountError && "border-destructive")}
              disabled={withdrawalsBlocked}
            />
            {amountError && <p className="mt-1 text-xs text-destructive">{amountError}</p>}
            {amount && !amountError && (
              <p className="mt-2 text-xs text-muted-foreground">
                ≈ {currency === "USD" ? `৳${convertedAmount.toFixed(0)}` : `$${convertedAmount.toFixed(2)}`}
              </p>
            )}
          </div>

          {/* Method — visual cards */}
          <RadioGroup
            value={method}
            onValueChange={(v) => setMethod(v as typeof method)}
            className="grid grid-cols-3 gap-2"
            disabled={withdrawalsBlocked}
          >
            {METHODS.map((m) => {
              const Icon = m.icon;
              const isActive = method === m.id;
              return (
                <Label
                  key={m.id}
                  htmlFor={m.id}
                  className={cn(
                    "relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border p-3 transition-colors",
                    isActive
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border/60 hover:bg-muted/40",
                  )}
                >
                  <RadioGroupItem value={m.id} id={m.id} className="sr-only" />
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-lg",
                      m.iconClass,
                    )}
                  >
                    <Icon className="size-5" strokeWidth={2.25} />
                  </span>
                  <p className="text-xs font-medium">{m.label}</p>
                  {isActive && (
                    <CheckCircle className="absolute right-1.5 top-1.5 size-3.5 text-primary" />
                  )}
                </Label>
              );
            })}
          </RadioGroup>

          {/* Account number */}
          <div>
            <Label htmlFor="account" className="text-xs font-medium text-muted-foreground">
              {method === "bank" ? "Account number" : "Mobile number"}
            </Label>
            <Input
              id="account"
              type={method === "bank" ? "text" : "tel"}
              inputMode={method === "bank" ? "numeric" : "tel"}
              placeholder={method === "bank" ? "10–20 digits" : "01XXXXXXXXX"}
              value={accountNumber}
              onChange={(e) => {
                setAccountNumber(e.target.value);
                if (accountError) validateAccountNumber(e.target.value, method);
              }}
              onBlur={() => validateAccountNumber(accountNumber, method)}
              className={cn("mt-2 h-11", accountError && "border-destructive")}
              disabled={withdrawalsBlocked}
            />
            {accountError && <p className="mt-1 text-xs text-destructive">{accountError}</p>}
          </div>

          {/* Account name */}
          <div>
            <Label htmlFor="accountName" className="text-xs font-medium text-muted-foreground">
              Account name
            </Label>
            <Input
              id="accountName"
              type="text"
              placeholder="Full name"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              className="mt-2 h-11"
              disabled={withdrawalsBlocked}
            />
          </div>

          {/* Note */}
          <div>
            <Label htmlFor="note" className="text-xs font-medium text-muted-foreground">
              Note (optional)
            </Label>
            <Input
              id="note"
              type="text"
              placeholder="Optional"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-2 h-11"
              disabled={withdrawalsBlocked}
            />
          </div>

          <Button
            className="h-11 w-full gap-2 shadow-sm"
            onClick={handleSubmit}
            disabled={isLoading || withdrawalsBlocked}
          >
            <DollarSign className="size-4" />
            {isLoading ? "Processing…" : "Request"}
          </Button>
        </div>
      </Card>

      {/* Compact info chips */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          {
            icon: DollarSign,
            text: currency === "USD"
              ? `Min $${minWithdraw}`
              : `Min ৳${convertCurrency(minWithdraw, "USD", "BDT").toFixed(0)}`,
          },
          { icon: Clock, text: "24–48h" },
          { icon: ShieldCheck, text: "Admin approval" },
          { icon: Info, text: "Approved only" },
        ].map((item, i) => {
          const Icon = item.icon;
          return (
            <div
              key={i}
              className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
            >
              <Icon className="size-3.5 shrink-0" />
              <span className="truncate">{item.text}</span>
            </div>
          );
        })}
      </div>
    </PageContainer>
  );
}
