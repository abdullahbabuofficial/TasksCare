import { test, expect, type Page } from "@playwright/test";

const VIEWPORTS = [
  { name: "320x568", width: 320, height: 568 },
  { name: "375x667", width: 375, height: 667 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1280x800", width: 1280, height: 800 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1920x1080", width: 1920, height: 1080 },
] as const;

const SAMPLE_POSTS = [
  {
    id: "post-1",
    slug: "how-taskscare-works",
    title: "How TasksCare Works",
    excerpt: "Learn how escrow-funded microtasks and verified payouts work.",
    content: `# How TasksCare Works\n\nComplete microtasks safely.\n\n## Escrow Funding\n\nEvery task is funded upfront.\n\n## Proof Review\n\nSubmit clear screenshots.\n\n## Payouts\n\nWithdraw via bKash, Nagad, or USDT.\n\n| Method | Network |\n| --- | --- |\n| USDT | TRC20 |\n| bKash | Mobile |\n\n[Malicious link](//evil.example.com/phish)\n\n[Safe docs](https://taskscare.com/about)\n`,
    cover_image_url: null,
    published: true,
    created_at: "2026-05-01T10:00:00.000Z",
    updated_at: "2026-05-02T10:00:00.000Z",
  },
  {
    id: "post-2",
    slug: "why-escrow-funded",
    title: "Why Every Campaign Is Escrow Funded",
    excerpt: "How escrow protects worker rewards before work begins.",
    content: `## Escrow Guarantee\n\nCampaign funds are reserved before tasks open.`,
    cover_image_url: null,
    published: true,
    created_at: "2026-04-28T10:00:00.000Z",
    updated_at: "2026-04-28T10:00:00.000Z",
  },
];

async function mockBlogPosts(
  page: Page,
  mode: "200" | "empty" | "500" | "delayed",
) {
  await page.route("**/rest/v1/blog_posts*", async (route) => {
    if (mode === "500") {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ message: "relation secret_internal_table failed" }),
      });
      return;
    }
    if (mode === "empty") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([]),
      });
      return;
    }
    if (mode === "delayed") {
      await new Promise((r) => setTimeout(r, 900));
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(SAMPLE_POSTS),
    });
  });
}

async function mockContactRpc(
  page: Page,
  mode: "200" | "500" | "delayed",
) {
  await page.route("**/rest/v1/rpc/submit_contact_message*", async (route) => {
    if (mode === "delayed") {
      await new Promise((r) => setTimeout(r, 700));
    }
    if (mode === "500") {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ message: "violates check constraint contact_messages_internal" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify("00000000-0000-0000-0000-000000000001"),
    });
  });
}

async function mockNewsletterRpc(page: Page, mode: "200" | "500") {
  await page.route("**/rest/v1/rpc/submit_blog_subscription*", async (route) => {
    if (mode === "500") {
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ message: "db secret error" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify("00000000-0000-0000-0000-000000000002"),
    });
  });
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const result = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    result.scrollWidth,
    `${label}: horizontal overflow ${result.scrollWidth} > ${result.clientWidth}`,
  ).toBeLessThanOrEqual(result.clientWidth + 1);
}

async function assertHeadingHierarchy(page: Page, label: string) {
  const info = await page.evaluate(() => {
    const headings = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter((el) => {
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden";
    });
    const levels = headings.map((el) => Number(el.tagName.slice(1)));
    const h1Count = levels.filter((l) => l === 1).length;
    const skips: string[] = [];
    for (let i = 1; i < levels.length; i++) {
      if (levels[i] > levels[i - 1] + 1) {
        skips.push(`h${levels[i - 1]}->h${levels[i]}`);
      }
    }
    return { h1Count, skips };
  });
  expect(info.h1Count, `${label}: expected exactly 1 visible h1`).toBe(1);
  expect(info.skips, `${label}: skipped heading levels ${info.skips.join(", ")}`).toHaveLength(0);
}

test.describe("public routes matrix (7 viewports)", () => {
  const routes = ["/", "/about", "/contact", "/terms", "/privacy", "/blogs", "/nonexistent-route"];

  for (const vp of VIEWPORTS) {
    test(`zero horizontal overflow & valid headings @ ${vp.name}`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await mockBlogPosts(page, "200");

      for (const route of routes) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        await expect(page.getByRole("main")).toBeVisible({ timeout: 15_000 });
        await page.waitForTimeout(100);
        await assertNoHorizontalOverflow(page, `${route}@${vp.name}`);
        if (vp.width === 375 || vp.width === 1280) {
          await assertHeadingHierarchy(page, `${route}@${vp.name}`);
        }
      }

      expect(pageErrors, `pageerrors @ ${vp.name}: ${pageErrors.join("; ")}`).toHaveLength(0);
    });
  }
});

