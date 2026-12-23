import { test, expect, type ConsoleMessage, type Page } from "@playwright/test";

type ViewportSpec = {
  readonly name: string;
  readonly width: number;
  readonly height: number;
};

type CspViolationRecord = {
  violatedDirective: string;
  effectiveDirective: string;
  blockedURI: string;
};

const PUBLIC_VIEWPORTS: readonly ViewportSpec[] = [
  { name: "320x568", width: 320, height: 568 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1280x800", width: 1280, height: 800 },
  { name: "1440x900", width: 1440, height: 900 },
];

const ADMIN_VIEWPORTS: readonly ViewportSpec[] = [
  { name: "320x568", width: 320, height: 568 },
  { name: "1280x800", width: 1280, height: 800 },
];

const CONSULTANT_VIEWPORTS: readonly ViewportSpec[] = [
  { name: "320x568", width: 320, height: 568 },
  { name: "390x844", width: 390, height: 844 },
  { name: "768x1024", width: 768, height: 1024 },
  { name: "1280x800", width: 1280, height: 800 },
];

const PUBLIC_ROUTES = [
  "/",
  "/about",
  "/contact",
  "/blogs",
  "/sign-in",
  "/sign-up",
  "/verify",
] as const;

const CONSULTANT_ROUTES = [
  "/",
  "/?ticket=00000000-0000-0000-0000-000000000000",
] as const;

const SAMPLE_BLOG_POSTS = [
  {
    id: "audit-post-1",
    slug: "how-taskscare-works",
    title: "How TasksCare Works",
    excerpt: "Escrow-funded microtasks with verified payouts.",
    content: "## Overview\n\nComplete microtasks and earn verified payouts.",
    cover_image_url: null,
    published: true,
    created_at: "2026-05-01T10:00:00.000Z",
    updated_at: "2026-05-02T10:00:00.000Z",
  },
];

function normalizeBaseUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  return trimmed.replace(/\/+$/, "");
}

function resolveTargetUrl(base: string | null, route: string): string {
  if (!base) return route;
  return `${base}${route.startsWith("/") ? route : `/${route}`}`;
}

const PUBLIC_URL = normalizeBaseUrl(process.env.PUBLIC_URL);
const ADMIN_URL = normalizeBaseUrl(process.env.ADMIN_URL);
const CONSULTANT_URL = normalizeBaseUrl(process.env.CONSULTANT_URL);

const CSP_MESSAGE_RE =
  /content security policy|refused to (load|execute|connect|apply|frame)|securitypolicyviolation/i;

// Known non-severe React 18 dev-mode prop casing warning on Vite dev servers (stripped in production builds).
const KNOWN_REACT18_DEV_FETCH_PRIORITY_WARNING_RE =
  /^Warning: React does not recognize the `%s` prop on a DOM element.*fetchPriority/s;

async function installCspObserver(page: Page) {
  await page.addInitScript(() => {
    const win = window as unknown as { __pwCspViolations?: CspViolationRecord[] };
    win.__pwCspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) => {
      win.__pwCspViolations?.push({
        violatedDirective: event.violatedDirective,
        effectiveDirective: event.effectiveDirective,
        blockedURI: event.blockedURI,
      });
    });
  });
}

/**
 * In `PW_BUILT=1` mode with synthetic CI Supabase config (`ci-synthetic-test.supabase.co`),
 * intercept synthetic Supabase REST/Auth requests so browser console stays free of DNS errors.
 * Real live local/staging Supabase URLs are never intercepted.
 */
async function mockSyntheticSupabaseIfNeeded(page: Page) {
  await page.route("https://ci-synthetic-test.supabase.co/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/rest/v1/blog_posts")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(SAMPLE_BLOG_POSTS),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({}),
    });
  });
}

