import { test, expect } from "@playwright/test";

test.describe("app shell", () => {
  test("splash or auth is reachable", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator("body")).toBeVisible();
    await page.waitForLoadState("domcontentloaded");

    const root = page.locator("#root");
    await expect(root).toHaveCount(1);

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
