import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Wallet,
  Info,
  Clock,
  ShieldCheck,
  Smartphone,
  Landmark,
  User,
  FileText,
  ArrowUpRight,
  Lock,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Badge } from "../../components/ui/badge";
import { PageContainer } from "../../components/ui/page-container";
import { Icon3D } from "../../components/ui/icon-3d";
import { PaymentMethodGrid } from "../../components/PaymentMethodGrid";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency, formatMoney } from "@/lib/money";
import { toast } from "sonner";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { submitWithdrawalRemote } from "@/lib/api/safeFinancialApi";
import { cn } from "@/lib/utils";
import {
  validateAccountForMethod,
  resolvePaymentMethod,
  type PaymentMethodId,
} from "@/lib/paymentMethods";
import { fetchWalletFromProfile } from "@/lib/api/remoteData";
import { loadPlatformSettingsMap } from "@/lib/api/mutationApi";
import type { User as UserModel } from "@/lib/models";

function getSavedPayoutDetails(
  paymentMethods: UserModel["paymentMethods"],
  methodId: PaymentMethodId,
): { accountNumber: string; accountName?: string } | null {
  if (!paymentMethods) return null;
  if (methodId === "bank") {
    const acct = paymentMethods.bank?.accountNumber?.trim();
    if (!acct) return null;
    return {
      accountNumber: acct,
      accountName: paymentMethods.bank?.accountName?.trim() || undefined,
    };
  }
  const saved = paymentMethods[methodId]?.trim();
  if (!saved) return null;
  return { accountNumber: saved };
}

