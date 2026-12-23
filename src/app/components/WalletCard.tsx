import { ArrowUpRight, ArrowDownRight, Lock, Wallet as WalletIcon } from "lucide-react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Icon3D } from "./ui/icon-3d";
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
      <Card className="gap-0 bg-gradient-to-br from-primary to-primary-dark p-4 text-primary-foreground dark:from-[#1d4ed8] dark:via-[#1e40af] dark:to-[#1e3a8a] dark:text-white">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs opacity-90">Total Balance</p>
            <p className="mt-1 truncate text-2xl font-semibold tabular-nums tracking-tight">
              {formatCurrency(totalBalance, currency)}
            </p>
          </div>
          <WalletIcon className="size-8 shrink-0 opacity-80" aria-hidden="true" />
        </div>
      </Card>
    );
  }

  const metricCount =
    1 + (pendingBalance > 0 ? 1 : 0) + (lockedBalance > 0 ? 1 : 0);
  const gridColsClass =
    metricCount === 1
      ? "grid-cols-1"
      : metricCount === 2
        ? "grid-cols-2"
        : "grid-cols-2 sm:grid-cols-3";

  return (
    <Card className="gap-0 overflow-hidden rounded-2xl border-border/60 shadow-md ring-1 ring-black/5 dark:ring-white/10">
      <div className="relative bg-gradient-to-br from-primary via-primary to-primary-dark p-4 pb-4 text-primary-foreground dark:from-[#1d4ed8] dark:via-[#1e40af] dark:to-[#1e3a8a] dark:text-white sm:p-6 sm:pb-5">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(255,255,255,0.22),transparent)]" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest opacity-90">Wallet</p>
            <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight sm:text-4xl">
              {formatCurrency(totalBalance, currency)}
            </p>
          </div>
          <Icon3D
            icon={WalletIcon}
            variant="hero"
            size="lg"
            className="size-10 rounded-[12px] sm:size-12 sm:rounded-[14px]"
            iconClassName="size-5 sm:size-6"
          />
        </div>

        <div
          className={`relative mt-4 grid gap-3 rounded-xl bg-black/10 p-3 text-left backdrop-blur-md dark:bg-white/[0.08] dark:ring-1 dark:ring-white/10 sm:gap-4 sm:p-4 ${gridColsClass}`}
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider opacity-90">Available</p>
            <p className="mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base">
              {formatCurrency(availableBalance, currency)}
            </p>
          </div>
          {pendingBalance > 0 && (
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider opacity-90">Pending</p>
              <p className="mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base">
                {formatCurrency(pendingBalance, currency)}
              </p>
            </div>
          )}
          {lockedBalance > 0 && (
            <div className="flex min-w-0 items-start gap-1.5">
              <Lock className="mt-1 size-3 shrink-0 opacity-90" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider opacity-90">Locked</p>
                <p className="mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base">
                  {formatCurrency(lockedBalance, currency)}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {showActions && (onDeposit || onWithdraw) && (
        <div className="flex flex-wrap items-center gap-2.5 border-t border-border/40 bg-muted/20 p-3 sm:flex-nowrap sm:gap-3 sm:p-4">
          {onDeposit && onWithdraw ? (
            <>
              <Button onClick={onDeposit} className="h-10 min-w-0 flex-1 gap-2 rounded-lg font-semibold shadow-sm">
                <ArrowDownRight className="size-4" aria-hidden="true" />
                Deposit
              </Button>
              <Button onClick={onWithdraw} variant="outline" className="h-10 min-w-0 flex-1 gap-2 rounded-lg border-border/80 font-semibold shadow-sm">
                <ArrowUpRight className="size-4" aria-hidden="true" />
                Withdraw
              </Button>
            </>
          ) : onWithdraw ? (
            <>
              <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                Cleared &amp; ready
              </span>
              <Button
                onClick={onWithdraw}
                className="h-10 w-full gap-2 rounded-lg font-semibold shadow-sm sm:ml-auto sm:w-auto sm:min-w-44"
              >
                <ArrowUpRight className="size-4" aria-hidden="true" />
                Withdraw
              </Button>
            </>
          ) : onDeposit ? (
            <Button
              onClick={onDeposit}
              className="h-10 w-full gap-2 rounded-lg font-semibold shadow-sm sm:ml-auto sm:w-auto sm:min-w-44"
            >
              <ArrowDownRight className="size-4" aria-hidden="true" />
              Deposit
            </Button>
          ) : null}
        </div>
      )}
    </Card>
  );
}