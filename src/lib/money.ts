/** USD ⟷ BDT conversion (default rate; admin can change in product). */
export const DEFAULT_USD_TO_BDT = 120;

export function convertCurrency(
  amount: number,
  from: "USD" | "BDT",
  to: "USD" | "BDT",
  rate: number = DEFAULT_USD_TO_BDT,
): number {
  if (from === to) {
    return amount;
  }
  if (from === "USD" && to === "BDT") {
    return amount * rate;
  }
  if (from === "BDT" && to === "USD") {
    return amount / rate;
  }
  return amount;
}

export function sumUsd(values: number[]): number {
  return values.reduce((a, b) => a + b, 0);
}