export function UserWithdraw() {
  const { user, currency, setActiveTab, refreshProfile, refreshData } = useApp();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethodId>("bkash");
  const [accountNumber, setAccountNumber] = useState(() => {
    const saved = getSavedPayoutDetails(user.paymentMethods, "bkash");
    return saved?.accountNumber ?? "";
  });
  const [accountName, setAccountName] = useState(() => {
    const saved = getSavedPayoutDetails(user.paymentMethods, "bkash");
    return saved?.accountName ?? user.name ?? "";
  });
  const [isPrefilled, setIsPrefilled] = useState(() =>
    Boolean(getSavedPayoutDetails(user.paymentMethods, "bkash")),
  );
  const [accountManuallyEdited, setAccountManuallyEdited] = useState(false);
  const [nameManuallyEdited, setNameManuallyEdited] = useState(false);
  const [note, setNote] = useState("");
  const [amountError, setAmountError] = useState("");
  const [accountError, setAccountError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [availableBalance, setAvailableBalance] = useState(user.walletUSD);
  // Real limits from platform_settings (the same keys the server trigger
  // enforces), not a hardcoded value. Defaults match the server fallbacks.
  const [minWithdraw, setMinWithdraw] = useState(5);
  const [maxWithdraw, setMaxWithdraw] = useState<number | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const accountRef = useRef<HTMLInputElement>(null);

  const withdrawalsBlocked = Boolean(user.withdrawalsDisabled);
  const activeMeta = resolvePaymentMethod(method)!;
  const isCrypto = activeMeta.kind === "crypto";
  const isBank = activeMeta.kind === "bank";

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

  useEffect(() => {
    if (accountManuallyEdited) return;
    const saved = getSavedPayoutDetails(user.paymentMethods, method);
    if (saved) {
      setAccountNumber(saved.accountNumber);
      setIsPrefilled(true);
      if (!nameManuallyEdited) {
        setAccountName(saved.accountName ?? user.name ?? "");
      }
    } else {
      setAccountNumber("");
      setIsPrefilled(false);
      if (!nameManuallyEdited) {
        setAccountName(user.name ?? "");
      }
    }
  }, [method, user.paymentMethods, user.name, accountManuallyEdited, nameManuallyEdited]);

  const handleMethodChange = (nextId: string) => {
    const next = nextId as PaymentMethodId;
    setMethod(next);
    setAccountManuallyEdited(false);
    setNameManuallyEdited(false);
    const saved = getSavedPayoutDetails(user.paymentMethods, next);
    if (saved) {
      setAccountNumber(saved.accountNumber);
      setAccountName(saved.accountName ?? user.name ?? "");
      setIsPrefilled(true);
      validateAccount(saved.accountNumber, next);
    } else {
      setAccountNumber("");
      setAccountName(user.name ?? "");
      setIsPrefilled(false);
      setAccountError("");
    }
  };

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
      setAmountError(`Minimum withdrawal is ${minDisplay}`);
      return false;
    }
    if (maxWithdraw != null && usdAmount > maxWithdraw) {
      setAmountError(`Maximum withdrawal is ${formatMoney(maxWithdraw, currency)}`);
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
        if (!isAmountValid) amountRef.current?.focus();
        else accountRef.current?.focus();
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
      setAccountManuallyEdited(false);
      setNameManuallyEdited(false);
      const savedAfter = getSavedPayoutDetails(user.paymentMethods, method);
      setAccountNumber(savedAfter?.accountNumber ?? "");
      setAccountName(savedAfter?.accountName ?? user.name ?? "");
      setIsPrefilled(Boolean(savedAfter));
      setNote("");
      setAmountError("");
      setAccountError("");
      await refreshWallet().catch(() => {});
      await refreshProfile().catch(() => {});
      refreshData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setIsLoading(false);
    }
  };

  const parsedAmount = parseFloat(amount);
  const hasNumericAmount = Boolean(amount) && Number.isFinite(parsedAmount) && parsedAmount > 0;
  const amountUSD = hasNumericAmount
    ? currency === "USD"
      ? parsedAmount
      : convertCurrency(parsedAmount, "BDT", "USD")
    : 0;
  const minDisplay =
    currency === "USD"
      ? `$${minWithdraw}`
      : `৳${convertCurrency(minWithdraw, "USD", "BDT").toFixed(0)}`;
  const balanceFmt = formatMoney(availableBalance, currency);
  const maxInCurrency =
    currency === "USD"
      ? availableBalance
      : convertCurrency(availableBalance, "USD", "BDT");

  const quickUsdPresets = [minWithdraw, 10, 25, 50].filter(
    (v, idx, arr) => v >= minWithdraw && arr.indexOf(v) === idx,
  );

  const AccountFieldIcon = isCrypto ? Wallet : isBank ? Landmark : Smartphone;

  return (
    <PageContainer variant="dashboard">
      <div className="flex items-center gap-2.5">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setActiveTab("wallet")}
          aria-label="Back to wallet"
          className="shrink-0"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Button>
        <h1 className="text-lg font-semibold tracking-tight sm:text-xl">Withdraw Funds</h1>
      </div>

      {withdrawalsBlocked && (
        <Alert variant="destructive">
          <Lock className="size-4" aria-hidden="true" />
          <AlertDescription>
            Withdrawals disabled.
            {user.accessRestrictionNote ? ` ${user.accessRestrictionNote}` : ""}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-6">
        {/* Summary & payout rules — top on mobile/tablet, sticky right column on desktop */}
        <div className="order-1 space-y-4 lg:sticky lg:top-6 lg:order-2 lg:col-span-5">
          <Card className="gap-0 rounded-xl border-border/80 bg-card p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5 dark:border-white/[0.09]">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                  Available balance
                </p>
                <p className="mt-1.5 text-3xl font-bold tabular-nums tracking-tight text-success-text sm:text-4xl">
                  {balanceFmt}
                </p>
              </div>
              <Icon3D icon={Wallet} variant="success" size="lg" />
            </div>
          </Card>

          {/* Payout rules strip */}
          <Card className="gap-3 rounded-xl border-border/80 bg-card p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5 dark:border-white/[0.09]">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Payout rules
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { icon: Wallet, text: `Min ${minDisplay}`, tint: "bg-success/10 text-success-text" },
                { icon: Clock, text: "24–48h payout", tint: "bg-info/10 text-info" },
                { icon: ShieldCheck, text: "Admin approval", tint: "bg-primary/10 text-primary" },
                { icon: Info, text: "Approved only", tint: "bg-warning/10 text-warning-text" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.text}
                    className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2.5 text-xs font-medium text-muted-foreground dark:border-white/[0.08] dark:bg-white/[0.02]"
                  >
                    <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-md", item.tint)}>
                      <Icon className="size-3.5" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span className="truncate">{item.text}</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Withdrawal form */}
        <Card className="order-2 gap-0 rounded-xl border-border/80 p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 lg:order-1 lg:col-span-7 dark:border-white/[0.09]">
          <form
            noValidate
            className="space-y-6"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSubmit();
            }}
          >
            {/* Amount */}
            <fieldset className="min-w-0 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="amount" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Amount ({currency})
                </Label>
                {availableBalance >= minWithdraw && (
                  <button
                    type="button"
                    disabled={withdrawalsBlocked}
                    onClick={() => {
                      const val = maxInCurrency.toFixed(2);
                      setAmount(val);
                      validateAmount(val);
                    }}
                    className="-my-2 -mr-2 inline-flex min-h-11 [@media(pointer:fine)]:min-h-8 cursor-pointer touch-manipulation items-center rounded-md px-2 text-xs font-semibold text-primary transition-colors hover:text-primary/80 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
                  >
                    Use max
                  </button>
                )}
              </div>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-base font-semibold text-muted-foreground"
                >
                  {currency === "USD" ? "$" : "৳"}
                </span>
                <Input
                  ref={amountRef}
                  id="amount"
                  name="amount"
                  type="number"
                  step="any"
                  inputMode="decimal"
                  placeholder={`Min ${minDisplay}`}
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    if (amountError) validateAmount(e.target.value);
                  }}
                  onBlur={() => {
                    if (amount) validateAmount(amount);
                  }}
                  aria-invalid={Boolean(amountError)}
                  aria-describedby={amountError ? "amount-error" : hasNumericAmount ? "amount-fx" : undefined}
                  className="h-12 pr-14 pl-8 text-xl font-bold tabular-nums tracking-tight"
                  disabled={withdrawalsBlocked}
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground"
                >
                  {currency}
                </span>
              </div>

              {/* Quick amount presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {quickUsdPresets.map((usdPreset) => {
                  const presetVal =
                    currency === "USD"
                      ? usdPreset
                      : Math.ceil(convertCurrency(usdPreset, "USD", "BDT"));
                  const isSelected = hasNumericAmount && Math.abs(parsedAmount - presetVal) < 0.01;
                  return (
                    <button
                      key={usdPreset}
                      type="button"
                      disabled={withdrawalsBlocked}
                      onClick={() => {
                        const val = String(presetVal);
                        setAmount(val);
                        validateAmount(val);
                      }}
                      className={cn(
                        "inline-flex min-h-11 [@media(pointer:fine)]:min-h-8 cursor-pointer touch-manipulation items-center rounded-full border px-3.5 py-1.5 [@media(pointer:fine)]:px-3 [@media(pointer:fine)]:py-1 text-xs font-semibold tabular-nums transition-[background-color,border-color,color,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50",
                        isSelected
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border/70 bg-muted/40 text-muted-foreground hover:border-border hover:text-foreground",
                      )}
                    >
                      {currency === "USD" ? `$${presetVal}` : `৳${presetVal}`}
                    </button>
                  );
                })}
              </div>

              {amountError && (
                <p id="amount-error" role="alert" className="text-xs font-medium text-destructive-text">
                  {amountError}
                </p>
              )}
              {hasNumericAmount && !amountError && (
                <p id="amount-fx" className="text-xs text-muted-foreground tabular-nums">
                  ≈ {formatMoney(amountUSD, currency === "USD" ? "BDT" : "USD")} equivalent
                </p>
              )}
            </fieldset>

            {/* Payment method selector */}
            <div className="border-t border-border/60 pt-5">
              <fieldset className="min-w-0 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <legend className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Payment method
                  </legend>
                  <span className="rounded-full bg-muted/70 px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                    {activeMeta.label}
                  </span>
                </div>

                <PaymentMethodGrid
                  value={method}
                  onChange={handleMethodChange}
                  idPrefix="wm"
                  name="paymentMethod"
                  disabled={withdrawalsBlocked}
                />
              </fieldset>
            </div>

            {/* Payout details */}
            <div className="border-t border-border/60 pt-5">
              <fieldset className="min-w-0 space-y-4">
                <legend className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Payout details
                </legend>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="account" className="text-xs font-medium text-foreground/90">
                      {activeMeta.accountLabel} <span className="text-destructive-text" aria-hidden="true">*</span>
                    </Label>
                    {isPrefilled && (
                      <Badge
                        variant="outline"
                        className="rounded-full border-success/30 bg-success/10 px-2 py-0 text-[11px] font-medium text-success-text"
                      >
                        Saved in Settings
                      </Badge>
                    )}
                  </div>
                  <div className="relative">
                    <AccountFieldIcon
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                      aria-hidden="true"
                    />
                    <Input
                      ref={accountRef}
                      id="account"
                      name="accountNumber"
                      type={isCrypto || isBank ? "text" : "tel"}
                      inputMode={isCrypto ? "text" : isBank ? "numeric" : "tel"}
                      placeholder={activeMeta.accountPlaceholder}
                      autoCapitalize="off"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint={isCrypto ? "done" : "next"}
                      value={accountNumber}
                      onChange={(e) => {
                        setAccountNumber(e.target.value);
                        setAccountManuallyEdited(true);
                        setIsPrefilled(false);
                        if (accountError) validateAccount(e.target.value, method);
                      }}
                      onBlur={() => {
                        if (accountNumber) validateAccount(accountNumber, method);
                      }}
                      aria-invalid={Boolean(accountError)}
                      aria-describedby={accountError ? "account-error" : isCrypto ? "crypto-hint" : undefined}
                      className={cn(
                        "h-10 pl-9",
                        isCrypto ? "font-mono text-base sm:text-xs" : "tabular-nums",
                      )}
                      disabled={withdrawalsBlocked}
                    />
                  </div>
                  {accountError && (
                    <p id="account-error" role="alert" className="text-xs font-medium text-destructive-text">
                      {accountError}
                    </p>
                  )}
                  {isCrypto && !accountError && (
                    <p
                      id="crypto-hint"
                      className="flex items-start gap-1.5 rounded-lg border border-warning/25 bg-warning/[0.08] px-3 py-2 text-xs leading-snug text-warning-text"
                    >
                      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Double-check the address and {activeMeta.badge} network — funds sent to the wrong network cannot be recovered.
                      </span>
                    </p>
                  )}
                </div>

                {!isCrypto && (
                  <div className="space-y-1.5">
                    <Label htmlFor="accountName" className="text-xs font-medium text-foreground/90">
                      Account name
                    </Label>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                      <Input
                        id="accountName"
                        name="accountName"
                        type="text"
                        autoComplete="name"
                        placeholder="Full name on the account"
                        value={accountName}
                        onChange={(e) => {
                          setAccountName(e.target.value);
                          setNameManuallyEdited(true);
                        }}
                        className="h-10 pl-9"
                        disabled={withdrawalsBlocked}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="note" className="text-xs font-medium text-foreground/90">
                      Note
                    </Label>
                    <span className="text-[11px] text-muted-foreground">Optional</span>
                  </div>
                  <div className="relative">
                    <FileText
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                      aria-hidden="true"
                    />
                    <Input
                      id="note"
                      name="note"
                      type="text"
                      placeholder="Add a reference or instruction"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="h-10 pl-9"
                      disabled={withdrawalsBlocked}
                    />
                  </div>
                </div>
              </fieldset>
            </div>

            <Button
              type="submit"
              size="lg"
              loading={isLoading}
              className="h-11 w-full gap-2 text-sm font-semibold"
              disabled={isLoading || withdrawalsBlocked}
            >
              {!isLoading && <ArrowUpRight className="size-4" aria-hidden="true" />}
              {isLoading
                ? "Submitting request…"
                : hasNumericAmount && !amountError
                  ? `Request ${formatMoney(amountUSD, currency)} Withdrawal`
                  : "Request Withdrawal"}
            </Button>
          </form>
        </Card>
      </div>
    </PageContainer>
  );
}
