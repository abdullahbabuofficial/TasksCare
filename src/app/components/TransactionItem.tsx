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
}: TransactionItemProps) {
  const config = transactionConfig[type];
  const Icon = config.icon;
  const isPositive = type === "earning" || type === "commission" || type === "deposit" || type === "refund";

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-lg border bg-card p-3 transition-colors",
        onClick && "cursor-pointer hover:bg-accent/5"
      )}
      onClick={onClick}
    >
      <div className={cn("rounded-lg p-2", config.colorClass)}>
        <Icon className="size-4" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="font-medium text-sm">{config.label}</p>
          <StatusBadge status={status} />
        </div>
        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{description}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{date}</p>
      </div>
      <div className="text-right">
        <p className={cn("font-semibold", isPositive ? "text-success" : "text-foreground")}>
          {isPositive ? "+" : "-"}
          {formatCurrency(amount, currency)}
        </p>
      </div>
    </div>
  );
});
