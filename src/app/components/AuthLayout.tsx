import { type ReactNode } from "react";
import { motion } from "motion/react";
import { Sparkles, ShieldCheck, Coins, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";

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
  { icon: Coins,        label: "Get paid the moment your task is reviewed — straight to your wallet." },
  { icon: ShieldCheck,  label: "Every campaign is escrow-funded, so payouts are guaranteed." },
  { icon: Smartphone,   label: "Optimised for the phone in your hand. Earn from anywhere." },
];

/**
 * Shared shell for the auth flow (Login, Register, Forgot Password, etc.).
 *
 * Desktop ≥ md: split layout — hero image with gradient overlay on the left,
 *   form card on the right. Both panels fill the viewport edge-to-edge.
 * Mobile < md: hero condenses into a brand strip at the top with a soft
 *   gradient backdrop; form sits below in a single-column flow that respects
 *   the safe-area insets so iOS home-indicator and notch are handled.
 */
export function AuthLayout({
  children,
  eyebrow = "TasksCare",
  heroTitle = "Earn from anywhere.",
  heroSubtitle = "Complete real microtasks from trusted brands and get paid into your wallet within minutes.",
  features = DEFAULT_FEATURES,
}: AuthLayoutProps) {
  return (
    <div className="relative grid min-h-[100dvh] grid-cols-1 bg-background lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      {/* ── Hero panel (left on desktop, top on mobile) ─────────────────────── */}
      <aside
        className={cn(
          "relative isolate flex flex-col justify-between overflow-hidden text-white",
          "min-h-[42vh] sm:min-h-[40vh] lg:min-h-screen",
          "px-6 py-10 sm:px-10 sm:py-12 lg:px-12 lg:py-14",
        )}
      >
        {/* Background image — pinned right so the model's face stays visible on
            desktop and the empty bokeh side gets covered by the gradient. */}
        <img
          src="/auth-hero.jpg"
          alt=""
          className="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-[78%_center] sm:object-[72%_center] lg:object-right"
          loading="eager"
          decoding="async"
        />
        {/* Layered gradient overlay so the headline reads cleanly on every viewport. */}
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 -z-10",
            // Mobile: dark band along the top half where the title sits, fading to clean photo at the bottom.
            "bg-gradient-to-b from-violet-950/85 via-violet-900/55 to-violet-900/40",
            // Desktop: heavy wash on the LEFT so headline + bullets read, fading to show the model on the right.
            "lg:bg-gradient-to-r lg:from-violet-950/90 lg:via-violet-900/55 lg:to-violet-900/10",
          )}
        />
        {/* Subtle vignette to add depth without darkening the model. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(120%_80%_at_15%_30%,rgba(124,58,237,0.45)_0%,transparent_60%)]"
        />

        {/* Brand */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex items-center gap-2 text-sm font-semibold tracking-wide"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md ring-1 ring-white/30">
            <ShieldCheck className="size-5" />
          </span>
          <span className="text-base">TasksCare</span>
        </motion.div>

        {/* Hero copy */}
        <div className="my-8 max-w-md lg:my-0">
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.05 }}
            className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80"
          >
            {eyebrow}
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="mt-2 text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-[2.6rem] lg:leading-[1.05]"
          >
            {heroTitle}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            className="mt-3 max-w-md text-sm leading-relaxed text-white/85 sm:text-base"
          >
            {heroSubtitle}
          </motion.p>
        </div>

        {/* Feature bullets — visible on mobile too but compact */}
        <motion.ul
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.25 }}
          className="hidden space-y-3 text-sm sm:block lg:max-w-md"
        >
          {features.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-start gap-3 rounded-xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur-sm">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/20">
                <Icon className="size-4" />
              </span>
              <span className="text-white/90 leading-snug">{label}</span>
            </li>
          ))}
        </motion.ul>
      </aside>

      {/* ── Form panel (right on desktop, bottom on mobile) ─────────────────── */}
      <main className="relative flex flex-col justify-center px-4 py-8 sm:px-6 sm:py-10 lg:px-12 lg:py-14">
        <div className="mx-auto w-full max-w-md">
          {children}
        </div>
        <p className="mx-auto mt-8 max-w-md text-center text-[11px] text-muted-foreground/70">
          © {new Date().getFullYear()} TasksCare. All rights reserved.
        </p>
      </main>
    </div>
  );
}
