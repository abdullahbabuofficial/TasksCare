import { DollarSign } from "lucide-react";
import { Button } from "./ui/button";

export type Currency = "USD" | "BDT";

interface CurrencyToggleProps {
  currency: Currency;
  onToggle: () => void;
}

export function CurrencyToggle({ currency, onToggle }: CurrencyToggleProps) {
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onToggle}
      className="gap-1.5 rounded-full px-3"
    >
      <DollarSign className="size-3.5" />
      <span>{currency}</span>
    </Button>
  );
}

export function formatCurrency(amount: number, currency: Currency): string {
  if (currency === "USD") {
    return `$${amount.toFixed(2)}`;
  }
  return `৳${amount.toFixed(0)}`;
}

export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency
): number {
  const USD_TO_BDT = 120;
  if (from === to) return amount;
  if (from === "USD") return amount * USD_TO_BDT;
  return amount / USD_TO_BDT;
}
