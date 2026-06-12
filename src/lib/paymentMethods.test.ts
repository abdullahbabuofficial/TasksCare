import { describe, expect, it } from "vitest";
import {
  PAYMENT_METHODS,
  paymentMethodLabel,
  resolvePaymentMethod,
  validateAccountForMethod,
} from "./paymentMethods";

describe("resolvePaymentMethod", () => {
  it("resolves a method by its stable id", () => {
    expect(resolvePaymentMethod("bkash")?.id).toBe("bkash");
    expect(resolvePaymentMethod("usdt_trc20")?.id).toBe("usdt_trc20");
  });

  it("resolves legacy display labels case-insensitively", () => {
    expect(resolvePaymentMethod("bKash")?.id).toBe("bkash");
    expect(resolvePaymentMethod("Bank Transfer")?.id).toBe("bank");
    expect(resolvePaymentMethod("  NAGAD ")?.id).toBe("nagad");
  });

  it("falls back to fuzzy substring matching for historical values", () => {
    expect(resolvePaymentMethod("Pay with bKash wallet")?.id).toBe("bkash");
    expect(resolvePaymentMethod("USDT trc address")?.id).toBe("usdt_trc20");
    expect(resolvePaymentMethod("erc20 transfer")?.id).toBe("usdt_erc20");
    expect(resolvePaymentMethod("local bank")?.id).toBe("bank");
  });

  it("returns null for empty or unknown values", () => {
    expect(resolvePaymentMethod(null)).toBeNull();
    expect(resolvePaymentMethod(undefined)).toBeNull();
    expect(resolvePaymentMethod("")).toBeNull();
    expect(resolvePaymentMethod("paypal")).toBeNull();
  });
});

describe("paymentMethodLabel", () => {
  it("returns the friendly label for a known method", () => {
    expect(paymentMethodLabel("bkash")).toBe("bKash");
    expect(paymentMethodLabel("usdt_erc20")).toBe("USDT (ERC20)");
  });

  it("echoes the raw value when unresolved, and an em dash for empty", () => {
    expect(paymentMethodLabel("paypal")).toBe("paypal");
    expect(paymentMethodLabel(null)).toBe("—");
    expect(paymentMethodLabel(undefined)).toBe("—");
  });
});

describe("validateAccountForMethod", () => {
  it("rejects an empty account regardless of method", () => {
    expect(validateAccountForMethod("", "bkash")).toBe("Account is required");
    expect(validateAccountForMethod("   ", "usdt_trc20")).toBe("Account is required");
  });

  it("accepts valid Bangladeshi mobile-wallet numbers", () => {
    expect(validateAccountForMethod("01712345678", "bkash")).toBeNull();
    expect(validateAccountForMethod("8801712345678", "nagad")).toBeNull();
    expect(validateAccountForMethod("+8801912345678", "rocket")).toBeNull();
    // whitespace is stripped before validation
    expect(validateAccountForMethod("017 1234 5678", "upay")).toBeNull();
  });

  it("rejects malformed mobile numbers", () => {
    expect(validateAccountForMethod("0171234567", "bkash")).toMatch(/Invalid phone/);
    expect(validateAccountForMethod("01212345678", "bkash")).toMatch(/Invalid phone/);
  });

  it("validates bank account length (10-20 digits)", () => {
    expect(validateAccountForMethod("1234567890", "bank")).toBeNull();
    expect(validateAccountForMethod("123456789", "bank")).toMatch(/10–20 digits/);
    expect(validateAccountForMethod("12345678901234567890", "bank")).toBeNull();
    expect(validateAccountForMethod("12345abc90", "bank")).toMatch(/10–20 digits/);
  });

  it("validates TRC20 addresses", () => {
    const valid = "T" + "A".repeat(33);
    expect(validateAccountForMethod(valid, "usdt_trc20")).toBeNull();
    expect(validateAccountForMethod("Tshort", "usdt_trc20")).toMatch(/Invalid TRC20/);
    // leading char must be T
    expect(validateAccountForMethod("X" + "A".repeat(33), "usdt_trc20")).toMatch(/Invalid TRC20/);
  });

  it("validates ERC20 addresses", () => {
    const valid = "0x" + "a".repeat(40);
    expect(validateAccountForMethod(valid, "usdt_erc20")).toBeNull();
    expect(validateAccountForMethod("0x" + "a".repeat(39), "usdt_erc20")).toMatch(/Invalid ERC20/);
    expect(validateAccountForMethod("a".repeat(42), "usdt_erc20")).toMatch(/Invalid ERC20/);
  });
});

describe("PAYMENT_METHODS registry", () => {
  it("has unique ids", () => {
    const ids = PAYMENT_METHODS.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("marks only crypto methods as not requiring an account name", () => {
    for (const m of PAYMENT_METHODS) {
      expect(m.requiresAccountName).toBe(m.kind !== "crypto");
    }
  });
});
