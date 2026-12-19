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

export function isPublicMarketingPath(pathname: string): boolean {
  const stripped = stripBasePath(pathname);
  return PUBLIC_MARKETING_PATHS.has(stripped) || stripped.startsWith("/blogs/");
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
