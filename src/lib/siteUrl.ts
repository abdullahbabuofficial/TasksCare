import { CANONICAL_SITE_ORIGIN } from "./siteConfig";

/**
 * Canonical public origin for the SPA. Cloudflare Pages serves production at
 * taskscare.com / www.taskscare.com. Match VITE_PUBLIC_SITE_URL in deployment
 * environments to the host users land on.
 */
export const publicSiteOrigin = (
  import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined
)?.replace(/\/$/, "") || CANONICAL_SITE_ORIGIN;

export const consultantDeskUrl =
  (import.meta.env.VITE_CONSULTANT_DESK_URL as string | undefined)?.replace(/\/$/, "") ||
  "https://consultants.tasks.care";

function isLocalDevHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

export function getRuntimeConsultantDeskUrl(): string {
  const configured = (import.meta.env.VITE_CONSULTANT_DESK_URL as string | undefined)?.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }
  if (
    typeof window !== "undefined" &&
    import.meta.env.DEV &&
    isLocalDevHost(window.location.hostname)
  ) {
    return `${window.location.protocol}//${window.location.hostname}:5182`;
  }
  return consultantDeskUrl;
}

export function getRuntimePublicOrigin(): string {
  if (typeof window === "undefined") {
    return publicSiteOrigin;
  }
  if (import.meta.env.DEV && isLocalDevHost(window.location.hostname)) {
    if (window.location.port === "5181") {
      return `${window.location.protocol}//${window.location.hostname}:5180`;
    }
    return window.location.origin;
  }
  return publicSiteOrigin;
}

/**
 * Hostnames that identify the admin subdomain. Configurable via the
 * `VITE_ADMIN_SUBDOMAIN` env var (comma-separated list of hostnames) so the
 * same code can be used across staging and multi-domain deployments. Defaults
 * to admin.taskscare.com / admin.taskscare.local for backwards compatibility.
 */
const adminHostnames = (() => {
  const raw = (import.meta.env.VITE_ADMIN_SUBDOMAIN as string | undefined)?.trim();
  if (raw) {
    return raw
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter((h) => h.length > 0);
  }
  return ["admin.taskscare.com", "admin.taskscare.local"];
})();

/**
 * Returns true when the app is running on the admin subdomain.
 * Used to enforce admin-only access and skip the splash screen on that domain.
 */
export function isAdminSubdomain(): boolean {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname.toLowerCase();
  if (adminHostnames.includes(h)) return true;
  if (h === "taskscare-admin.pages.dev" || h.endsWith(".taskscare-admin.pages.dev")) return true;
  if ((h === "localhost" || h === "127.0.0.1") && window.location.port === "5181") return true;
  if (import.meta.env.DEV) {
    if (new URLSearchParams(window.location.search).get("_admin") === "1") {
      sessionStorage.setItem("_admin_mode", "1");
    }
    if (sessionStorage.getItem("_admin_mode") === "1") return true;
  }
  return false;
}
