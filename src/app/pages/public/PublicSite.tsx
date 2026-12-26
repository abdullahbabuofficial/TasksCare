import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type SyntheticEvent,
} from "react";
import { Loader2 } from "lucide-react";
import { SiteHeader } from "../../components/public/SiteHeader";
import { SiteFooter } from "../../components/public/SiteFooter";
import { BlogCardSkeleton, BlogDetailSkeleton } from "../../components/LoadingSkeletons";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import { useSupabaseRemoteData } from "@/lib/supabase/config";
import {
  CANONICAL_SITE_ORIGIN,
  canonicalizePublicPath,
  hasStoredAuthSession,
  isAuthOrAppPath,
  isPublicMarketingPath,
  prefersReducedMotion,
  safeDecodeURIComponent,
  stripBasePath,
} from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { PublicHome } from "./PublicHome";
import { PublicAbout } from "./PublicAbout";
import { PublicContact } from "./PublicContact";
import { PublicTerms } from "./PublicTerms";
import { PublicPrivacy } from "./PublicPrivacy";
import { PublicNotFound } from "./PublicNotFound";

// Blog code-split — it's the heaviest public page (markdown renderer + post list).
const PublicBlog = lazy(() =>
  import("./PublicBlog").then((m) => ({ default: m.PublicBlog })),
);

let authAppPrefetched = false;
function prefetchAuthenticatedApp(): void {
  if (authAppPrefetched) return;
  authAppPrefetched = true;
  void import("../../AuthenticatedApp").catch(() => {
    authAppPrefetched = false;
  });
}

/** Routes the public site can render. */
type PublicRouteKey =
  | "home"
  | "about"
  | "contact"
  | "terms"
  | "privacy"
  | "blog"
  | "not-found";

export interface PublicMetaInput {
  title: string;
  description: string;
  canonicalPath: string;
  ogType?: "website" | "article";
  ogImage?: string;
  publishedTime?: string;
  noindex?: boolean;
  jsonLd?: Record<string, unknown>[];
}

const DEFAULT_OG_IMAGE = `${CANONICAL_SITE_ORIGIN}/og-image.jpg`;
const PUBLIC_LD_SELECTOR = 'script[type="application/ld+json"][data-public-route-ld="true"]';

const ROUTE_META: Record<Exclude<PublicRouteKey, "blog" | "not-found">, PublicMetaInput> = {
  home: {
    title: "TasksCare — Work Smart. Earn More. Grow Without Limits.",
    description:
      "Join TasksCare, a trusted microtask platform where freelancers earn real rewards. Every campaign is escrow-funded with verified payouts across seven withdrawal methods including bKash, Nagad, Rocket, Upay, Bank Transfer, and USDT TRC20/ERC20.",
    canonicalPath: "/",
  },
  about: {
    title: "About TasksCare — Real income for real work",
    description:
      "TasksCare is a microtask marketplace built in Bangladesh. We pay workers fairly, on time, every time, with database-level escrow on every campaign.",
    canonicalPath: "/about",
  },
  contact: {
    title: "Contact TasksCare — We respond within 24 hours",
    description:
      "Get in touch with the TasksCare team. Email info@taskscare.com or use the contact form for a reply within 24 hours.",
    canonicalPath: "/contact",
  },
  terms: {
    title: "Terms of Service — TasksCare",
    description:
      "TasksCare Terms of Service. Account, KYC, escrow payments, prohibited conduct, referral program rules, and account termination.",
    canonicalPath: "/terms",
  },
  privacy: {
    title: "Privacy Policy — TasksCare",
    description:
      "How TasksCare collects, uses, and protects your personal data. We never sell your data. KYC documents are encrypted and used only for verification.",
    canonicalPath: "/privacy",
  },
};

const BLOG_LIST_META: PublicMetaInput = {
  title: "Blog — TasksCare",
  description:
    "How to earn more on TasksCare, withdrawal guides, success stories, escrow explained, and the three-level referral program.",
  canonicalPath: "/blogs",
};

const NOT_FOUND_META_BASE = {
  title: "Page not found — TasksCare",
  description: "The requested page could not be found on TasksCare.",
  noindex: true,
};

const ROUTE_LABELS: Record<Exclude<PublicRouteKey, "blog">, string> = {
  home: "TasksCare home",
  about: "About TasksCare",
  contact: "Contact TasksCare",
  terms: "Terms of Service",
  privacy: "Privacy Policy",
  "not-found": "Page not found",
};

// Tracks the canonical path of the most recently applied metadata so parent
// route effects never clobber article-specific metadata just set by PublicBlog.
let lastAppliedCanonicalPath: string | null = null;

