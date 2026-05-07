import { describe, expect, it } from "vitest";
import { mergeReferralSources, normalizeReferralCodeInput } from "./referralCode";

describe("normalizeReferralCodeInput", () => {
  it("normalizes opaque referral codes", () => {
    expect(normalizeReferralCodeInput(" u-ab12_cd34 ")).toBe("UAB12CD34");
  });

  it("keeps UUID referrals lowercase for legacy links", () => {
    expect(
      normalizeReferralCodeInput("550E8400-E29B-41D4-A716-446655440000"),
    ).toBe("550e8400-e29b-41d4-a716-446655440000");
  });
});

describe("mergeReferralSources", () => {
  it("prefers a manual entry over all other sources", () => {
    expect(mergeReferralSources("umanual123", "USTORED123", "UQUERY123")).toBe("UMANUAL123");
  });

  it("prefers the active URL referral over stale local storage", () => {
    expect(mergeReferralSources(undefined, "USTORED123", "UQUERY123")).toBe("UQUERY123");
  });

  it("falls back to stored referral when no manual or URL referral exists", () => {
    expect(mergeReferralSources(undefined, "USTORED123", null)).toBe("USTORED123");
  });
});
