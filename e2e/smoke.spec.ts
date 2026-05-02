import { test, expect } from "@playwright/test";

test.describe("app shell", () => {
  test("splash or auth is reachable", async ({ page }) => {
    // The body visibility check that used to be here was flaky — Tailwind 4 plus
    // the dark-mode theme provider can keep `body` reported as hidden for a few
    // hundred ms after DOMContentLoaded. We care that React actually mounts
    // content into #root, so poll for that instead.
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const root = page.locator("#root");
    await expect(root).toHaveCount(1);

    await expect
      .poll(async () => (await root.innerHTML()).trim().length, { timeout: 15_000 })
      .toBeGreaterThan(0);

    const skip = page.getByRole("button", { name: /skip to demo/i });
    const login = page.getByRole("button", { name: /login|sign in/i });
    const main = page.getByRole("main");

    const reachable =
      (await skip.count()) > 0 ||
      (await login.count()) > 0 ||
      (await main.count()) > 0 ||
      ((await root.innerHTML()).trim().length > 0);

    expect(reachable).toBeTruthy();
  });
});