function createRuntimeMonitor(page: Page, options: { allowDevFetchPriorityWarning: boolean }) {
  const pageErrors: string[] = [];
  const cspConsoleErrors: string[] = [];
  const severeConsoleErrors: string[] = [];

  const onPageError = (err: Error) => {
    pageErrors.push(err.message);
  };

  const onConsole = (msg: ConsoleMessage) => {
    const text = msg.text();
    if (CSP_MESSAGE_RE.test(text)) {
      cspConsoleErrors.push(`[${msg.type()}] ${text}`);
      return;
    }
    if (msg.type() !== "error") return;
    if (
      options.allowDevFetchPriorityWarning &&
      KNOWN_REACT18_DEV_FETCH_PRIORITY_WARNING_RE.test(text)
    ) {
      return;
    }
    severeConsoleErrors.push(text);
  };

  page.on("pageerror", onPageError);
  page.on("console", onConsole);

  return {
    async readCspEvents(): Promise<CspViolationRecord[]> {
      return page.evaluate(() => {
        const win = window as unknown as { __pwCspViolations?: CspViolationRecord[] };
        return win.__pwCspViolations ?? [];
      });
    },
    async assertClean(label: string) {
      const domCspViolations = await this.readCspEvents();
      expect(pageErrors, `${label}: uncaught pageerrors: ${pageErrors.join("; ")}`).toHaveLength(0);
      expect(
        domCspViolations,
        `${label}: DOM CSP violations: ${JSON.stringify(domCspViolations)}`,
      ).toHaveLength(0);
      expect(
        cspConsoleErrors,
        `${label}: CSP console errors: ${cspConsoleErrors.join("; ")}`,
      ).toHaveLength(0);
      expect(
        severeConsoleErrors,
        `${label}: severe console errors: ${severeConsoleErrors.join("; ")}`,
      ).toHaveLength(0);
    },
    detach() {
      page.off("pageerror", onPageError);
      page.off("console", onConsole);
    },
  };
}

async function waitForLayoutSettle(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    metrics.scrollWidth,
    `${label}: horizontal overflow ${metrics.scrollWidth}px > ${metrics.clientWidth}px`,
  ).toBeLessThanOrEqual(metrics.clientWidth + 1);
}

async function assertSemanticLandmarksAndHeading(page: Page, label: string) {
  const main = page.getByRole("main");
  await expect(main, `${label}: <main> landmark must be visible`).toBeVisible({ timeout: 15_000 });

  // Wait for any initial Suspense/loading spinner inside <main> to settle to a visible <h1>.
  const visibleHeading = page.locator("h1").first();
  await expect(visibleHeading, `${label}: visible <h1> must render`).toBeVisible({
    timeout: 15_000,
  });

  await waitForLayoutSettle(page);

  const audit = await page.evaluate(() => {
    const mains = Array.from(document.querySelectorAll("main"));
    const mainEl = mains[0] ?? null;
    const skipLinks = Array.from(document.querySelectorAll('a[href="#main-content"]'));
    const visibleH1s = Array.from(document.querySelectorAll("h1")).filter((el) => {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        rect.width > 0 &&
        rect.height > 0 &&
        (el.textContent?.trim().length ?? 0) > 0
      );
    });
    const bodyText = document.body.innerText ?? "";
    const errorBoundaryTriggered =
      bodyText.includes("Something went wrong") && bodyText.includes("An unexpected error occurred");

    return {
      mainCount: mains.length,
      mainId: mainEl?.id ?? "",
      mainRectHeight: mainEl ? mainEl.getBoundingClientRect().height : 0,
      skipLinkCount: skipLinks.length,
      skipLinkText: skipLinks[0]?.textContent?.trim() ?? "",
      visibleH1Count: visibleH1s.length,
      errorBoundaryTriggered,
    };
  });

  expect(
    audit.errorBoundaryTriggered,
    `${label}: rendered ErrorBoundary fallback`,
  ).toBe(false);
  expect(audit.mainCount, `${label}: expected exactly 1 <main> landmark`).toBe(1);
  expect(audit.mainId, `${label}: <main> should expose id="main-content" for skip link`).toBe(
    "main-content",
  );
  expect(audit.mainRectHeight, `${label}: <main> must have positive rendered height`).toBeGreaterThan(
    0,
  );
  expect(
    audit.skipLinkCount,
    `${label}: expected skip link <a href="#main-content">`,
  ).toBeGreaterThanOrEqual(1);
  expect(audit.skipLinkText, `${label}: skip link must have descriptive text`).toMatch(
    /skip to main/i,
  );
  expect(audit.visibleH1Count, `${label}: expected at least 1 visible non-empty <h1>`).toBe(1);
}

async function assertStableBoundedLayout(page: Page, label: string, maxHeightPx = 25_000) {
  const first = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
    href: window.location.href,
  }));

  await waitForLayoutSettle(page);

  const second = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    clientHeight: document.documentElement.clientHeight,
    href: window.location.href,
  }));

  expect(first.scrollHeight, `${label}: collapsed layout`).toBeGreaterThanOrEqual(
    first.clientHeight - 1,
  );
  expect(second.scrollHeight, `${label}: runaway/infinite layout height`).toBeLessThan(maxHeightPx);
  expect(
    Math.abs(second.scrollHeight - first.scrollHeight),
    `${label}: layout height oscillating (${first.scrollHeight} -> ${second.scrollHeight})`,
  ).toBeLessThanOrEqual(4);
  expect(second.href, `${label}: unexpected redirect loop`).toBe(first.href);
}

