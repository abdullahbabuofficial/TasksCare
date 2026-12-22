import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type SiteUrlModule = typeof import("./siteUrl");

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function mockBrowser(urlStr: string, storage: Storage = createMemoryStorage()): Storage {
  const parsed = new URL(urlStr);
  vi.stubGlobal("window", {
    location: {
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      port: parsed.port,
      origin: parsed.origin,
      search: parsed.search,
      href: parsed.href,
    },
  });
  vi.stubGlobal("sessionStorage", storage);
  return storage;
}

/**
 * Loads `siteUrl.ts` with deterministic env vars (isolated from any local `.env`
 * file that may set `VITE_PUBLIC_SITE_URL` or `VITE_CONSULTANT_DESK_URL`).
 */
async function loadSiteUrl(
  env: Partial<
    Record<
      "VITE_PUBLIC_SITE_URL" | "VITE_CONSULTANT_DESK_URL" | "VITE_ADMIN_SUBDOMAIN",
      string
    >
  > = {},
): Promise<SiteUrlModule> {
  vi.stubEnv("VITE_PUBLIC_SITE_URL", env.VITE_PUBLIC_SITE_URL ?? "");
  vi.stubEnv("VITE_CONSULTANT_DESK_URL", env.VITE_CONSULTANT_DESK_URL ?? "");
  vi.stubEnv("VITE_ADMIN_SUBDOMAIN", env.VITE_ADMIN_SUBDOMAIN ?? "");
  vi.resetModules();
  return import("./siteUrl");
}

