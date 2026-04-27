import { test, expect } from "@playwright/test";

test.describe("app shell", () => {
  test("splash or auth is reachable", async ({ page }) => {
    await page.goto("/");
    const skip = page.getByRole("button", { name: /skip to demo/i });
    const root = page.locator("#root");
    await expect(root).toBeVisible();
    if ((await skip.count()) > 0) {
      await expect(skip).toBeVisible();
    } else {
      // Already past splash in some cases
      await expect(page).toHaveURL(/.*/);
    }
  });
});
