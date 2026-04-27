import { describe, expect, it } from "vitest";
import { convertCurrency, DEFAULT_USD_TO_BDT, sumUsd } from "./money";

describe("convertCurrency", () => {
  it("leaves same currency unchanged", () => {
    expect(convertCurrency(10, "USD", "USD")).toBe(10);
  });

  it("converts USD to BDT at default rate", () => {
    expect(convertCurrency(1, "USD", "BDT", DEFAULT_USD_TO_BDT)).toBe(120);
  });

  it("converts BDT to USD at default rate", () => {
    expect(convertCurrency(120, "BDT", "USD", DEFAULT_USD_TO_BDT)).toBe(1);
  });
});

describe("sumUsd", () => {
  it("sums", () => {
    expect(sumUsd([1, 2, 3])).toBe(6);
  });
});
