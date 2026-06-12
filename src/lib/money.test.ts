import { afterEach, describe, expect, it } from "vitest";
import {
  convertCurrency,
  DEFAULT_USD_TO_BDT,
  formatMoney,
  getUsdToBdtRate,
  setUsdToBdtRate,
  sumUsd,
} from "./money";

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

  it("rounds fractional BDT->USD to 2 decimals", () => {
    // 1 / 120 = 0.008333... -> 0.01
    expect(convertCurrency(1, "BDT", "USD", DEFAULT_USD_TO_BDT)).toBe(0.01);
    // 100 / 120 = 0.8333... -> 0.83
    expect(convertCurrency(100, "BDT", "USD", DEFAULT_USD_TO_BDT)).toBe(0.83);
    // 250 / 120 = 2.08333... -> 2.08
    expect(convertCurrency(250, "BDT", "USD", DEFAULT_USD_TO_BDT)).toBe(2.08);
  });

  it("rounds fractional USD->BDT to 2 decimals", () => {
    // 0.005 * 120 = 0.6
    expect(convertCurrency(0.005, "USD", "BDT", DEFAULT_USD_TO_BDT)).toBe(0.6);
    // 1.234 * 120 = 148.08
    expect(convertCurrency(1.234, "USD", "BDT", DEFAULT_USD_TO_BDT)).toBe(148.08);
  });

  it("keeps identity conversions exact (no rounding)", () => {
    expect(convertCurrency(0.008333333, "USD", "USD")).toBe(0.008333333);
    expect(convertCurrency(123.456789, "BDT", "BDT")).toBe(123.456789);
  });

  it("never returns more than 2 decimal places for cross-currency conversion", () => {
    const decimals = (n: number) => {
      const s = String(n);
      const i = s.indexOf(".");
      return i === -1 ? 0 : s.length - i - 1;
    };
    for (const amount of [1, 7, 13, 100, 250, 999, 0.5]) {
      expect(decimals(convertCurrency(amount, "BDT", "USD", DEFAULT_USD_TO_BDT))).toBeLessThanOrEqual(2);
      expect(decimals(convertCurrency(amount, "USD", "BDT", DEFAULT_USD_TO_BDT))).toBeLessThanOrEqual(2);
    }
  });
});

describe("sumUsd", () => {
  it("sums", () => {
    expect(sumUsd([1, 2, 3])).toBe(6);
  });
});

describe("formatMoney", () => {
  it("formats USD with two decimals", () => {
    expect(formatMoney(5, "USD")).toBe("$5.00");
    expect(formatMoney(1.239, "USD")).toBe("$1.24");
  });

  it("formats BDT as rounded whole amount", () => {
    expect(formatMoney(5, "BDT")).toBe("৳600");
    expect(formatMoney(1.234, "BDT")).toBe("৳148");
  });
});

describe("live USD→BDT rate", () => {
  afterEach(() => {
    // Restore the default so other suites/files see a clean rate.
    setUsdToBdtRate(DEFAULT_USD_TO_BDT);
  });

  it("defaults to DEFAULT_USD_TO_BDT", () => {
    expect(getUsdToBdtRate()).toBe(DEFAULT_USD_TO_BDT);
  });

  it("convertCurrency and formatMoney use the live rate when no rate is passed", () => {
    setUsdToBdtRate(110);
    expect(getUsdToBdtRate()).toBe(110);
    expect(convertCurrency(1, "USD", "BDT")).toBe(110);
    expect(formatMoney(1, "BDT")).toBe("৳110");
  });

  it("an explicit rate argument still overrides the live rate", () => {
    setUsdToBdtRate(110);
    expect(convertCurrency(1, "USD", "BDT", 130)).toBe(130);
  });

  it("ignores non-positive or non-finite rates", () => {
    setUsdToBdtRate(125);
    setUsdToBdtRate(0);
    setUsdToBdtRate(-5);
    setUsdToBdtRate(Number.NaN);
    expect(getUsdToBdtRate()).toBe(125);
  });
});
