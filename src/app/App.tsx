import { lazy, Suspense, useEffect, useState } from "react";
import { ThemeProvider } from "next-themes";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Toaster } from "./components/ui/sonner";
import { isAdminSubdomain } from "@/lib/siteUrl";
import { isNativeApp } from "@/lib/nativePlatform";
import {
  canonicalizePublicPath,
  hasStoredAuthSession,
  isAuthOrAppPath,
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

/**
 * Normalizes incoming public URLs before rendering:
 * - Canonicalizes `/blog` and `/blog/*` to `/blogs` and `/blogs/*`.
 * - Captures valid `/ref/<code>` referral links and rewrites to `/sign-up?ref=<code>`.
 * - Rewrites invalid `/ref/<bad>` links to `/sign-up?invalid_ref=1` so the
 *   sign-up flow can show a gentle non-blocking notice instead of a 404.
 */
function normalizeIncomingUrl(): string {
  const rawPathname = window.location.pathname;
  if (isAdminSubdomain()) return rawPathname;

  const normalized = stripBasePath(rawPathname);

  const canonical = canonicalizePublicPath(normalized);
  if (canonical !== normalized) {
    const target = `${buildFullPath(canonical)}${window.location.search}${window.location.hash}`;
    window.history.replaceState(window.history.state, "", target);
    return window.location.pathname;
  }

  const refMatch = normalized.match(/^\/ref\/([^/?#]+)$/i);
  if (!refMatch) return rawPathname;

  const decoded = safeDecodeURIComponent(refMatch[1]);
  const code = decoded ? normalizeReferralCodeInput(decoded) : null;

  if (!code) {
    const target = buildFullPath("/sign-up?invalid_ref=1");
    window.history.replaceState({}, "", target);
    return window.location.pathname;
  }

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
  const [pathname, setPathname] = useState(() => normalizeIncomingUrl());

  useEffect(() => {
    const onPop = () => setPathname(normalizeIncomingUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const normalizedPath = stripBasePath(pathname);
  const signedIn = hasStoredAuthSession();
  const isAuthenticatedBlogPath =
    signedIn &&
    (normalizedPath === "/blogs" || normalizedPath === "/blog");
  const showPublicSite =
    !isAdminSubdomain() &&
    !isNativeApp() &&
    !isAuthenticatedBlogPath &&
    (isPublicMarketingPath(pathname) || (!signedIn && !isAuthOrAppPath(pathname)));

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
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