function pathToRouteKey(pathname: string): PublicRouteKey {
  const p = canonicalizePublicPath(pathname);
  if (p === "/") return "home";
  if (p === "/about") return "about";
  if (p === "/contact") return "contact";
  if (p === "/terms") return "terms";
  if (p === "/privacy") return "privacy";
  if (p === "/blogs" || p.startsWith("/blogs/")) return "blog";
  return "not-found";
}

function splitTarget(target: string): { path: string; search: string; hash: string } {
  const hashIndex = target.indexOf("#");
  const rawWithoutHash = hashIndex >= 0 ? target.slice(0, hashIndex) : target;
  const hash = hashIndex >= 0 ? target.slice(hashIndex + 1) : "";
  const queryIndex = rawWithoutHash.indexOf("?");
  const rawPath = queryIndex >= 0 ? rawWithoutHash.slice(0, queryIndex) : rawWithoutHash;
  const search = queryIndex >= 0 ? rawWithoutHash.slice(queryIndex) : "";
  return {
    path: stripBasePath(rawPath || "/"),
    search,
    hash,
  };
}

function resolveOgImageUrl(raw: string | undefined): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_OG_IMAGE;
  if (trimmed.startsWith("/")) {
    return `${CANONICAL_SITE_ORIGIN}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // fall through to default
  }
  return DEFAULT_OG_IMAGE;
}

/** Returns true when the pathname is one the public site owns. */
export function isPublicSitePath(pathname: string): boolean {
  return isPublicMarketingPath(pathname);
}

/**
 * Updates `<title>`, meta description, robots, canonical, OG/Twitter tags,
 * optional article publish time, and route-scoped JSON-LD scripts using
 * `CANONICAL_SITE_ORIGIN` so canonical URLs stay consistent across aliases.
 */
export function applyPublicMeta(meta: PublicMetaInput): void {
  if (typeof document === "undefined") return;
  document.title = meta.title;

  const normalizedPath = meta.canonicalPath.startsWith("/")
    ? meta.canonicalPath
    : `/${meta.canonicalPath}`;
  const canonicalUrl = `${CANONICAL_SITE_ORIGIN}${normalizedPath}`;
  const ogImage = resolveOgImageUrl(meta.ogImage);
  const ogType = meta.ogType ?? "website";
  const robots = meta.noindex ? "noindex" : "index, follow";
  lastAppliedCanonicalPath = normalizedPath.replace(/\/+$/, "") || "/";

  const upsertMeta = (
    selector: string,
    attr: "name" | "property",
    attrValue: string,
    content: string,
  ) => {
    let el = document.head.querySelector<HTMLMetaElement>(selector);
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, attrValue);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  };

  upsertMeta('meta[name="description"]', "name", "description", meta.description);
  upsertMeta('meta[name="robots"]', "name", "robots", robots);
  upsertMeta('meta[property="og:title"]', "property", "og:title", meta.title);
  upsertMeta('meta[property="og:description"]', "property", "og:description", meta.description);
  upsertMeta('meta[property="og:type"]', "property", "og:type", ogType);
  upsertMeta('meta[property="og:url"]', "property", "og:url", canonicalUrl);
  upsertMeta('meta[property="og:image"]', "property", "og:image", ogImage);
  upsertMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
  upsertMeta('meta[name="twitter:title"]', "name", "twitter:title", meta.title);
  upsertMeta('meta[name="twitter:description"]', "name", "twitter:description", meta.description);
  upsertMeta('meta[name="twitter:image"]', "name", "twitter:image", ogImage);

  const publishedTimeSelector = 'meta[property="article:published_time"]';
  if (meta.publishedTime) {
    upsertMeta(
      publishedTimeSelector,
      "property",
      "article:published_time",
      meta.publishedTime,
    );
  } else {
    document.head.querySelector(publishedTimeSelector)?.remove();
  }

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.setAttribute("rel", "canonical");
    document.head.appendChild(canonical);
  }
  canonical.setAttribute("href", canonicalUrl);

  // Replace route-scoped JSON-LD blocks so stale structured data never leaks across routes.
  document.head.querySelectorAll(PUBLIC_LD_SELECTOR).forEach((node) => node.remove());
  if (meta.jsonLd && meta.jsonLd.length > 0) {
    for (const entry of meta.jsonLd) {
      const script = document.createElement("script");
      script.type = "application/ld+json";
      script.setAttribute("data-public-route-ld", "true");
      script.textContent = JSON.stringify(entry).replace(/</g, "\\u003c");
      document.head.appendChild(script);
    }
  }
}

const PublicNavigateContext = createContext<((target: string) => void) | null>(null);

function defaultPublicNavigate(target: string): void {
  if (typeof window === "undefined") return;
  const { path, search, hash } = splitTarget(target);
  const canonicalPath = canonicalizePublicPath(path);
  const fullUrl = `${buildFullPath(`${canonicalPath}${search}`)}${hash ? `#${hash}` : ""}`;
  window.history.pushState(window.history.state, "", fullUrl);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/**
 * Returns the public-site SPA navigation function from context, falling back to
 * `history.pushState` + `popstate` dispatch when called outside `PublicSite`.
 */
export function usePublicNavigate(): (target: string) => void {
  const ctx = useContext(PublicNavigateContext);
  return ctx ?? defaultPublicNavigate;
}

function BlogRouteSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading blog…</span>
      {/* Matches PostList full-bleed hero banner */}
      <section
        aria-hidden="true"
        className="border-b border-border/60 bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06]"
      >
        <div className="mx-auto flex max-w-4xl flex-col items-center px-4 py-12 text-center sm:px-6 sm:py-16">
          <div className="h-6 w-16 animate-pulse rounded-full bg-muted" />
          <div className="mt-4 h-9 w-56 animate-pulse rounded-md bg-muted sm:h-11 sm:w-72" />
          <div className="mt-4 h-5 w-full max-w-lg animate-pulse rounded-md bg-muted" />
          <div className="mt-6 h-11 w-full max-w-md animate-pulse rounded-xl bg-card/80 ring-1 ring-border/60" />
        </div>
      </section>

      {/* Matches PostList results grid + bottom newsletter card */}
      <div className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
        <div className="space-y-4">
          <div className="min-h-5" aria-hidden="true" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <BlogCardSkeleton key={index} />
            ))}
          </div>
        </div>
        <div
          aria-hidden="true"
          className="h-44 w-full animate-pulse rounded-2xl border border-primary/20 bg-primary/[0.04] sm:h-28"
        />
      </div>
    </div>
  );
}

function BlogDetailRouteSkeleton() {
  return (
    <div
      className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">Loading article…</span>
      <BlogDetailSkeleton />
    </div>
  );
}

/**
 * `PublicSite` owns SPA routing for every public marketing path. It bypasses
 * `AppProvider` (saving the entire authenticated bundle) and exposes a single
 * `onNavigate` helper (and `usePublicNavigate` context) for client-side
 * navigation between public routes. Auth/app paths push history and dispatch
 * `popstate` so `App` swaps cleanly into `AuthenticatedApp` without a full
 * document reload.
 */
export function PublicSite() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== "undefined" ? canonicalizePublicPath(window.location.pathname) : "/",
  );
  const [redirecting, setRedirecting] = useState(() => {
    if (!useSupabaseRemoteData || typeof window === "undefined") return false;
    return canonicalizePublicPath(window.location.pathname) === "/" && hasStoredAuthSession();
  });
  const [routeAnnouncement, setRouteAnnouncement] = useState("");
  const mainRef = useRef<HTMLElement | null>(null);
  const hasMountedRef = useRef(false);
  const prevPathRef = useRef(pathname);
  const hashFrameRef = useRef<number | null>(null);

  const scrollToHash = useCallback((rawHash: string) => {
    const id = safeDecodeURIComponent(rawHash.replace(/^#/, ""));
    if (!id) return;
    if (hashFrameRef.current !== null) {
      window.cancelAnimationFrame(hashFrameRef.current);
    }
    hashFrameRef.current = window.requestAnimationFrame(() => {
      hashFrameRef.current = null;
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (hashFrameRef.current !== null) {
        window.cancelAnimationFrame(hashFrameRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onPop = () => setPathname(canonicalizePublicPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Logged-in users hitting `/` should land on their dashboard, not the
  // marketing homepage. Checking for an auth token key synchronously avoids
  // flashing the homepage before `getSession()` resolves.
  useEffect(() => {
    if (!useSupabaseRemoteData || pathname !== "/") {
      setRedirecting(false);
      return;
    }

    let cancelled = false;
    if (hasStoredAuthSession()) {
      setRedirecting(true);
      prefetchAuthenticatedApp();
    }

    void (async () => {
      try {
        const sb = getSupabaseBrowserClient();
        const { data } = await sb.auth.getSession();
        if (cancelled) return;
        if (data.session?.user) {
          setRedirecting(true);
          // Hand control back to the auth/app flow without a full document reload.
          window.history.replaceState(window.history.state, "", buildFullPath("/sign-in"));
          window.dispatchEvent(new PopStateEvent("popstate"));
          return;
        }
        setRedirecting(false);
      } catch {
        if (!cancelled) {
          setRedirecting(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const routeKey = pathToRouteKey(pathname);
  const signedIn = hasStoredAuthSession();

  // Refresh meta on every route change. Article detail meta is set by PublicBlog
  // once it resolves the post; skip clobbering if it already applied meta for this path.
  useEffect(() => {
    if (routeKey === "blog") {
      if (pathname === "/blogs") {
        applyPublicMeta(BLOG_LIST_META);
      } else if (lastAppliedCanonicalPath !== pathname) {
        applyPublicMeta({ ...BLOG_LIST_META, canonicalPath: pathname });
      }
      return;
    }
    if (routeKey === "not-found") {
      applyPublicMeta({ ...NOT_FOUND_META_BASE, canonicalPath: pathname });
      return;
    }
    applyPublicMeta(ROUTE_META[routeKey]);
  }, [routeKey, pathname]);

  // Announce route transitions and move focus to main content (skip initial mount).
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      prevPathRef.current = pathname;
      return;
    }
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    const label =
      routeKey === "blog"
        ? pathname === "/blogs"
          ? "Blog"
          : "Blog article"
        : ROUTE_LABELS[routeKey];
    setRouteAnnouncement(`Navigated to ${label}`);
    mainRef.current?.focus({ preventScroll: true });
  }, [pathname, routeKey]);

  // Scroll to URL hash sections on any route once mounted (e.g. /#faq, /terms#escrow-and-payments).
  useEffect(() => {
    if (!window.location.hash) return;
    scrollToHash(window.location.hash);
  }, [routeKey, pathname, scrollToHash]);

  const handleAuthIntent = useCallback((event: SyntheticEvent<HTMLDivElement>) => {
    if (authAppPrefetched) return;
    const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>("a[href]");
    if (!anchor) return;
    try {
      const url = new URL(anchor.href, window.location.origin);
      if (url.origin === window.location.origin && isAuthOrAppPath(url.pathname)) {
        prefetchAuthenticatedApp();
      }
    } catch {
      // Ignore malformed hrefs.
    }
  }, []);

  const navigate = useCallback(
    (target: string) => {
      const { path, search, hash } = splitTarget(target);
      const canonicalPath = canonicalizePublicPath(path);
      const fullUrl = `${buildFullPath(`${canonicalPath}${search}`)}${hash ? `#${hash}` : ""}`;

      if (isAuthOrAppPath(canonicalPath)) {
        prefetchAuthenticatedApp();
        window.history.pushState(window.history.state, "", fullUrl);
        window.dispatchEvent(new PopStateEvent("popstate"));
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        return;
      }

      const currentSearch = window.location.search;
      if (canonicalPath === pathname && search === currentSearch) {
        if (hash) {
          const nextHash = `#${hash}`;
          if (window.location.hash !== nextHash) {
            window.history.pushState(window.history.state, "", fullUrl);
          }
          scrollToHash(nextHash);
        } else {
          window.scrollTo({
            top: 0,
            behavior: prefersReducedMotion() ? "auto" : "smooth",
          });
        }
        return;
      }

      window.history.pushState(window.history.state, "", fullUrl);
      setPathname(canonicalPath);

      if (!hash) {
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      }
    },
    [pathname, scrollToHash],
  );

  if (redirecting) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-screen supports-[min-height:100dvh]:min-h-dvh items-center justify-center text-sm text-muted-foreground"
      >
        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        Redirecting…
      </div>
    );
  }

  return (
    <PublicNavigateContext.Provider value={navigate}>
      <div
        className="flex min-h-screen supports-[min-height:100dvh]:min-h-dvh flex-col"
        onPointerOver={handleAuthIntent}
        onFocusCapture={handleAuthIntent}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2.5 focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
        >
          Skip to main content
        </a>
        <div role="status" aria-live="polite" className="sr-only">
          {routeAnnouncement}
        </div>
        <SiteHeader currentPath={pathname} onNavigate={navigate} isSignedIn={signedIn} />
        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] outline-none"
        >
          {routeKey === "home" && <PublicHome onNavigate={navigate} />}
          {routeKey === "about" && <PublicAbout onNavigate={navigate} />}
          {routeKey === "contact" && <PublicContact onNavigate={navigate} />}
          {routeKey === "terms" && <PublicTerms onNavigate={navigate} />}
          {routeKey === "privacy" && <PublicPrivacy onNavigate={navigate} />}
          {routeKey === "not-found" && (
            <PublicNotFound onNavigate={navigate} requestedPath={pathname} />
          )}
          {routeKey === "blog" && (
            <Suspense
              fallback={
                pathname === "/blogs" ? <BlogRouteSkeleton /> : <BlogDetailRouteSkeleton />
              }
            >
              <PublicBlog pathname={pathname} />
            </Suspense>
          )}
        </main>
        <SiteFooter onNavigate={navigate} />
      </div>
    </PublicNavigateContext.Provider>
  );
}
