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
      <div className="relative bg-gradient-to-br from-primary via-primary to-primary-dark p-4 pb-4 text-primary-foreground sm:p-6 sm:pb-5">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(255,255,255,0.22),transparent)]" />
        <div className="relative flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest opacity-90">Wallet</p>
            <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight sm:text-4xl">
              {formatCurrency(totalBalance, currency)}
            </p>
          </div>
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 sm:size-12">
            <WalletIcon className="size-5 opacity-95 sm:size-7" />
          </div>
        </div>

        <div
          className={`relative mt-4 grid gap-3 rounded-xl bg-black/10 p-3 text-left backdrop-blur-md dark:bg-black/20 sm:gap-4 sm:p-4 ${(pendingBalance > 0 || lockedBalance > 0) ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2"
            }`}
        >
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Available</p>
            <p className="mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base">
              {formatCurrency(availableBalance, currency)}
            </p>
          </div>
          {pendingBalance > 0 && (
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Pending</p>
              <p className="mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base">
                {formatCurrency(pendingBalance, currency)}
              </p>
            </div>
          )}
          {lockedBalance > 0 && (
            <div className="flex min-w-0 items-start gap-1.5">
              <Lock className="mt-1 size-3 shrink-0 opacity-80" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider opacity-80">Locked</p>
                <p className="mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base">
                  {formatCurrency(lockedBalance, currency)}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {showActions && (
        <div className="flex gap-2.5 border-t border-border/40 bg-muted/20 p-3 sm:gap-3 sm:p-4">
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