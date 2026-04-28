import { ArrowUpRight, ArrowDownRight, Lock, Wallet as WalletIcon } from "lucide-react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Currency, formatCurrency } from "./CurrencyToggle";

interface WalletCardProps {
  totalBalance: number;
  availableBalance: number;
  pendingBalance?: number;
  lockedBalance?: number;
  currency: Currency;
  showActions?: boolean;
  onDeposit?: () => void;
  onWithdraw?: () => void;
  variant?: "default" | "compact";
}

export function WalletCard({
  totalBalance,
  availableBalance,
  pendingBalance = 0,
  lockedBalance = 0,
  currency,
  showActions = true,
  onDeposit,
  onWithdraw,
  variant = "default",
}: WalletCardProps) {
  if (variant === "compact") {
    return (
      <Card className="bg-gradient-to-br from-primary to-primary-dark p-4 text-primary-foreground">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs opacity-90">Total Balance</p>
            <p className="mt-1 text-2xl font-semibold tracking-tight">
              {formatCurrency(totalBalance, currency)}
            </p>
          </div>
          <WalletIcon className="size-8 opacity-80" />
        </div>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden rounded-2xl border-border/60 shadow-md ring-1 ring-black/5 dark:ring-white/10">
      <div className="relative bg-gradient-to-br from-primary via-primary to-primary-dark p-6 pb-5 text-primary-foreground sm:p-7">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(255,255,255,0.22),transparent)]" />
        <div className="relative flex flex-col items-center text-center sm:flex-row sm:items-start sm:justify-between sm:text-left">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] opacity-90">Wallet</p>
            <p className="mt-1 text-xs opacity-85">Total balance</p>
            <p className="mt-2 text-3xl font-bold tabular-nums tracking-tight sm:text-4xl">
              {formatCurrency(totalBalance, currency)}
            </p>
          </div>
          <div className="mt-4 flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 sm:mt-0">
            <WalletIcon className="size-7 opacity-95" />
          </div>
        </div>

        {/* ✅ FIX #34: Dynamic grid cols based on how many balances are shown */}
        <div
          className={`relative mt-6 grid gap-4 rounded-xl bg-black/10 p-4 text-left backdrop-blur-md dark:bg-black/20 ${(pendingBalance > 0 || lockedBalance > 0) ? "grid-cols-3" : "grid-cols-2"
            }`}
        >
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Available</p>
            <p className="mt-1 truncate text-base font-semibold tabular-nums">
              {formatCurrency(availableBalance, currency)}
            </p>
          </div>
          {pendingBalance > 0 && (
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Pending</p>
              <p className="mt-1 truncate text-base font-semibold tabular-nums">
                {formatCurrency(pendingBalance, currency)}
              </p>
            </div>
          )}
          {lockedBalance > 0 && (
            <div className="flex min-w-0 items-start gap-2">
              <Lock className="mt-1 size-3.5 shrink-0 opacity-80" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Locked</p>
                <p className="mt-1 truncate text-base font-semibold tabular-nums">
                  {formatCurrency(lockedBalance, currency)}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {showActions && (
        <div className="flex gap-3 border-t border-border/40 bg-muted/20 p-4 sm:p-5">
          {onDeposit && (
            <Button onClick={onDeposit} className="flex-1 gap-2 rounded-xl font-semibold shadow-sm">
              <ArrowDownRight className="size-4" />
              Deposit
            </Button>
          )}
          {onWithdraw && (
            <Button onClick={onWithdraw} variant="outline" className="flex-1 gap-2 rounded-xl border-border/80 font-semibold shadow-sm">
              <ArrowUpRight className="size-4" />
              Withdraw
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}