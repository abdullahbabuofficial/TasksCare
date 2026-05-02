import { lazy, Suspense, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { SiteHeader } from "../../components/public/SiteHeader";
import { SiteFooter } from "../../components/public/SiteFooter";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import { useSupabaseRemoteData } from "@/lib/supabase/config";
import { PublicHome } from "./PublicHome";
import { PublicAbout } from "./PublicAbout";
import { PublicContact } from "./PublicContact";
import { PublicTerms } from "./PublicTerms";
import { PublicPrivacy } from "./PublicPrivacy";

// Blog code-split — it's the heaviest public page (markdown renderer + post list).
const PublicBlog = lazy(() =>
  import("./PublicBlog").then((m) => ({ default: m.PublicBlog })),
);

/** Routes the public site can render. */
type PublicRouteKey = "home" | "about" | "contact" | "terms" | "privacy" | "blog";

interface RouteMeta {
  key: PublicRouteKey;
  title: string;
  description: string;
  /** Canonical absolute path (without origin). */
  canonical: string;
}

const HOME_META: RouteMeta = {
  key: "home",
  title: "TasksCare — Work Smart. Earn More. Grow Without Limits.",
  description:
    "Join TasksCare, a trusted microtask platform where freelancers earn real rewards. Every campaign is escrow-funded, payouts are instant, and seven withdrawal methods are supported including bKash, Nagad, USDT TRC20 and ERC20.",
  canonical: "/",
};

const ROUTE_META: Record<Exclude<PublicRouteKey, "blog">, RouteMeta> = {
  home: HOME_META,
  about: {
    key: "about",
    title: "About TasksCare — Real income for real work",
    description:
      "TasksCare is a microtask marketplace built in Bangladesh. We pay workers fairly, on time, every time, with database-level escrow on every campaign.",
    canonical: "/about",
  },
  contact: {
    key: "contact",
    title: "Contact TasksCare — We respond within 24 hours",
    description:
      "Get in touch with the TasksCare team. Email hello@taskscare.app, message us on WhatsApp, or use the contact form for a guaranteed reply within 24 business hours.",
    canonical: "/contact",
  },
  terms: {
    key: "terms",
    title: "Terms of Service — TasksCare",
    description:
      "TasksCare Terms of Service. Account, KYC, escrow payments, prohibited conduct, referral program rules, and account termination.",
    canonical: "/terms",
  },
  privacy: {
    key: "privacy",
    title: "Privacy Policy — TasksCare",
    description:
      "How TasksCare collects, uses, and protects your personal data. We never sell your data. KYC documents are encrypted and used only for verification.",
    canonical: "/privacy",
  },
};

const BLOG_LIST_META: RouteMeta = {
  key: "blog",
  title: "Blog — TasksCare",
  description:
    "How to earn more on TasksCare, withdrawal guides, success stories, escrow explained, and the three-level referral program.",
  canonical: "/blogs",
};

function pathToRouteKey(pathname: string): PublicRouteKey {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (p === "/") return "home";
  if (p === "/about") return "about";
  if (p === "/contact") return "contact";
  if (p === "/terms") return "terms";
  if (p === "/privacy") return "privacy";
  if (p === "/blogs" || p.startsWith("/blogs/")) return "blog";
  return "home";
}

/** Returns true when the pathname is one the public site owns. */
export function isPublicSitePath(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, "") || "/";
  return (
    p === "/" ||
    p === "/about" ||
    p === "/contact" ||
    p === "/terms" ||
    p === "/privacy" ||
    p === "/blogs" ||
    p.startsWith("/blogs/")
  );
}

/**
 * Updates `<title>`, meta description, canonical, and OG/Twitter meta for the
 * current public route. We mutate the head directly because the public branch
 * does not run inside `AppProvider`/`useSpaRoute`.
 */
function applyPublicMeta(meta: RouteMeta) {
  if (typeof document === "undefined") return;
  document.title = meta.title;

  const upsertMeta = (selector: string, attr: "name" | "property", attrValue: string, content: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(selector);
    if (!el) {
      el = document.createElement("meta");
      el.setAttribute(attr, attrValue);
      document.head.appendChild(el);
    }
    el.setAttribute("content", content);
  };

  upsertMeta('meta[name="description"]', "name", "description", meta.description);
  upsertMeta('meta[property="og:title"]', "property", "og:title", meta.title);
  upsertMeta('meta[property="og:description"]', "property", "og:description", meta.description);
  upsertMeta('meta[property="og:type"]', "property", "og:type", "website");
  upsertMeta(
    'meta[property="og:url"]',
    "property",
    "og:url",
    `${window.location.origin}${meta.canonical}`,
  );
  upsertMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
  upsertMeta('meta[name="twitter:title"]', "name", "twitter:title", meta.title);
  upsertMeta('meta[name="twitter:description"]', "name", "twitter:description", meta.description);

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.setAttribute("rel", "canonical");
    document.head.appendChild(canonical);
  }
  canonical.setAttribute("href", `${window.location.origin}${meta.canonical}`);
}

/**
 * `PublicSite` owns SPA routing for every public marketing path. It bypasses
 * `AppProvider` (saving the entire authenticated bundle) and exposes a single
 * `onNavigate` helper to its children for client-side navigation between
 * public routes. Auth links (`/sign-in`, `/sign-up`) trigger a real navigation
 * because they live outside this branch.
 */
export function PublicSite() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Logged-in users hitting `/` should land on their dashboard, not the
  // marketing homepage. Other public paths stay accessible to everyone (a
  // signed-in user reading the blog or terms is normal).
  useEffect(() => {
    if (!useSupabaseRemoteData) return;
    const normalised = pathname.replace(/\/+$/, "") || "/";
    if (normalised !== "/") return;

    let cancelled = false;
    void (async () => {
      try {
        const sb = getSupabaseBrowserClient();
        const { data } = await sb.auth.getSession();
        if (cancelled) return;
        if (data.session?.user) {
          setRedirecting(true);
          // Hand control back to the auth/app flow which already knows how to
          // resolve the user's role-scoped dashboard path.
          window.location.replace("/sign-in");
        }
      } catch {
        // ignore — fall through to the public homepage
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const routeKey = pathToRouteKey(pathname);

  // Refresh meta on every route change. Blog detail meta is updated by
  // PublicBlog itself once it knows which post is current.
  useEffect(() => {
    if (routeKey === "blog") {
      applyPublicMeta(BLOG_LIST_META);
    } else {
      applyPublicMeta(ROUTE_META[routeKey]);
    }
  }, [routeKey, pathname]);

  const navigate = (target: string) => {
    if (target === pathname) return;
    window.history.pushState(window.history.state, "", target);
    setPathname(target);
    // Scroll to top on every SPA navigation (modern routers do this by default).
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  };

  if (redirecting) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" />
        Redirecting…
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader currentPath={pathname} onNavigate={navigate} />
      <main className="flex-1">
        {routeKey === "home" && <PublicHome onNavigate={navigate} />}
        {routeKey === "about" && <PublicAbout onNavigate={navigate} />}
        {routeKey === "contact" && <PublicContact />}
        {routeKey === "terms" && <PublicTerms />}
        {routeKey === "privacy" && <PublicPrivacy />}
        {routeKey === "blog" && (
          <Suspense
            fallback={
              <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
                <Loader2 className="mr-2 size-4 animate-spin" />
                Loading blog…
              </div>
            }
          >
            <PublicBlog />
          </Suspense>
        )}
      </main>
      <SiteFooter onNavigate={navigate} />
    </div>
  );
}
