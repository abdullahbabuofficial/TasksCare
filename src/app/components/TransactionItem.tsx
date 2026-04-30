import React from "react";
import { ArrowUpRight, ArrowDownRight, Plus, Gift, RefreshCw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { StatusBadge, TransactionStatus } from "./StatusBadge";
import { Currency, formatCurrency } from "./CurrencyToggle";
import { cn } from "@/lib/utils";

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
  { icon: LucideIcon; label: string; colorClass: string }
> = {
  earning: {
    icon: Plus,
    label: "Earning",
    colorClass: "bg-success/10 text-success",
  },
  commission: {
    icon: Gift,
    label: "Commission",
    colorClass: "bg-accent/10 text-accent-foreground",
  },
  deposit: {
    icon: ArrowDownRight,
    label: "Deposit",
    colorClass: "bg-primary/10 text-primary",
  },
  withdrawal: {
    icon: ArrowUpRight,
    label: "Withdrawal",
    colorClass: "bg-info/10 text-info",
  },
  adjustment: {
    icon: RefreshCw,
    label: "Adjustment",
    colorClass: "bg-muted text-muted-foreground",
  },
  refund: {
    icon: RefreshCw,
    label: "Refund",
    colorClass: "bg-warning/10 text-warning",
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
  const isPositive = type === "earning" || type === "commission" || type === "deposit" || type === "refund";

  return (
    <div
      className={cn(
        "flex items-center gap-3 transition-colors",
        flat
          ? "px-4 py-3"
          : "rounded-lg border bg-card p-3",
        onClick && (flat ? "cursor-pointer hover:bg-muted/40" : "cursor-pointer hover:bg-accent/5"),
      )}
      onClick={onClick}
    >
      <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", config.colorClass)}>
        <Icon className="size-4" strokeWidth={2.25} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{config.label}</p>
          <StatusBadge status={status} />
        </div>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{description}</p>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{date}</p>
      </div>
      <div className="text-right">
        <p className={cn("text-sm font-semibold tabular-nums", isPositive ? "text-success" : "text-foreground")}>
          {isPositive ? "+" : "-"}
          {formatCurrency(amount, currency)}
        </p>
      </div>
    </div>
  );
});
