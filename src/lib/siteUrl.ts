/**
 * Canonical public origin for the SPA. Vercel is configured to serve production at
 * https://www.taskscare.com (apex may 307-redirect to www). Match VITE_PUBLIC_SITE_URL
 * in Vercel/Preview to the host users land on.
 */
export const publicSiteOrigin = (
  import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined
)?.replace(/\/$/, "") || "https://www.taskscare.com";
