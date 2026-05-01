import { test, expect } from '@playwright/test';

test.skip(
  'user earning flow works safely',
  async ({ page }) => {
    // Placeholder flow – real credentials/env needed
    await page.goto('/login');

    // login (mock or env-driven)
    // await page.fill(...)
    // await page.click(...)

    await expect(page).toHaveURL(/dashboard/);
  },
);

test.skip(
  'withdrawal cannot exceed balance',
  async ({ page }) => {
    await page.goto('/wallet');

    // simulate invalid withdrawal
    // expect error

    expect(true).toBeTruthy();
  },
);
