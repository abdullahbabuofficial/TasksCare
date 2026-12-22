import { lazy, Suspense, useEffect, useState } from "react";
import { ThemeProvider } from "next-themes";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Toaster } from "./components/ui/sonner";
import { isAdminSubdomain } from "@/lib/siteUrl";
import { isNativeApp } from "@/lib/nativePlatform";
import {
  isPublicMarketingPath,
  safeDecodeURIComponent,
  stripBasePath,
} from "@/lib/siteConfig";
import { normalizeReferralCodeInput } from "@/lib/referralCode";
import { buildFullPath } from "@/lib/spaRouteMeta";

const PublicSite = lazy(() =>
  import("./pages/public/PublicSite").then((m) => ({ default: m.PublicSite })),
);

const AuthenticatedApp = lazy(() =>
  import("./AuthenticatedApp").then((m) => ({ default: m.AuthenticatedApp })),
);

function hasStoredAuthSession(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith("sb-") || !key.endsWith("-auth-token")) continue;
      const raw = localStorage.getItem(key);
      if (raw && raw.includes("access_token")) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Safely captures referral codes from `/ref/<code>` links and rewrites to
 * `/sign-up?ref=<code>`. Malformed percent-encoding or invalid codes are
 * ignored without throwing.
 */
function captureReferralFromUrl(): string {
  const rawPathname = window.location.pathname;
  if (isAdminSubdomain()) return rawPathname;

  const normalized = stripBasePath(rawPathname);
  const match = normalized.match(/^\/ref\/([^/?#]+)$/i);
  if (!match) return rawPathname;

  const decoded = safeDecodeURIComponent(match[1]);
  if (!decoded) return rawPathname;

  const code = normalizeReferralCodeInput(decoded);
  if (!code) return rawPathname;

  if (!hasStoredAuthSession()) {
    try {
      localStorage.setItem("pending_referral_code", code);
    } catch {
      // Storage may be unavailable in private browsing or restricted contexts.
    }
  }

  const target = buildFullPath(`/sign-up?ref=${encodeURIComponent(code)}`);
  window.history.replaceState({}, "", target);
  return window.location.pathname;
}

export default function App() {
  const [pathname, setPathname] = useState(() => captureReferralFromUrl());

  useEffect(() => {
    const onPop = () => setPathname(captureReferralFromUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const normalizedPath = stripBasePath(pathname);
  const isAuthenticatedBlogPath =
    hasStoredAuthSession() &&
    (normalizedPath === "/blogs" || normalizedPath === "/blog");
  const showPublicSite =
    !isAdminSubdomain() &&
    !isNativeApp() &&
    !isAuthenticatedBlogPath &&
    isPublicMarketingPath(pathname);

  return (
    <ThemeProvider attribute="class" defaultTheme="light">
      <ErrorBoundary>
        <Suspense
          fallback={
            <div
              role="status"
              aria-live="polite"
              className="flex min-h-screen supports-[min-height:100dvh]:min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground"
            >
              Loading…
            </div>
          }
        >
          {showPublicSite ? <PublicSite /> : <AuthenticatedApp />}
        </Suspense>
      </ErrorBoundary>
      <Toaster />
    </ThemeProvider>
  );
}