test.describe("public surface audit regression (cross-viewport)", () => {
  const allowDevFetchPriorityWarning = Boolean(PUBLIC_URL);

  for (const vp of PUBLIC_VIEWPORTS) {
    test(`public & auth routes clean, landmark-valid, zero overflow @ ${vp.name}`, async ({
      page,
    }) => {
      await installCspObserver(page);
      await mockSyntheticSupabaseIfNeeded(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of PUBLIC_ROUTES) {
        const label = `public ${route}@${vp.name}`;
        const monitor = createRuntimeMonitor(page, { allowDevFetchPriorityWarning });
        try {
          const response = await page.goto(resolveTargetUrl(PUBLIC_URL, route), {
            waitUntil: "domcontentloaded",
          });
          expect(response?.ok(), `${label}: HTTP status ${response?.status()}`).toBe(true);

          await assertSemanticLandmarksAndHeading(page, label);
          await assertNoHorizontalOverflow(page, label);
          await monitor.assertClean(label);
        } finally {
          monitor.detach();
        }
      }
    });
  }

  test("skip link receives keyboard focus and targets #main-content on public and auth routes", async ({
    page,
  }) => {
    await installCspObserver(page);
    await mockSyntheticSupabaseIfNeeded(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    for (const route of ["/", "/sign-in"]) {
      const label = `skip-link ${route}`;
      const monitor = createRuntimeMonitor(page, { allowDevFetchPriorityWarning });
      try {
        await page.goto(resolveTargetUrl(PUBLIC_URL, route), { waitUntil: "domcontentloaded" });
        await assertSemanticLandmarksAndHeading(page, label);

        await page.keyboard.press("Tab");
        const focusedHref = await page.evaluate(() =>
          document.activeElement instanceof HTMLAnchorElement
            ? document.activeElement.getAttribute("href")
            : null,
        );
        expect(focusedHref, `${label}: first Tab stop should be #main-content skip link`).toBe(
          "#main-content",
        );
        await monitor.assertClean(label);
      } finally {
        monitor.detach();
      }
    }
  });
});

test.describe("admin surface live smoke checks", () => {
  test.skip(!ADMIN_URL, "Set ADMIN_URL (e.g. http://localhost:5181) to run live admin smoke checks.");

  for (const vp of ADMIN_VIEWPORTS) {
    test(`admin /sign-in clean, semantic, zero overflow @ ${vp.name}`, async ({ page }) => {
      await installCspObserver(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });

      const label = `admin /sign-in@${vp.name}`;
      const monitor = createRuntimeMonitor(page, { allowDevFetchPriorityWarning: false });
      try {
        const response = await page.goto(resolveTargetUrl(ADMIN_URL, "/sign-in"), {
          waitUntil: "domcontentloaded",
        });
        expect(response?.ok(), `${label}: HTTP status ${response?.status()}`).toBe(true);

        await assertSemanticLandmarksAndHeading(page, label);
        await expect(page.locator('input[type="email"]')).toBeVisible();
        await expect(page.locator('input[type="password"]')).toBeVisible();
        await assertNoHorizontalOverflow(page, label);
        await assertStableBoundedLayout(page, label);
        await monitor.assertClean(label);
      } finally {
        monitor.detach();
      }
    });
  }
});

test.describe("consultant desk live smoke checks", () => {
  test.skip(
    !CONSULTANT_URL,
    "Set CONSULTANT_URL (e.g. http://localhost:5182) to run live consultant desk smoke checks.",
  );

  for (const vp of CONSULTANT_VIEWPORTS) {
    test(`consultant desk routes clean, CSP-free, semantic, zero overflow @ ${vp.name}`, async ({
      page,
    }) => {
      await installCspObserver(page);
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of CONSULTANT_ROUTES) {
        const label = `consultant ${route}@${vp.name}`;
        const monitor = createRuntimeMonitor(page, { allowDevFetchPriorityWarning: false });
        try {
          const response = await page.goto(resolveTargetUrl(CONSULTANT_URL, route), {
            waitUntil: "domcontentloaded",
          });
          expect(response?.ok(), `${label}: HTTP status ${response?.status()}`).toBe(true);

          await assertSemanticLandmarksAndHeading(page, label);
          await assertNoHorizontalOverflow(page, label);
          await assertStableBoundedLayout(page, label);
          await monitor.assertClean(label);
        } finally {
          monitor.detach();
        }
      }
    });
  }
});

