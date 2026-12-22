import { test, expect } from "@playwright/test";

test.describe("app shell", () => {
  test("public home renders cleanly with zero runtime errors", async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/", { waitUntil: "domcontentloaded" });

    const root = page.locator("#root");
    await expect(root).toHaveCount(1);
    await expect(page.getByRole("main")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.locator("header a", { hasText: /sign in/i }).first()).toBeVisible();

    expect(pageErrors, `pageerrors: ${pageErrors.join("; ")}`).toHaveLength(0);
    expect(consoleErrors, `console errors: ${consoleErrors.join("; ")}`).toHaveLength(0);
  });
});