describe("siteUrl host & port detection", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  describe("isAdminSubdomain", () => {
    it("returns false when window is undefined (SSR/node)", async () => {
      const { isAdminSubdomain } = await loadSiteUrl();
      expect(isAdminSubdomain()).toBe(false);
    });

    it.each([
      "http://localhost:5180/",
      "http://127.0.0.1:5180/",
      "https://taskscare.com/",
      "https://www.taskscare.com/",
      "https://tasks.care/",
      "https://taskscare-frontend.pages.dev/",
      "https://not-taskscare-admin.pages.dev/",
      "https://admin.taskscare.com.evil.test/",
    ])("treats public/non-admin URL %s as non-admin", async (url) => {
      const { isAdminSubdomain } = await loadSiteUrl();
      mockBrowser(url);
      expect(isAdminSubdomain()).toBe(false);
    });

    it.each([
      "http://localhost:5181/",
      "http://127.0.0.1:5181/",
      "https://admin.taskscare.com/",
      "https://ADMIN.TASKSCARE.COM/users",
      "http://admin.taskscare.local:5181/",
      "https://taskscare-admin.pages.dev/",
      "https://pr-42.taskscare-admin.pages.dev/",
    ])("treats admin URL %s as admin", async (url) => {
      const { isAdminSubdomain } = await loadSiteUrl();
      mockBrowser(url);
      expect(isAdminSubdomain()).toBe(true);
    });

    it("activates and persists dev _admin=1 override via sessionStorage", async () => {
      const { isAdminSubdomain } = await loadSiteUrl();
      const storage = mockBrowser("http://localhost:5180/?_admin=1");
      expect(isAdminSubdomain()).toBe(true);
      expect(storage.getItem("_admin_mode")).toBe("1");

      // Subsequent navigation without query param stays in admin mode within the session
      mockBrowser("http://localhost:5180/users", storage);
      expect(isAdminSubdomain()).toBe(true);
    });

    it("honors comma-separated VITE_ADMIN_SUBDOMAIN env overrides", async () => {
      const { isAdminSubdomain } = await loadSiteUrl({
        VITE_ADMIN_SUBDOMAIN: " ops.tasks.care , ADMIN-STAGE.TASKS.CARE ",
      });

      mockBrowser("https://ops.tasks.care/");
      expect(isAdminSubdomain()).toBe(true);

      mockBrowser("https://admin-stage.tasks.care/");
      expect(isAdminSubdomain()).toBe(true);

      mockBrowser("https://admin.taskscare.com/");
      expect(isAdminSubdomain()).toBe(false);
    });
  });

  describe("getRuntimePublicOrigin", () => {
    it("falls back to canonical publicSiteOrigin when window is undefined", async () => {
      const { publicSiteOrigin, getRuntimePublicOrigin } = await loadSiteUrl();
      expect(publicSiteOrigin).toBe("https://taskscare.com");
      expect(getRuntimePublicOrigin()).toBe("https://taskscare.com");
    });

    it("maps local admin port 5181 back to local public port 5180", async () => {
      const { getRuntimePublicOrigin } = await loadSiteUrl();
      mockBrowser("http://localhost:5181/users");
      expect(getRuntimePublicOrigin()).toBe("http://localhost:5180");

      mockBrowser("http://127.0.0.1:5181/users");
      expect(getRuntimePublicOrigin()).toBe("http://127.0.0.1:5180");
    });

    it("preserves local public origin on port 5180", async () => {
      const { getRuntimePublicOrigin } = await loadSiteUrl();
      mockBrowser("http://localhost:5180/blogs");
      expect(getRuntimePublicOrigin()).toBe("http://localhost:5180");
    });

    it("returns canonical publicSiteOrigin on production domains", async () => {
      const { getRuntimePublicOrigin } = await loadSiteUrl();
      mockBrowser("https://admin.taskscare.com/users");
      expect(getRuntimePublicOrigin()).toBe("https://taskscare.com");

      mockBrowser("https://tasks.care/");
      expect(getRuntimePublicOrigin()).toBe("https://taskscare.com");
    });

    it("strips trailing slash from VITE_PUBLIC_SITE_URL", async () => {
      const { publicSiteOrigin, getRuntimePublicOrigin } = await loadSiteUrl({
        VITE_PUBLIC_SITE_URL: "https://tasks.care/",
      });

      expect(publicSiteOrigin).toBe("https://tasks.care");
      expect(getRuntimePublicOrigin()).toBe("https://tasks.care");
    });
  });

  describe("getRuntimeConsultantDeskUrl", () => {
    it("defaults to https://consultants.tasks.care outside local dev", async () => {
      const { consultantDeskUrl, getRuntimeConsultantDeskUrl } = await loadSiteUrl();
      expect(consultantDeskUrl).toBe("https://consultants.tasks.care");
      expect(getRuntimeConsultantDeskUrl()).toBe("https://consultants.tasks.care");

      mockBrowser("https://taskscare.com/");
      expect(getRuntimeConsultantDeskUrl()).toBe("https://consultants.tasks.care");

      mockBrowser("https://admin.taskscare.com/");
      expect(getRuntimeConsultantDeskUrl()).toBe("https://consultants.tasks.care");
    });

    it("resolves to port 5182 on local dev hosts when VITE_CONSULTANT_DESK_URL is unset", async () => {
      const { getRuntimeConsultantDeskUrl } = await loadSiteUrl();
      mockBrowser("http://localhost:5180/");
      expect(getRuntimeConsultantDeskUrl()).toBe("http://localhost:5182");

      mockBrowser("http://127.0.0.1:5181/");
      expect(getRuntimeConsultantDeskUrl()).toBe("http://127.0.0.1:5182");
    });

    it("prefers configured VITE_CONSULTANT_DESK_URL and strips trailing slash", async () => {
      const { consultantDeskUrl, getRuntimeConsultantDeskUrl } = await loadSiteUrl({
        VITE_CONSULTANT_DESK_URL: "https://desk.taskscare.com/",
      });

      mockBrowser("http://localhost:5180/");
      expect(consultantDeskUrl).toBe("https://desk.taskscare.com");
      expect(getRuntimeConsultantDeskUrl()).toBe("https://desk.taskscare.com");
    });
  });
});
