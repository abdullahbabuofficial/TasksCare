import { type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Sparkles, ShieldCheck, Coins, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./BrandLogo";
import { ThemeToggleButton } from "./ThemeToggleButton";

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
  { icon: ShieldCheck, label: "Every campaign is escrow-funded, so payouts are guaranteed." },
  { icon: Smartphone,  label: "Optimised for the phone in your hand. Earn from anywhere." },
];

/**
 * Shared shell for the auth flow (Login, Register, Forgot Password, etc.).
 *
 * Desktop ≥ lg: split layout — hero image with gradient overlay on the left,
 *   form card on the right. Both panels fill the viewport edge-to-edge up to
 *   a comfortable ultra-wide container width.
 * Mobile < lg: hero condenses into a compact brand strip at the top so the
 *   primary form input remains visible above the fold; form sits below in a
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

  return (
    <div className="min-h-screen bg-background supports-[height:100dvh]:min-h-dvh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-[3px] focus:ring-ring/50"
      >
        Skip to main content
      </a>

      <div className="relative mx-auto grid min-h-screen max-w-[1600px] grid-cols-1 supports-[height:100dvh]:min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* ── Hero panel (left on desktop, compact strip on mobile) ────────── */}
        <aside
          className={cn(
            "relative isolate flex min-h-0 flex-col justify-between overflow-hidden bg-[#071229] text-white",
            "lg:min-h-screen lg:supports-[height:100dvh]:min-h-dvh",
            "pb-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))]",
            "[@media(max-height:500px)]:pb-3 [@media(max-height:500px)]:pt-[max(0.75rem,env(safe-area-inset-top,0px))]",
            "sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))]",
            "lg:pb-14 lg:pt-[max(3.5rem,env(safe-area-inset-top,0px))] lg:pl-[max(3.5rem,env(safe-area-inset-left,0px))] lg:pr-14",
          )}
        >
          {/* Avoid downloading the desktop hero photo on mobile (< lg) with zero JS forks. */}
          <picture className="pointer-events-none contents">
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
              className="pointer-events-none absolute inset-0 -z-20 hidden h-full w-full object-cover object-right lg:block"
            />
          </picture>

          {/* Layered gradient overlay so headline copy clears AA contrast on every viewport. */}
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 -z-10",
              "bg-gradient-to-b from-[#071229]/95 via-[#0c2357]/88 to-[#0044ad]/65",
              "lg:bg-gradient-to-r lg:from-[#071229]/95 lg:via-[#0c2357]/82 lg:to-[#0044ad]/35",
            )}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(120%_80%_at_15%_30%,rgba(37,99,235,0.38)_0%,transparent_60%)]"
          />

          {/* Brand */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex items-center pr-16 lg:pr-0"
          >
            <BrandLogo
              size="md"
              tone="on-dark"
              imageClassName="lg:size-11"
              wordmarkClassName="lg:text-[26px]"
            />
          </motion.div>

          {/* Hero copy */}
          <div className="my-3 max-w-md [@media(max-height:500px)]:hidden lg:my-0 lg:block">
            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.05 }}
              className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/90"
            >
              {eyebrow}
            </motion.p>
            <motion.h1
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="mt-1.5 text-xl font-bold leading-tight tracking-tight lg:mt-2 lg:text-4xl lg:leading-[1.08]"
            >
              {heroTitle}
            </motion.h1>
            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="mt-3 hidden max-w-md text-base leading-relaxed text-white/90 lg:block"
            >
              {heroSubtitle}
            </motion.p>
          </div>

          {/* Feature bullets — visible on desktop split layout */}
          <motion.ul
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.25 }}
            className="hidden space-y-3 text-sm lg:block lg:max-w-md"
          >
            {features.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-start gap-3 rounded-xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur-sm"
              >
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/20">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="leading-snug text-white/95">{label}</span>
              </li>
            ))}
          </motion.ul>
        </aside>

        {/* Theme toggle overlays the mobile hero corner to save vertical height on 320×568 screens */}
        <div className="pointer-events-none absolute right-[max(1rem,env(safe-area-inset-right,0px))] top-[max(1rem,env(safe-area-inset-top,0px))] z-20 sm:right-[max(1.5rem,env(safe-area-inset-right,0px))] sm:top-[max(1.5rem,env(safe-area-inset-top,0px))] lg:right-6 lg:top-6">
          <ThemeToggleButton
            variant="outline"
            className="pointer-events-auto border-white/25 bg-white/10 text-white backdrop-blur hover:bg-white/20 hover:text-white focus-visible:ring-white/60 dark:border-white/25 dark:bg-white/10 dark:text-white dark:hover:bg-white/20 dark:hover:text-white lg:border-border lg:bg-card/80 lg:text-foreground lg:hover:bg-muted lg:hover:text-foreground lg:focus-visible:ring-ring/50 dark:lg:border-input dark:lg:bg-input/30 dark:lg:text-foreground dark:lg:hover:bg-input/50 dark:lg:hover:text-foreground"
          />
        </div>

        {/* ── Form panel (right on desktop, bottom on mobile) ──────────────── */}
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            "relative flex flex-col justify-center focus:outline-none",
            "pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pt-4 pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))]",
            "sm:pb-[max(2rem,env(safe-area-inset-bottom,0px))] sm:pt-6 sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))]",
            "lg:py-14 lg:pl-12 lg:pr-[max(3rem,env(safe-area-inset-right,0px))]",
          )}
        >
          <div className="mx-auto w-full max-w-md">
            {children}
          </div>
          <p className="mx-auto mt-8 max-w-md text-center text-xs text-muted-foreground">
            © {new Date().getFullYear()} TasksCare. All rights reserved.
          </p>
        </main>
      </div>
    </div>
  );
}
