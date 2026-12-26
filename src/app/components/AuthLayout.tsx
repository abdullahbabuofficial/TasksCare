import { type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Sparkles, ShieldCheck, Coins, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { isAdminSubdomain } from "@/lib/siteUrl";
import { isNativeApp } from "@/lib/nativePlatform";
import { BrandLogo } from "./BrandLogo";
import { ThemeToggleButton } from "./ThemeToggleButton";
import { AuthFooter, navigateToPublicPath } from "./AuthCardShell";

interface AuthLayoutProps {
  /** Form/content rendered on the right (or below on mobile). */
  children: ReactNode;
  /** Big eyebrow line above the hero headline ("Welcome back", "Create account", etc.). */
  eyebrow?: string;
  /** Hero headline shown on the image side. */
  heroTitle?: string;
  /** Sub-line under the hero headline. */
  heroSubtitle?: string;
  /** Optional override of the bottom feature bullets. */
  features?: { icon: typeof Sparkles; label: string }[];
}

const DEFAULT_FEATURES = [
  { icon: Coins,       label: "Get paid the moment your task is reviewed — straight to your wallet." },
  { icon: ShieldCheck, label: "Every campaign is escrow-funded so approved work is paid reliably." },
  { icon: Smartphone,  label: "Optimized for the phone in your hand. Earn from anywhere." },
];

/**
 * Shared shell for the primary auth pages (Login, Register).
 *
 * Desktop ≥ lg: split layout — sticky full-viewport hero on the left,
 *   scrollable form column + semantic footer on the right.
 * Mobile < lg: hero condenses into a compact brand strip at the top so the
 *   primary action remains visible above the fold; form sits below in a
 *   single-column flow that respects iOS/Android safe-area insets.
 */
export function AuthLayout({
  children,
  eyebrow = "TasksCare",
  heroTitle = "Earn from anywhere.",
  heroSubtitle = "Complete real microtasks from trusted brands and get paid into your wallet within minutes.",
  features = DEFAULT_FEATURES,
}: AuthLayoutProps) {
  const shouldReduceMotion = useReducedMotion();
  const showPublicHomeLink = !isAdminSubdomain() && !isNativeApp();

  return (
    <div className="min-h-screen bg-background supports-[min-height:100dvh]:min-h-dvh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-[3px] focus:ring-ring/50"
      >
        Skip to main content
      </a>

      <div className="relative grid min-h-screen grid-cols-1 grid-rows-[auto_1fr] supports-[min-height:100dvh]:min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:grid-rows-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* ── Hero panel (sticky left on desktop, compact strip on mobile) ─── */}
        <aside
          aria-label="TasksCare highlights"
          className={cn(
            "relative isolate flex min-h-0 flex-col gap-3.5 overflow-hidden bg-[var(--brand-hero-start,#071229)] text-white lg:sticky lg:top-0 lg:h-screen lg:supports-[height:100dvh]:h-dvh lg:gap-6 lg:justify-between",
            "pb-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))]",
            "sm:pb-5 sm:pt-[max(1.25rem,env(safe-area-inset-top,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))]",
            "[@media(max-height:500px)]:pb-3 [@media(max-height:500px)]:pt-[max(0.75rem,env(safe-area-inset-top,0px))]",
            "lg:pb-10 lg:pt-[max(2.5rem,env(safe-area-inset-top,0px))] lg:pl-[max(3rem,env(safe-area-inset-left,0px))] lg:pr-12 xl:pb-14 xl:pt-[max(3.5rem,env(safe-area-inset-top,0px))] xl:pl-[max(3.5rem,env(safe-area-inset-left,0px))] xl:pr-14",
          )}
        >
          {/* Avoid downloading the desktop hero photo on mobile (< lg) with zero JS forks. */}
          <picture className="pointer-events-none absolute inset-0 -z-20 hidden lg:block">
            <source
              media="(max-width: 1023px)"
              srcSet="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
            />
            <source srcSet="/auth-hero.webp" type="image/webp" />
            <img
              src="/auth-hero.jpg"
              alt=""
              aria-hidden="true"
              width={1200}
              height={800}
              decoding="async"
              className="h-full w-full object-cover object-right"
            />
          </picture>

          {/* Layered gradient overlay so headline copy clears AA contrast on every viewport. */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 -z-10",
              "bg-gradient-to-b from-[var(--brand-hero-start,#071229)]/95 via-[var(--brand-hero-mid,#0c2357)]/88 to-[var(--brand-hero-end,#0044ad)]/65",
              "lg:bg-gradient-to-r lg:from-[var(--brand-hero-start,#071229)]/98 lg:via-[var(--brand-hero-start,#071229)]/88 lg:via-58% lg:to-[var(--brand-hero-end,#0044ad)]/40",
            )}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 hidden bg-gradient-to-t from-[var(--brand-hero-start,#071229)]/85 via-transparent to-transparent lg:block"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(120%_80%_at_15%_30%,rgba(37,99,235,0.38)_0%,transparent_60%)]"
          />

          {/* Brand + mobile theme toggle */}
          <div className="flex items-center justify-between gap-3">
            {showPublicHomeLink ? (
              <a
                href={buildFullPath("/")}
                aria-label="TasksCare home"
                onClick={(e) => navigateToPublicPath(e, "/")}
                className="-ml-1 inline-flex min-h-11 items-center rounded-lg px-1 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-white/60 [@media(pointer:fine)]:min-h-9"
              >
                <BrandLogo
                  size="md"
                  tone="on-dark"
                  aria-hidden="true"
                  imageClassName="lg:size-11"
                  wordmarkClassName="lg:text-[26px]"
                />
              </a>
            ) : (
              <BrandLogo
                size="md"
                tone="on-dark"
                imageClassName="lg:size-11"
                wordmarkClassName="lg:text-[26px]"
              />
            )}

            <div className="lg:hidden">
              <ThemeToggleButton surface="hero" />
            </div>
          </div>

          {/* Hero copy — rendered at full opacity immediately for instant high-contrast LCP */}
          <div className="my-0.5 max-w-md [@media(max-height:500px)]:hidden lg:my-0 lg:block lg:max-w-[400px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/90">
              {eyebrow}
            </p>
            <p className="mt-1.5 font-display text-xl font-bold leading-tight tracking-tight text-white lg:mt-2 lg:text-4xl lg:leading-[1.08]">
              {heroTitle}
            </p>
            <p className="mt-3 hidden max-w-md text-base leading-relaxed text-white/90 lg:block lg:max-w-[400px]">
              {heroSubtitle}
            </p>
          </div>

          {/* Feature bullets — visible on desktop split layout */}
          <motion.ul
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.25 }}
            className="hidden space-y-2.5 text-sm lg:block lg:max-w-[400px] xl:space-y-3"
          >
            {features.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-start gap-3 rounded-xl bg-[var(--brand-hero-bg,#071229)]/55 p-3 ring-1 ring-white/15 backdrop-blur-md"
              >
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/20">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="leading-snug text-white/95">{label}</span>
              </li>
            ))}
          </motion.ul>
        </aside>

        {/* ── Form column (right on desktop, bottom on mobile) ──────────────── */}
        <div
          className={cn(
            "relative flex min-h-0 flex-col",
            "pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pt-4 pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))]",
            "sm:pb-[max(2rem,env(safe-area-inset-bottom,0px))] sm:pt-6 sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))]",
            "lg:pb-8 lg:pl-12 lg:pr-[max(2.5rem,env(safe-area-inset-right,0px))] lg:pt-6 xl:pr-[max(3rem,env(safe-area-inset-right,0px))]",
          )}
        >
          {/* Desktop theme toggle sits in dedicated top utility bar so it never crowds tall forms */}
          <div className="hidden shrink-0 justify-end pb-2 lg:flex">
            <ThemeToggleButton variant="outline" className="bg-card/80 backdrop-blur" />
          </div>

          <main
            id="main-content"
            tabIndex={-1}
            className="my-auto flex w-full flex-col justify-center py-1 focus:outline-none lg:py-4"
          >
            <div className="mx-auto w-full max-w-md sm:rounded-2xl sm:border sm:border-border/80 sm:bg-card sm:p-8 sm:shadow-sm lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
              {children}
            </div>
          </main>

          <AuthFooter className="mt-6 max-w-md shrink-0 lg:mt-8" />
        </div>
      </div>
    </div>
  );
}
