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
            "relative isolate flex min-h-0 flex-col justify-between overflow-hidden bg-violet-950 text-white",
            "lg:min-h-screen lg:supports-[height:100dvh]:min-h-dvh",
            "pb-5 pt-[max(1.25rem,env(safe-area-inset-top,0px))] pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))]",
            "sm:pb-8 sm:pt-[max(2rem,env(safe-area-inset-top,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))]",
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
              "bg-gradient-to-b from-violet-950/92 via-violet-950/78 to-violet-900/35",
              "lg:bg-gradient-to-r lg:from-violet-950/92 lg:via-violet-950/78 lg:to-violet-900/35",
            )}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(120%_80%_at_15%_30%,rgba(124,58,237,0.4)_0%,transparent_60%)]"
          />

          {/* Brand */}
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex items-center"
          >
            <BrandLogo
              size="md"
              loading="eager"
              className="lg:rounded-lg lg:px-2.5 lg:py-1.5"
              imageClassName="lg:h-11 lg:max-w-[208px]"
            />
          </motion.div>

          {/* Hero copy */}
          <div className="my-3 max-w-md sm:my-6 lg:my-0">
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
              className="mt-1.5 text-xl font-bold leading-tight tracking-tight sm:mt-2 sm:text-3xl lg:text-4xl lg:leading-[1.08]"
            >
              {heroTitle}
            </motion.h1>
            <motion.p
              initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 }}
              className="mt-3 hidden max-w-md text-sm leading-relaxed text-white/90 sm:block sm:text-base"
            >
              {heroSubtitle}
            </motion.p>
          </div>

          {/* Feature bullets — visible from tablet upwards */}
          <motion.ul
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.25 }}
            className="hidden space-y-3 text-sm sm:block lg:max-w-md"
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

        {/* ── Form panel (right on desktop, bottom on mobile) ──────────────── */}
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            "relative flex flex-col justify-center focus:outline-none",
            "pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pt-3 pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))]",
            "sm:pb-[max(2rem,env(safe-area-inset-bottom,0px))] sm:pt-6 sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))]",
            "lg:py-14 lg:pl-12 lg:pr-[max(3rem,env(safe-area-inset-right,0px))]",
          )}
        >
          <div className="mb-3 flex justify-end lg:absolute lg:right-6 lg:top-6 lg:mb-0">
            <ThemeToggleButton variant="outline" className="bg-card/80 backdrop-blur" />
          </div>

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
