import { useCallback, useEffect, useRef, useState } from "react";
import {
  Wallet,
  Info,
  Clock,
  ShieldCheck,
  Check,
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
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { PageContainer } from "../../components/ui/page-container";
import { Icon3D } from "../../components/ui/icon-3d";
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
  type PaymentMethodMeta,
} from "@/lib/paymentMethods";
import { PaymentMethodIcon } from "../../components/PaymentMethodIcon";
import { fetchWalletFromProfile } from "@/lib/api/remoteData";
import { loadPlatformSettingsMap } from "@/lib/api/mutationApi";

const MOBILE_WALLETS = PAYMENT_METHODS.filter((m) => m.kind === "mobile_wallet");
const BANK_AND_CRYPTO = PAYMENT_METHODS.filter((m) => m.kind !== "mobile_wallet");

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
      setAccountNumber("");
      setAccountName(user.name ?? "");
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
  const convertedAmount =
    hasNumericAmount
      ? currency === "USD"
        ? convertCurrency(parsedAmount, "USD", "BDT")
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

  const renderMethodCard = (m: PaymentMethodMeta, extraClass?: string) => {
    const isActive = method === m.id;
    const isUsdt = m.kind === "crypto";
    return (
      <Label
        key={m.id}
        htmlFor={`wm-${m.id}`}
        className={cn(
          "group relative flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border px-3 py-3.5 text-center transition-[transform,border-color,background-color,box-shadow] duration-150 active:scale-[0.98]",
          m.softBgClass,
          isActive
            ? cn(m.selectedClass, "shadow-sm")
            : "hover:-translate-y-px hover:shadow-xs",
          withdrawalsBlocked && "cursor-not-allowed opacity-60",
          extraClass,
        )}
      >
        <RadioGroupItem
          value={m.id}
          id={`wm-${m.id}`}
          aria-label={m.label}
          className="sr-only"
        />
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs"
          >
            <Check className="size-3" strokeWidth={3} />
          </span>
        )}
        <PaymentMethodIcon
          method={m}
          hideBadge
          className="size-12 rounded-[14px]"
        />
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center justify-center gap-1">
            <span className="text-xs font-semibold leading-tight text-foreground">
              {isUsdt ? "USDT" : m.label}
            </span>
            {isUsdt && m.badge && (
              <span
                className={cn(
                  "rounded-full px-1.5 py-px text-[11px] font-semibold leading-tight",
                  m.chipClass ?? "bg-muted text-foreground",
                )}
              >
                {m.badge}
              </span>
            )}
          </div>
          <p className="truncate text-[11px] leading-tight text-muted-foreground">
            {m.description}
          </p>
        </div>
      </Label>
    );
  };

  return (
    <PageContainer variant="form">
      {/* Balance hero */}
      <Card className="overflow-hidden rounded-2xl border-border/70 p-0 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)] dark:border-white/[0.08]">
        <div className="flex items-center justify-between gap-4 bg-gradient-to-br from-success/[0.14] via-card to-primary/[0.08] p-5 sm:p-6 dark:from-success/[0.18] dark:via-card dark:to-primary/[0.12]">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Available balance
            </p>
            <p className="mt-1.5 text-3xl font-bold tabular-nums tracking-tight text-success-text sm:text-4xl">
              {balanceFmt}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <Badge
                variant="outline"
                className="rounded-full border-success/30 bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success-text"
              >
                Min {minDisplay}
              </Badge>
              <Badge
                variant="outline"
                className="rounded-full border-border/70 bg-card/70 px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
              >
                24–48h payout
              </Badge>
            </div>
          </div>
          <Icon3D icon={Wallet} variant="success" size="lg" className="size-13 rounded-2xl" iconClassName="size-6" />
        </div>
      </Card>

      {withdrawalsBlocked && (
        <Alert variant="destructive">
          <Lock className="size-4" aria-hidden="true" />
          <AlertDescription>
            Withdrawals disabled.
            {user.accessRestrictionNote ? ` ${user.accessRestrictionNote}` : ""}
          </AlertDescription>
        </Alert>
      )}

      <Card className="rounded-2xl border-border/70 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 dark:border-white/[0.08]">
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
                  className="cursor-pointer text-xs font-semibold text-primary transition-colors hover:text-primary/80 disabled:pointer-events-none disabled:opacity-50"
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
                inputMode="decimal"
                placeholder={`Min ${minWithdraw}`}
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
                className={cn(
                  "h-12 rounded-xl pr-14 pl-8 text-xl font-bold tabular-nums tracking-tight",
                )}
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
                      "cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-[background-color,border-color,color,transform] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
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
                ≈ {formatMoney(convertedAmount, currency === "USD" ? "BDT" : "USD")} equivalent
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

              <RadioGroup
                value={method}
                onValueChange={(v) => {
                  const next = v as PaymentMethodId;
                  setMethod(next);
                  if (accountNumber) validateAccount(accountNumber, next);
                  else setAccountError("");
                }}
                className="space-y-3"
                disabled={withdrawalsBlocked}
              >
                {/* Row 1 — Mobile wallets (4 balanced columns) */}
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Mobile wallets
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {MOBILE_WALLETS.map((m) => renderMethodCard(m))}
                  </div>
                </div>

                {/* Row 2 — Bank & crypto (3 balanced columns, zero orphan slot) */}
                <div className="space-y-2">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Bank &amp; crypto
                  </p>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {BANK_AND_CRYPTO.map((m, idx) =>
                      renderMethodCard(m, idx === 0 ? "col-span-2 sm:col-span-1" : undefined),
                    )}
                  </div>
                </div>
              </RadioGroup>
            </fieldset>
          </div>

          {/* Payout details */}
          <div className="border-t border-border/60 pt-5">
            <fieldset className="min-w-0 space-y-4">
              <legend className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Payout details
              </legend>

              <div className="space-y-1.5">
                <Label htmlFor="account" className="text-xs font-medium text-foreground/90">
                  {activeMeta.accountLabel} <span className="text-destructive-text" aria-hidden="true">*</span>
                </Label>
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
                      if (accountError) validateAccount(e.target.value, method);
                    }}
                    onBlur={() => {
                      if (accountNumber) validateAccount(accountNumber, method);
                    }}
                    aria-invalid={Boolean(accountError)}
                    aria-describedby={accountError ? "account-error" : isCrypto ? "crypto-hint" : undefined}
                    className={cn(
                      "h-10 rounded-xl pl-9",
                      isCrypto ? "font-mono text-xs" : "tabular-nums",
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
                      onChange={(e) => setAccountName(e.target.value)}
                      className="h-10 rounded-xl pl-9"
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
                    className="h-10 rounded-xl pl-9"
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
            className="h-11 w-full gap-2 rounded-xl text-sm font-semibold"
            disabled={isLoading || withdrawalsBlocked}
          >
            {!isLoading && <ArrowUpRight className="size-4" aria-hidden="true" />}
            {isLoading
              ? "Submitting request…"
              : hasNumericAmount && !amountError
                ? `Request ${formatMoney(currency === "USD" ? parsedAmount : convertCurrency(parsedAmount, "BDT", "USD"), currency)} Withdrawal`
                : "Request Withdrawal"}
          </Button>
        </form>
      </Card>

      {/* Compact info chips */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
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
              className="flex items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-2.5 text-xs font-medium text-muted-foreground shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
            >
              <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-lg", item.tint)}>
                <Icon className="size-3.5" strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="truncate">{item.text}</span>
            </div>
          );
        })}
      </div>
    </PageContainer>
  );
}
