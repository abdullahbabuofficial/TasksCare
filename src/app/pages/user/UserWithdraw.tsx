import { useCallback, useEffect, useState } from "react";
import { DollarSign, Wallet, Info, Clock, ShieldCheck, CheckCircle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { PageContainer } from "../../components/ui/page-container";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency, formatMoney } from "@/lib/money";
import { toast } from "sonner";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { submitWithdrawalRemote } from "@/lib/api/safeFinancialApi";
import { cn } from "@/lib/utils";
import {
  PAYMENT_METHODS,
  validateAccountForMethod,
  resolvePaymentMethod,
  type PaymentMethodId,
} from "@/lib/paymentMethods";
import { PaymentMethodIcon } from "../../components/PaymentMethodIcon";
import { fetchWalletFromProfile } from "@/lib/api/remoteData";
import { loadPlatformSettingsMap } from "@/lib/api/mutationApi";

export function UserWithdraw() {
  const { user, currency, refreshProfile, refreshData } = useApp();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethodId>("bkash");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState(user.name ?? "");
  const [note, setNote] = useState("");
  const [amountError, setAmountError] = useState("");
  const [accountError, setAccountError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [availableBalance, setAvailableBalance] = useState(user.walletUSD);
  // Real limits from platform_settings (the same keys the server trigger
  // enforces), not a hardcoded value. Defaults match the server fallbacks.
  const [minWithdraw, setMinWithdraw] = useState(5);
  const [maxWithdraw, setMaxWithdraw] = useState<number | null>(null);

  const withdrawalsBlocked = Boolean(user.withdrawalsDisabled);
  const activeMeta = resolvePaymentMethod(method)!;
  const isCrypto = activeMeta.kind === "crypto";

  const refreshWallet = useCallback(async () => {
    const wallet = await fetchWalletFromProfile();
    if (!wallet) {
      throw new Error("Could not refresh wallet balance. Please retry.");
    }
    setAvailableBalance(wallet.usd);
    return wallet.usd;
  }, []);

  useEffect(() => {
    void refreshWallet().catch((err) => {
      toast.error(err instanceof Error ? err.message : "Could not refresh wallet balance. Please retry.");
    });
  }, [refreshWallet]);

  useEffect(() => {
    loadPlatformSettingsMap(["min_withdrawal_usd", "max_withdrawal_usd"])
      .then((map) => {
        const min = parseFloat(map.min_withdrawal_usd ?? "");
        if (Number.isFinite(min) && min > 0) setMinWithdraw(min);
        const max = parseFloat(map.max_withdrawal_usd ?? "");
        if (Number.isFinite(max) && max > 0) setMaxWithdraw(max);
      })
      .catch(() => {/* keep defaults */});
  }, []);

  const validateAmount = (value: string, balanceUsd = availableBalance) => {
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
    if (maxWithdraw != null && usdAmount > maxWithdraw) {
      setAmountError(`Maximum withdrawal is $${maxWithdraw}`);
      return false;
    }
    if (usdAmount > balanceUsd) {
      setAmountError("Insufficient balance");
      return false;
    }
    setAmountError("");
    return true;
  };

  const validateAccount = (value: string, methodId: PaymentMethodId) => {
    const err = validateAccountForMethod(value, methodId);
    setAccountError(err ?? "");
    return err === null;
  };

  const handleSubmit = async () => {
    if (withdrawalsBlocked) {
      toast.error("Withdrawals are disabled for this account.");
      return;
    }
    setIsLoading(true);
    try {
      const latestBalance = await refreshWallet();
      const isAmountValid = validateAmount(amount, latestBalance);
      const isAccountValid = validateAccount(accountNumber, method);
      if (!isAmountValid || !isAccountValid) {
        toast.error("Please fix the errors before submitting");
        return;
      }
      const amountUsd =
        currency === "USD"
          ? parseFloat(amount)
          : convertCurrency(parseFloat(amount), "BDT", "USD");
      await submitWithdrawalRemote({
        amount_usd: amountUsd,
        method,
        account_number: accountNumber.trim(),
        account_name: isCrypto ? (accountName.trim() || "—") : accountName.trim(),
        note: note || undefined,
      });
      toast.success("Withdrawal request submitted for admin approval");
      setAmount("");
      setAccountNumber("");
      setAccountName(user.name ?? "");
      setNote("");
      setAmountError("");
      setAccountError("");
      // Reflect the immediately-reserved balance and the new pending row.
      await refreshWallet().catch(() => {});
      await refreshProfile().catch(() => {});
      refreshData();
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
    formatMoney(availableBalance, currency);

  return (
    <PageContainer variant="form">
      {/* Balance hero */}
      <Card className="overflow-hidden rounded-2xl border-border/60 p-0">
        <div className="flex items-center justify-between gap-4 bg-gradient-to-br from-success/15 via-card to-primary/[0.08] p-5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Available
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-success sm:text-3xl">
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
              placeholder={
                currency === "USD"
                  ? `Min $${minWithdraw}`
                  : `Min ৳${convertCurrency(minWithdraw, "USD", "BDT")}`
              }
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (amountError) validateAmount(e.target.value);
              }}
              onBlur={() => validateAmount(amount)}
              className={cn(
                "mt-2 h-11 text-lg font-semibold tabular-nums",
                amountError && "border-destructive",
              )}
              disabled={withdrawalsBlocked}
            />
            {amountError && <p className="mt-1 text-xs text-destructive">{amountError}</p>}
            {amount && !amountError && (
              <p className="mt-2 text-xs text-muted-foreground">
                ≈ {formatMoney(convertedAmount, currency === "USD" ? "BDT" : "USD")}
              </p>
            )}
          </div>

          {/* Method picker */}
          <div>
            <Label className="text-xs font-medium text-muted-foreground">Payment method</Label>
            <RadioGroup
              value={method}
              onValueChange={(v) => {
                const next = v as PaymentMethodId;
                setMethod(next);
                if (accountNumber) validateAccount(accountNumber, next);
                else setAccountError("");
              }}
              className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"
              disabled={withdrawalsBlocked}
            >
              {PAYMENT_METHODS.map((m) => {
                const isActive = method === m.id;
                return (
                  <Label
                    key={m.id}
                    htmlFor={`wm-${m.id}`}
                    className={cn(
                      "relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border p-3 transition-colors",
                      isActive
                        ? "border-primary bg-primary/5 shadow-sm"
                        : "border-border/60 hover:bg-muted/40",
                    )}
                  >
                    <RadioGroupItem value={m.id} id={`wm-${m.id}`} className="sr-only" />
                    <PaymentMethodIcon method={m} className="size-10" />
                    <p className="text-[11px] font-medium leading-tight text-center">{m.label}</p>
                    {isActive && (
                      <CheckCircle className="absolute right-1.5 top-1.5 size-3.5 text-primary" />
                    )}
                  </Label>
                );
              })}
            </RadioGroup>
          </div>

          {/* Account field — varies by method */}
          <div>
            <Label htmlFor="account" className="text-xs font-medium text-muted-foreground">
              {activeMeta.accountLabel}
            </Label>
            <Input
              id="account"
              type={isCrypto || activeMeta.kind === "bank" ? "text" : "tel"}
              inputMode={isCrypto ? "text" : activeMeta.kind === "bank" ? "numeric" : "tel"}
              placeholder={activeMeta.accountPlaceholder}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              value={accountNumber}
              onChange={(e) => {
                setAccountNumber(e.target.value);
                if (accountError) validateAccount(e.target.value, method);
              }}
              onBlur={() => validateAccount(accountNumber, method)}
              className={cn(
                "mt-2 h-11",
                isCrypto && "font-mono text-xs",
                accountError && "border-destructive",
              )}
              disabled={withdrawalsBlocked}
            />
            {accountError && <p className="mt-1 text-xs text-destructive">{accountError}</p>}
            {isCrypto && !accountError && (
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                Double-check the address and network — funds sent to the wrong network can&apos;t be recovered.
              </p>
            )}
          </div>

          {/* Account name (skipped for crypto) */}
          {!isCrypto && (
            <div>
              <Label htmlFor="accountName" className="text-xs font-medium text-muted-foreground">
                Account name
              </Label>
              <Input
                id="accountName"
                type="text"
                placeholder="Full name on the account"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="mt-2 h-11"
                disabled={withdrawalsBlocked}
              />
            </div>
          )}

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
            text:
              currency === "USD"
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
