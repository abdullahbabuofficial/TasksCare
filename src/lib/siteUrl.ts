/**
 * Canonical public origin for the SPA. Vercel is configured to serve production at
 * https://www.taskscare.com (apex may 307-redirect to www). Match VITE_PUBLIC_SITE_URL
 * in Vercel/Preview to the host users land on.
 */
export const publicSiteOrigin = (
  import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined
)?.replace(/\/$/, "") || "https://www.taskscare.com";

/**
 * Returns true when the app is running on the admin subdomain (admin.taskscare.com).
 * Used to enforce admin-only access and skip the splash screen on that domain.
 */
export function isAdminSubdomain(): boolean {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname;
  if (h === "admin.taskscare.com" || h === "admin.taskscare.local") return true;
  // Dev-only backdoor: visit ?_admin=1 once — persists in sessionStorage
  if (import.meta.env.DEV) {
    if (new URLSearchParams(window.location.search).get("_admin") === "1") {
      sessionStorage.setItem("_admin_mode", "1");
    }
    if (sessionStorage.getItem("_admin_mode") === "1") return true;
  }
  return false;
}