test.describe("mobile-first matrix, touch targets, landscape & zoom ergonomics", () => {
  test.use({ hasTouch: true, isMobile: true });

  const MOBILE_MATRIX: readonly ViewportSpec[] = [
    { name: "320x568", width: 320, height: 568 },
    { name: "360x640", width: 360, height: 640 },
    { name: "375x667", width: 375, height: 667 },
    { name: "390x844", width: 390, height: 844 },
    { name: "393x852", width: 393, height: 852 },
    { name: "412x915", width: 412, height: 915 },
    { name: "428x926", width: 428, height: 926 },
    { name: "430x932", width: 430, height: 932 },
    { name: "landscape-667x375", width: 667, height: 375 },
    { name: "bp-639x800", width: 639, height: 800 },
    { name: "bp-640x800", width: 640, height: 800 },
    { name: "bp-767x800", width: 767, height: 800 },
    { name: "tablet-768x1024", width: 768, height: 1024 },
    { name: "bp-1023x800", width: 1023, height: 800 },
    { name: "bp-1024x800", width: 1024, height: 800 },
  ];

  test("zero overflow & >=44px coarse touch targets across 8 portrait widths, landscape, tablet & breakpoints", async ({
    page,
  }) => {
    await installCspObserver(page);
    await mockSyntheticSupabaseIfNeeded(page);

    for (const vp of MOBILE_MATRIX) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of ["/", "/sign-in", "/contact"] as const) {
        const label = `mobile-matrix ${route}@${vp.name}`;
        await page.goto(resolveTargetUrl(PUBLIC_URL, route), { waitUntil: "domcontentloaded" });
        await assertNoHorizontalOverflow(page, label);

        const smallControls = await page.evaluate(() => {
          const els = Array.from(
            document.querySelectorAll(
              "button, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select",
            ),
          );
          const bad: string[] = [];
          for (const el of els) {
            const st = window.getComputedStyle(el);
            if (st.display === "none" || st.visibility === "hidden" || el.closest(".sr-only")) {
              continue;
            }
            if (el.getAttribute("role") === "checkbox" || el.getAttribute("role") === "switch") {
              continue;
            }
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) continue;
            if (r.height < 43) {
              const name = (el.getAttribute("aria-label") || el.textContent || el.tagName)
                .trim()
                .slice(0, 32);
              bad.push(`${el.tagName.toLowerCase()}[${name}]:${Math.round(r.width)}x${Math.round(r.height)}`);
            }
          }
          return bad;
        });

        expect(smallControls, `${label}: coarse touch targets must be >= 44px tall`).toEqual([]);
      }
    }
  });

  test("sign-in form stays immediately visible in 667x375 landscape and under virtual-keyboard resize", async ({
    page,
  }) => {
    await installCspObserver(page);
    await mockSyntheticSupabaseIfNeeded(page);

    // Mobile landscape: hero copy must collapse so email input is visible near the fold
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto(resolveTargetUrl(PUBLIC_URL, "/sign-in"), { waitUntil: "domcontentloaded" });
    const emailInput = page.locator('input[type="email"]').first();
    await expect(emailInput).toBeVisible();
    const emailTopLandscape = await emailInput.evaluate((el) => el.getBoundingClientRect().top);
    expect(emailTopLandscape, "sign-in email input should not be buried below fold in landscape").toBeLessThan(340);

    // Virtual keyboard resize simulation (390x844 -> 390x420)
    await page.setViewportSize({ width: 390, height: 844 });
    await emailInput.focus();
    await page.setViewportSize({ width: 390, height: 420 });
    await assertNoHorizontalOverflow(page, "sign-in@keyboard-390x420");
    const submitBtn = page.locator('button[type="submit"]').first();
    await submitBtn.scrollIntoViewIfNeeded();
    await expect(submitBtn).toBeVisible();
  });

  test("200% text scaling preserves zero horizontal overflow on public & sign-in", async ({
    page,
  }) => {
    await installCspObserver(page);
    await mockSyntheticSupabaseIfNeeded(page);

    await page.setViewportSize({ width: 390, height: 844 });
    for (const route of ["/", "/sign-in"] as const) {
      await page.goto(resolveTargetUrl(PUBLIC_URL, route), { waitUntil: "domcontentloaded" });
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "200%";
      });
      await page.waitForTimeout(150);
      const overflow = await page.evaluate(() =>
        Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
      );
      expect(overflow, `${route}@200% zoom overflow`).toBeLessThanOrEqual(2);
    }
  });
});