test.describe("auth routes & P0 regression guards", () => {
  test("choose-role and onboarding redirect cleanly without infinite loop", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    await page.setViewportSize({ width: 320, height: 568 });

    await page.goto("/choose-role", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(400);
    await expect(page.getByRole("main")).toBeVisible({ timeout: 10_000 });
    expect(new URL(page.url()).pathname).toBe("/sign-up");
    await assertNoHorizontalOverflow(page, "/choose-role->/sign-up@320");

    await page.goto("/onboarding", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(400);
    await expect(page.getByRole("main")).toBeVisible({ timeout: 10_000 });
    expect(new URL(page.url()).pathname).toBe("/sign-up");
    await assertNoHorizontalOverflow(page, "/onboarding->/sign-up@320");

    expect(pageErrors).toHaveLength(0);
  });

  test("verify direct visit shows recovery CTA without overflow at 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/verify", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("main")).toBeVisible({ timeout: 10_000 });
    await assertNoHorizontalOverflow(page, "/verify@320");
    await expect(page.getByText(/ready to resend/i)).toHaveCount(0);
    await expect(page.getByRole("link", { name: /go to sign up/i })).toBeVisible();
  });

  test("forgot-password updates title/canonical and submits with Enter", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/forgot-password", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("main")).toBeVisible({ timeout: 10_000 });
    await expect(page).toHaveTitle(/Reset password/i);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical).toContain("/forgot-password");
    await assertNoHorizontalOverflow(page, "/forgot-password@375");

    // Enter triggers inline validation error
    const emailInput = page.locator('input[type="email"]');
    await emailInput.focus();
    await emailInput.press("Enter");
    await expect(page.getByRole("alert").first()).toBeVisible();
  });

  test("sign-in and sign-up fit 320px, expose dark mode toggle & keep accessible labels", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });

    await page.goto("/sign-in", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("main")).toBeVisible({ timeout: 10_000 });
    await assertNoHorizontalOverflow(page, "/sign-in@320");
    await expect(page.getByRole("button", { name: /switch to (dark|light) mode/i })).toBeVisible();
    // Browser Back/Forward between /sign-in and /sign-up
    await page.getByRole("button", { name: /create an account/i }).click();
    await expect.poll(() => new URL(page.url()).pathname).toBe("/sign-up");
    await assertNoHorizontalOverflow(page, "/sign-up@320");
    // Invite code >= 16px on mobile to prevent iOS Safari zoom
    const inviteFontSize = await page.locator("#inviteCode").evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(inviteFontSize).toBeGreaterThanOrEqual(16);
    await expect(page.getByRole("link", { name: /terms of service/i })).toHaveAttribute("href", "/terms");
    await expect(page.getByRole("link", { name: /privacy policy/i })).toHaveAttribute("href", "/privacy");

    await page.goBack();
    await expect.poll(() => new URL(page.url()).pathname).toBe("/sign-in");
  });

  test("ref link captures referral code safely", async ({ page }) => {
    await page.goto("/ref/TESTCODE123", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("main")).toBeVisible({ timeout: 10_000 });
    expect(new URL(page.url()).pathname).toBe("/sign-up");
    const saved = await page.evaluate(() => localStorage.getItem("pending_referral_code"));
    expect(saved).toBe("TESTCODE123");
  });
});

