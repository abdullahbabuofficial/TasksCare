import React from "react";
import { ArrowUpRight, ArrowDownRight, Plus, Gift, RefreshCw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { StatusBadge, TransactionStatus } from "./StatusBadge";
import { Currency, formatCurrency } from "./CurrencyToggle";
import { cn } from "@/lib/utils";
import { Icon3D, type Icon3DVariant } from "./ui/icon-3d";

export type TransactionType =
  | "earning"
  | "commission"
  | "deposit"
  | "withdrawal"
  | "adjustment"
  | "refund";

interface TransactionItemProps {
  id: string;
  type: TransactionType;
  amount: number;
  currency: Currency;
  status: TransactionStatus;
  description: string;
  date: string;
  onClick?: () => void;
  /**
   * When true, render without the surrounding bordered card surface so the row
   * can sit inside a parent ListSurface / divide-y container without double
   * containment.
   */
  flat?: boolean;
}

const transactionConfig: Record<
  TransactionType,
  { icon: LucideIcon; label: string; variant: Icon3DVariant }
> = {
  earning: {
    icon: Plus,
    label: "Earning",
    variant: "success",
  },
  commission: {
    icon: Gift,
    label: "Commission",
    variant: "accent",
  },
  deposit: {
    icon: ArrowDownRight,
    label: "Deposit",
    variant: "primary",
  },
  withdrawal: {
    icon: ArrowUpRight,
    label: "Withdrawal",
    variant: "info",
  },
  adjustment: {
    icon: RefreshCw,
    label: "Adjustment",
    variant: "muted",
  },
  refund: {
    icon: RefreshCw,
    label: "Refund",
    variant: "warning",
  },
};

export const TransactionItem = React.memo(function TransactionItem({
  type,
  amount,
  currency,
  status,
  description,
  date,
  onClick,
  flat,
}: TransactionItemProps) {
  const config = transactionConfig[type];
  const Icon = config.icon;
  const isPositive = type === "earning" || type === "commission" || type === "deposit";

  return (
    <div
      className={cn(
        "group flex items-center gap-3 transition-colors",
        flat
          ? "px-3.5 py-3 sm:px-4"
          : "rounded-xl border border-border/70 bg-card p-3 dark:border-white/[0.09]",
        onClick &&
          (flat
            ? "min-h-11 cursor-pointer touch-manipulation hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50"
            : "min-h-11 cursor-pointer touch-manipulation hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"),
      )}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <Icon3D
        icon={Icon}
        variant={config.variant}
        size="md"
        interactive={Boolean(onClick)}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{config.label}</p>
          <span className="hidden shrink-0 sm:inline-flex">
            <StatusBadge status={status} />
          </span>
        </div>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{description}</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{date}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
        <p className={cn("text-sm font-semibold tabular-nums", isPositive ? "text-success-text" : "text-foreground")}>
          {isPositive ? "+" : "-"}
          {formatCurrency(amount, currency)}
        </p>
        <span className="inline-flex sm:hidden">
          <StatusBadge status={status} />
        </span>
      </div>
    </div>
  );
});
