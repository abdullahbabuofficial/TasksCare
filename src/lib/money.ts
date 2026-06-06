/** USD ⟷ BDT conversion (default rate; admin can change in product). */
export const DEFAULT_USD_TO_BDT = 120;

/**
 * Round a monetary value to 2 decimal places (cents).
 * Adds Number.EPSILON before rounding to avoid float artifacts
 * (e.g. 1.005 rounding down) that cause precision drift in audit amounts.
 */
function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function convertCurrency(
  amount: number,
  from: "USD" | "BDT",
  to: "USD" | "BDT",
  rate: number = DEFAULT_USD_TO_BDT,
): number {
  if (from === to) {
    // Identity conversion must be exact; no rounding.
    return amount;
  }
  if (from === "USD" && to === "BDT") {
    return roundMoney(amount * rate);
  }
  if (from === "BDT" && to === "USD") {
    return roundMoney(amount / rate);
  }
  return amount;
}

export function sumUsd(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

export function formatMoney(usd: number, currency: "USD" | "BDT"): string {
  if (currency === "USD") {
    return `$${usd.toFixed(2)}`;
  }
  return `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;
}
