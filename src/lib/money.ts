/** USD ⟷ BDT conversion (fallback rate; admin can override in product). */
export const DEFAULT_USD_TO_BDT = 120;

/**
 * Live USD→BDT rate. Defaults to {@link DEFAULT_USD_TO_BDT} and is overridden at
 * runtime from the admin-configured `exchangeRate` platform setting (see
 * `setUsdToBdtRate`, called once on app load). `convertCurrency`/`formatMoney`
 * read this so every BDT figure reflects the rate the admin actually set.
 */
let activeUsdToBdt = DEFAULT_USD_TO_BDT;

/** Set the live USD→BDT rate. Ignores non-positive/invalid values. */
export function setUsdToBdtRate(rate: number): void {
  if (Number.isFinite(rate) && rate > 0) activeUsdToBdt = rate;
}

/** Current live USD→BDT rate. */
export function getUsdToBdtRate(): number {
  return activeUsdToBdt;
}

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
  rate: number = activeUsdToBdt,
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
