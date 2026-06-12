import { describe, expect, it } from "vitest";
import { resolveSpaRouteMeta, SITE_BRAND, buildFullPath } from "./spaRouteMeta";

describe("buildFullPath", () => {
  it("normalizes a route to a leading-slash path under the default base", () => {
    // BASE_URL defaults to "/" in the test env, so cleanBase is empty.
    expect(buildFullPath("home")).toBe("/home");
    expect(buildFullPath("/home")).toBe("/home");
  });
});

describe("resolveSpaRouteMeta", () => {
  it("returns auth-step metadata before the user reaches the app", () => {
    const meta = resolveSpaRouteMeta("login", "user", "home");
    expect(meta.title).toBe(`Sign in · ${SITE_BRAND}`);
    expect(meta.path).toBe("/sign-in");
    expect(meta.description).toContain("Earn rewards");
  });

  it("maps worker tabs once inside the app", () => {
    const meta = resolveSpaRouteMeta("app", "user", "withdraw");
    expect(meta.title).toBe(`Withdraw · ${SITE_BRAND}`);
    expect(meta.path).toBe("/withdraw");
  });

  it("maps agent and admin tabs to their own route tables", () => {
    expect(resolveSpaRouteMeta("app", "agent", "create-task").path).toBe("/tasks/new");
    expect(resolveSpaRouteMeta("app", "admin", "withdrawals").path).toBe("/withdrawals");
  });

  it("falls back to the home tab for an unknown active tab", () => {
    const worker = resolveSpaRouteMeta("app", "user", "does-not-exist");
    expect(worker.path).toBe("/home");
    const admin = resolveSpaRouteMeta("app", "admin", "does-not-exist");
    expect(admin.title).toBe(`Admin · ${SITE_BRAND}`);
  });

  it("uses the in-app description once authenticated", () => {
    expect(resolveSpaRouteMeta("app", "user", "home").description).toContain(
      "microtask earning",
    );
  });
});
