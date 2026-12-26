/**
 * Shared public site configuration and navigation/fetch helpers.
 * Single source of truth for canonical origin, support contact details,
 * optional social links, base-path-aware route checks, and timed JSON fetches.
 */

export const CANONICAL_SITE_ORIGIN = "https://taskscare.com";

export const SUPPORT_EMAIL = "info@taskscare.com";

export const WHATSAPP_NUMBER =
  (import.meta.env.VITE_SUPPORT_WHATSAPP as string | undefined)?.replace(/\D/g, "") || "";

export const WHATSAPP_URL: string | null = WHATSAPP_NUMBER
  ? `https://wa.me/${WHATSAPP_NUMBER}`
  : null;

export type SocialLinkId = "facebook" | "instagram" | "twitter" | "linkedin" | "github";

export interface SocialLink {
  id: SocialLinkId;
  label: string;
  href: string;
}

function normalizeSocialUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    const path = parsed.pathname.replace(/\/+$/, "");
    if (!path) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

const SOCIAL_CANDIDATES: { id: SocialLinkId; label: string; raw: string | undefined }[] = [
  {
    id: "facebook",
    label: "Facebook",
    raw: import.meta.env.VITE_SOCIAL_FACEBOOK as string | undefined,
  },
  {
    id: "instagram",
    label: "Instagram",
    raw: import.meta.env.VITE_SOCIAL_INSTAGRAM as string | undefined,
  },
  {
    id: "twitter",
    label: "Twitter",
    raw: import.meta.env.VITE_SOCIAL_TWITTER as string | undefined,
  },
  {
    id: "linkedin",
    label: "LinkedIn",
    raw: import.meta.env.VITE_SOCIAL_LINKEDIN as string | undefined,
  },
  {
    id: "github",
    label: "GitHub",
    raw: import.meta.env.VITE_SOCIAL_GITHUB as string | undefined,
  },
];

export const SOCIAL_LINKS: SocialLink[] = SOCIAL_CANDIDATES.flatMap((entry) => {
  const href = normalizeSocialUrl(entry.raw);
  return href ? [{ id: entry.id, label: entry.label, href }] : [];
});

export function safeDecodeURIComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
}

export function shouldHandleClientNavigation(e: {
  defaultPrevented?: boolean;
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}): boolean {
  return (
    !e.defaultPrevented &&
    (e.button === undefined || e.button === 0) &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.shiftKey &&
    !e.altKey
  );
}

/**
 * Strips Vite's `BASE_URL` prefix (when rooted at `/`), normalizes trailing
 * slashes, and always returns a path starting with `/`.
 */
export function stripBasePath(pathname: string): string {
  const rawBase = import.meta.env.BASE_URL || "/";
  let path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (rawBase.startsWith("/")) {
    const normalizedBase = rawBase.replace(/\/+$/, "");
    if (normalizedBase) {
      if (path === normalizedBase) {
        path = "/";
      } else if (path.startsWith(`${normalizedBase}/`)) {
        path = path.slice(normalizedBase.length);
      }
    }
  }
  return path.replace(/\/+$/, "") || "/";
}

const PUBLIC_MARKETING_PATHS = new Set([
  "/",
  "/about",
  "/contact",
  "/terms",
  "/privacy",
  "/blogs",
]);

const AUTH_OR_APP_ROOT_PATHS = new Set([
  "/sign-in",
  "/sign-up",
  "/verify",
  "/forgot-password",
  "/choose-role",
  "/onboarding",
  "/auth",
  "/home",
  "/tasks",
  "/earnings",
  "/wallet",
  "/withdraw",
  "/referrals",
  "/profile",
  "/notifications",
  "/upgrade",
  "/leaderboard",
  "/help",
  "/activity",
  "/events",
  "/settings",
  "/deposit",
  "/reviews",
  "/reports",
  "/users",
  "/agents",
  "/submissions",
  "/deposits",
  "/withdrawals",
  "/transactions",
  "/fraud",
  "/currency",
  "/permissions",
  "/finance",
  "/more",
  "/announcements",
  "/wallet-adjust",
  "/kyc-review",
  "/broadcast",
  "/system-logs",
  "/post",
  "/support",
  "/mailbox",
]);

/**
 * Canonicalizes legacy/alias public routes (currently `/blog` and `/blog/*`
 * → `/blogs` and `/blogs/*`) after stripping any Vite `BASE_URL` prefix.
 */
export function canonicalizePublicPath(pathname: string): string {
  const stripped = stripBasePath(pathname);
  if (stripped === "/blog") return "/blogs";
  if (stripped.startsWith("/blog/")) {
    return `/blogs/${stripped.slice("/blog/".length)}`;
  }
  return stripped;
}

export function isPublicMarketingPath(pathname: string): boolean {
  const canonical = canonicalizePublicPath(pathname);
  return PUBLIC_MARKETING_PATHS.has(canonical) || canonical.startsWith("/blogs/");
}

/**
 * Returns true when `pathname` belongs to an authentication flow or an
 * authenticated dashboard/admin screen rather than the public marketing site.
 */
export function isAuthOrAppPath(pathname: string): boolean {
  const stripped = stripBasePath(pathname);
  if (AUTH_OR_APP_ROOT_PATHS.has(stripped)) return true;
  const firstSegmentEnd = stripped.indexOf("/", 1);
  if (firstSegmentEnd === -1) return false;
  return AUTH_OR_APP_ROOT_PATHS.has(stripped.slice(0, firstSegmentEnd));
}

function storageHasSupabaseSession(storage: Storage | null | undefined): boolean {
  if (!storage) return false;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith("sb-") || !key.endsWith("-auth-token")) continue;
      const raw = storage.getItem(key);
      if (raw && raw !== "null" && raw.includes("access_token")) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Synchronously checks both `localStorage` and `sessionStorage` for a persisted
 * Supabase auth session token (`sb-*-auth-token` containing `"access_token"`).
 */
export function hasStoredAuthSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (storageHasSupabaseSession(window.localStorage)) return true;
  } catch {
    // Storage may be restricted in private browsing or sandboxed contexts.
  }
  try {
    if (storageHasSupabaseSession(window.sessionStorage)) return true;
  } catch {
    // Storage may be restricted in private browsing or sandboxed contexts.
  }
  return false;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<{ response: Response; data: Record<string, unknown> }> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const externalSignal = init.signal;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    const parsed: unknown = await response.json().catch(() => ({}));
    const data =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
    return { response, data };
  } catch (error) {
    if (timedOut) {
      throw new Error("Request timed out. Please try again.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}
