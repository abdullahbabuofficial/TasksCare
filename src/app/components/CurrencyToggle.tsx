import { Button } from "./ui/button";

export type Currency = "USD" | "BDT";

interface CurrencyToggleProps {
  currency: Currency;
  onToggle: () => void;
}

export function CurrencyToggle({ currency, onToggle }: CurrencyToggleProps) {
  const nextCurrency: Currency = currency === "USD" ? "BDT" : "USD";
  const symbol = currency === "USD" ? "$" : "৳";

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={onToggle}
      aria-label={`Switch currency to ${nextCurrency} (currently ${currency})`}
      aria-pressed={currency === "BDT"}
      className="min-h-10 gap-1.5 rounded-full px-2.5 sm:px-3 tabular-nums md:min-h-8 [@media(pointer:coarse)]:min-h-11"
    >
      <span className="text-sm font-semibold leading-none" aria-hidden="true">
        {symbol}
      </span>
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