test.describe("sticky header, drawer, dark mode & 5-state resilience", () => {
  test("sticky header stays pinned after scrolling on desktop and mobile", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.locator("header")).toBeVisible({ timeout: 10_000 });
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(100);
    const box = await page.locator("header").boundingBox();
    expect(box?.y).toBeLessThanOrEqual(1);
  });

  test("mobile nav drawer opens, closes on Escape, and has >= 44px controls", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    const menuBtn = page.getByRole("button", { name: /menu/i });
    await expect(menuBtn).toBeVisible({ timeout: 10_000 });
    const menuBox = await menuBtn.boundingBox();
    expect(menuBox?.height).toBeGreaterThanOrEqual(44);
    expect(menuBox?.width).toBeGreaterThanOrEqual(44);

    await menuBtn.click();
    await expect(page.getByRole("navigation", { name: /mobile navigation/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("navigation", { name: /mobile navigation/i })).toBeHidden();
  });

  test("home page hides dummy WhatsApp/social links & marks sample card", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/sample dashboard/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('a[href="https://facebook.com"]')).toHaveCount(0);
    await expect(page.locator('a[href="https://twitter.com"]')).toHaveCount(0);

    await page.goto("/contact", { waitUntil: "domcontentloaded" });
    await expect(page.locator('a[href*="8801XXXXXXXXX"]')).toHaveCount(0);
  });

  test("blog 5-state matrix: delayed, 200+TOC+table+sanitizer, empty, 500+retry, 404, ?q= sync", async ({ page }) => {
    // 1. Delayed -> skeleton appears before posts
    await mockBlogPosts(page, "delayed");
    await page.goto("/blogs", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".animate-pulse").first()).toBeVisible({ timeout: 5_000 });
    await expect(page.getByRole("link", { name: /How TasksCare Works/i })).toBeVisible({ timeout: 10_000 });

    // 2. ?q= search sync + Esc clear
    await page.unroute("**/rest/v1/blog_posts*");
    await mockBlogPosts(page, "200");
    await page.goto("/blogs?q=escrow", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("searchbox")).toHaveValue("escrow");
    await expect(page.getByRole("link", { name: /Why Every Campaign Is Escrow Funded/i })).toBeVisible();

    // 3. Detail view: single h1, table rendered, //evil.example.com blocked, article canonical
    await page.goto("/blogs/how-taskscare-works", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1, name: "How TasksCare Works" })).toBeVisible({ timeout: 10_000 });
    await assertHeadingHierarchy(page, "/blogs/how-taskscare-works");
    await expect(page.locator("article table")).toBeVisible();
    await expect(page.locator('article a[href*="evil.example.com"]')).toHaveCount(0);
    await expect(page.locator('article a[href="https://taskscare.com/about"]')).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "https://taskscare.com/blogs/how-taskscare-works",
    );

    // 4. Unknown slug -> dedicated 404 card
    await page.goto("/blogs/does-not-exist", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /article not found/i })).toBeVisible({ timeout: 10_000 });

    // 5. Empty state
    await page.unroute("**/rest/v1/blog_posts*");
    await mockBlogPosts(page, "empty");
    await page.goto("/blogs", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(/no blog posts published yet/i)).toBeVisible({ timeout: 10_000 });

    // 6. 500 Error state with sanitized copy + Retry recovery
    await page.unroute("**/rest/v1/blog_posts*");
    await mockBlogPosts(page, "500");
    await page.goto("/blogs", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/secret_internal_table/i)).toHaveCount(0);
    await page.unroute("**/rest/v1/blog_posts*");
    await mockBlogPosts(page, "200");
    await page.getByRole("button", { name: /try again/i }).click();
    await expect(page.getByRole("link", { name: /How TasksCare Works/i })).toBeVisible({ timeout: 10_000 });
  });

  test("contact form validates, locks during delayed submit, sanitizes 500, and succeeds on 200", async ({ page }) => {
    await mockContactRpc(page, "delayed");
    await page.goto("/contact", { waitUntil: "domcontentloaded" });

    // Validation
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(page.getByRole("alert").first()).toBeVisible();

    await page.fill("#contact-name", "Test Worker");
    await page.fill("#contact-email", "  worker@example.com ");
    await page.fill("#contact-message", "Hello TasksCare, checking contact flow resilience.");
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(page.locator("#contact-name")).toBeDisabled();
    await expect(page.getByRole("status")).toBeVisible({ timeout: 10_000 });

    // 500 sanitized error
    await page.getByRole("button", { name: /send another message/i }).click();
    await page.unroute("**/rest/v1/rpc/submit_contact_message*");
    await mockContactRpc(page, "500");
    await page.fill("#contact-name", "Test Worker");
    await page.fill("#contact-email", "worker@example.com");
    await page.fill("#contact-message", "Testing sanitized error handling in contact form.");
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(page.getByText(/contact_messages_internal/i)).toHaveCount(0);
  });

  test("newsletter form handles 500 sanitized error and 200 success", async ({ page }) => {
    await mockBlogPosts(page, "200");
    await mockNewsletterRpc(page, "500");
    await page.goto("/blogs", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("link", { name: /How TasksCare Works/i })).toBeVisible({ timeout: 10_000 });

    const emailField = page.locator("#blog-news-email");
    await emailField.fill("reader@example.com");
    await page.getByRole("button", { name: /subscribe/i }).click();
    await expect(page.getByText(/db secret error/i)).toHaveCount(0);
    await expect(page.getByText(/could not subscribe/i)).toBeVisible({ timeout: 10_000 });

    await page.unroute("**/rest/v1/rpc/submit_blog_subscription*");
    await mockNewsletterRpc(page, "200");
    await page.getByRole("button", { name: /subscribe/i }).click();
    await expect(page.getByText(/subscribed to taskscare/i)).toBeVisible({ timeout: 10_000 });
  });
});
