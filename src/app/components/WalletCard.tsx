import { Wallet, ArrowUpRight, ArrowDownRight, Lock } from "lucide-react";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Currency, formatCurrency } from "./CurrencyToggle";
import { cn } from "@/lib/utils";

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
          <Wallet className="size-8 opacity-80" />
        </div>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="bg-gradient-to-br from-primary to-primary-dark p-5 text-primary-foreground">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs opacity-90">Total Balance</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight">
              {formatCurrency(totalBalance, currency)}
            </p>
          </div>
          <Wallet className="size-8 opacity-80" />
        </div>

        {/* ✅ FIX #34: Dynamic grid cols based on how many balances are shown */}
        <div className={`mt-4 grid gap-3 rounded-lg bg-white/10 p-3 backdrop-blur-sm ${
          (pendingBalance > 0 || lockedBalance > 0) ? "grid-cols-3" : "grid-cols-2"
        }`}>
          <div>
            <p className="text-xs opacity-80">Available</p>
            <p className="mt-0.5 font-medium">{formatCurrency(availableBalance, currency)}</p>
          </div>
          {pendingBalance > 0 && (
            <div>
              <p className="text-xs opacity-80">Pending</p>
              <p className="mt-0.5 font-medium">{formatCurrency(pendingBalance, currency)}</p>
            </div>
          )}
          {lockedBalance > 0 && (
            <div className="flex items-center gap-1">
              <Lock className="size-3 opacity-80" />
              <div>
                <p className="text-xs opacity-80">Locked</p>
                <p className="mt-0.5 font-medium">{formatCurrency(lockedBalance, currency)}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {showActions && (
        <div className="flex gap-2 p-4">
          {onDeposit && (
            <Button onClick={onDeposit} className="flex-1 gap-2">
              <ArrowDownRight className="size-4" />
              Deposit
            </Button>
          )}
          {onWithdraw && (
            <Button onClick={onWithdraw} variant="outline" className="flex-1 gap-2">
              <ArrowUpRight className="size-4" />
              Withdraw
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}