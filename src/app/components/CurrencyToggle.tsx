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

// Currency conversion lives in `@/lib/money` (`convertCurrency`), which rounds to
// cents. A duplicate, un-rounded copy used to live here but was dead code — every
// caller imports from `@/lib/money`. Removed to keep a single source of truth.
