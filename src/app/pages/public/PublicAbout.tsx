import type { MouseEvent } from "react";
import {
  ArrowRight,
  Building2,
  Compass,
  Database,
  HeartHandshake,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { shouldHandleClientNavigation } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";

interface PublicAboutProps {
  onNavigate: (path: string) => void;
}

const FOCUS_LINK_CLASS =
  "rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

const VALUES = [
  {
    icon: ShieldCheck,
    accent: "bg-success/10 text-success",
    title: "Trust by default",
    body: "Money is escrowed before any task goes live. Workers never bet their time on a buyer's promise.",
  },
  {
    icon: HeartHandshake,
    accent: "bg-primary/10 text-primary",
    title: "Real human support",
    body: "We respond, not a chatbot. KYC, withdrawals, disputes — a real operator reviews every ticket.",
  },
  {
    icon: Compass,
    accent: "bg-info/10 text-info",
    title: "Local first, global ready",
    body: "Bangladeshi mobile wallets at the core, USDT for international workers, and a roadmap that respects both.",
  },
  {
    icon: Sparkles,
    accent: "bg-warning/10 text-warning-text",
    title: "Earned, not gamified",
    body: "No fake points, no surveys-for-pennies. Real money for real work, with verified escrow-funded payouts once approved.",
  },
];

const MILESTONES = [
  {
    year: "2025",
    title: "TasksCare launches in Dhaka",
    body: "Founded in Dhaka, Bangladesh with a single goal: pay microtask workers fairly, transparently, and on time.",
  },
  {
    year: "2026 Q1",
    title: "Database-level escrow",
    body: "Enforced campaign budget locks inside PostgreSQL — tasks can no longer publish unless the full reward pool is funded upfront.",
  },
  {
    year: "2026 Q2",
    title: "Seven payout rails",
    body: "Added Rocket, Upay, USDT TRC20, and USDT ERC20 alongside bKash, Nagad, and Bangladeshi bank transfers.",
  },
  {
    year: "Today",
    title: "Prize milestones & verified scale",
    body: "Over 180k completed tasks, ৳3.2 Cr+ paid out, and milestone gear shipped directly to top earners.",
  },
];

export function PublicAbout({ onNavigate }: PublicAboutProps) {
  const handleInternalLink =
    (path: string) => (e: MouseEvent<HTMLAnchorElement>) => {
      if (!shouldHandleClientNavigation(e)) return;
      e.preventDefault();
      onNavigate(path);
    };

  return (
    <div>
      {/* Hero */}
      <section className="relative isolate overflow-hidden border-b border-border/60 bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06]">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48 bg-[radial-gradient(ellipse_60%_60%_at_50%_-20%,color-mix(in_srgb,var(--primary)_15%,transparent),transparent)]" />
        <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
          <div className="max-w-3xl">
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary"
            >
              About TasksCare
            </Badge>
            <h1 className="mt-3.5 text-3xl font-bold leading-[1.12] tracking-tight sm:mt-4 sm:text-4xl lg:text-5xl">
              Real income for real work — without the fine print.
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted-foreground sm:mt-5 sm:text-lg">
              TasksCare is a microtask marketplace operated from Dhaka, Bangladesh — built for
              Bangladeshi workers first, with a global USDT wallet for everyone else. We started
              because too many &ldquo;earn online&rdquo; apps don&apos;t pay, pay late, or trap
              earnings in unredeemable points.
            </p>
          </div>
        </div>
      </section>

      {/* Mission */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
        <div className="grid gap-6 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Our mission
            </p>
            <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
              Make freelance income simple, fair, and dependable.
            </h2>
          </div>
          <div className="lg:col-span-7">
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              For most workers in our region, &ldquo;freelancing&rdquo; still means waiting weeks
              for a client to release a payment, losing 20% to middleman fees, or chasing a buyer
              who disappears after the work is delivered. We think that&apos;s broken.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground sm:text-base">
              We built TasksCare around a single operational rule:{" "}
              <span className="font-semibold text-foreground">
                if a campaign is live, the money is already locked on the platform
              </span>
              . Workers don&apos;t have to hedge, agents can&apos;t default mid-campaign, and
              approved work pays out cleanly.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:gap-3">
              <Button
                asChild
                size="xl"
                className="w-full gap-2 shadow-sm sm:w-auto"
              >
                <a
                  href={buildFullPath("/sign-up")}
                  onClick={handleInternalLink("/sign-up")}
                >
                  Join TasksCare
                  <ArrowRight className="size-4" aria-hidden="true" />
                </a>
              </Button>
              <Button
                asChild
                variant="outline"
                size="xl"
                className="w-full sm:w-auto"
              >
                <a
                  href={buildFullPath("/contact")}
                  onClick={handleInternalLink("/contact")}
                >
                  Talk to the team
                </a>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Operational Transparency: Dhaka Ops, Database Escrow, Encrypted KYC */}
      <section className="border-y border-border/60 bg-card/50">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              How we protect workers &amp; data
            </p>
            <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
              Built for accountability from the database up.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
              Behind every task and payout are concrete safeguards designed to protect both your
              earnings and your personal identity.
            </p>
          </div>

          <div className="mt-6 grid gap-3 sm:mt-10 sm:gap-4 md:grid-cols-3 lg:gap-6">
            <Card className="flex flex-col gap-3 rounded-2xl border-border/80 p-4 shadow-xs sm:p-6">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Building2 className="size-5" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-base font-semibold tracking-tight sm:text-lg">
                  Operated in Dhaka, Bangladesh
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Our operations and review team works directly out of Dhaka — handling local
                  bKash, Nagad, Rocket, Upay, and bank payouts alongside real human support for KYC
                  and submission disputes.
                </p>
              </div>
            </Card>

            <Card className="flex flex-col gap-3 rounded-2xl border-border/80 p-4 shadow-xs sm:p-6">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-success/10 text-success">
                <Database className="size-5" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-base font-semibold tracking-tight sm:text-lg">
                  Database-level escrow locks
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  When an Agent creates a campaign, the entire worker reward pool is reserved at
                  the PostgreSQL transaction layer before the task becomes visible. Approved
                  submissions draw directly from those locked funds.
                </p>
              </div>
            </Card>

            <Card className="flex flex-col gap-3 rounded-2xl border-border/80 p-4 shadow-xs sm:p-6">
              <span className="inline-flex size-10 items-center justify-center rounded-xl bg-info/10 text-info">
                <Lock className="size-5" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-base font-semibold tracking-tight sm:text-lg">
                  Encrypted KYC storage
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Your national ID and selfie are encrypted at rest inside private storage with
                  strict row-level access controls — used solely for one-time verification and
                  anti-fraud compliance.
                </p>
                <a
                  href={buildFullPath("/privacy")}
                  onClick={handleInternalLink("/privacy")}
                  className={`mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline [@media(pointer:fine)]:min-h-8 ${FOCUS_LINK_CLASS}`}
                >
                  Read our Privacy Policy
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            What we believe
          </p>
          <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
            Four principles we don&apos;t compromise on.
          </h2>
        </div>

        <div className="mt-6 grid gap-3 sm:mt-10 sm:grid-cols-2 sm:gap-4 lg:gap-6">
          {VALUES.map((v) => {
            const Icon = v.icon;
            return (
              <Card
                key={v.title}
                className="flex flex-row items-start gap-3.5 rounded-2xl border-border/80 p-4 shadow-xs sm:block sm:gap-0 sm:p-6"
              >
                <span
                  className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-11 ${v.accent}`}
                >
                  <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
                </span>
                <div className="min-w-0 sm:mt-4">
                  <h3 className="text-base font-semibold tracking-tight sm:text-lg">{v.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground sm:mt-2">
                    {v.body}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Milestones */}
      <section className="border-t border-border/60 bg-card/50">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
          <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Our journey
              </p>
              <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
                From a focused Dhaka launch to a global wallet.
              </h2>
            </div>

            <ol className="space-y-0 lg:col-span-7">
              {MILESTONES.map((m, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === MILESTONES.length - 1;
                return (
                  <li key={m.year} className="flex gap-4">
                    <div
                      className="flex w-5 shrink-0 flex-col items-center"
                      aria-hidden="true"
                    >
                      <span
                        className={
                          isFirst ? "h-1.5 w-0.5 bg-transparent" : "h-1.5 w-0.5 bg-primary/25"
                        }
                      />
                      <span className="flex size-3.5 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-card" />
                      {!isLast && <span className="w-0.5 flex-1 bg-primary/25" />}
                    </div>
                    <div className={isLast ? "min-w-0 flex-1" : "min-w-0 flex-1 pb-6"}>
                      <p className="text-xs font-semibold uppercase tracking-wider tabular-nums text-primary">
                        {m.year}
                      </p>
                      <h3 className="mt-0.5 text-base font-semibold tracking-tight">{m.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                        {m.body}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      {/* Bottom CTA — matches Home gradient band */}
      <section className="border-t border-border/60 bg-gradient-to-br from-primary/[0.06] via-card to-secondary/[0.05]">
        <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6 sm:py-16">
          <h2 className="text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
            Ready to start earning the right way?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Free to join. No credit card required. Withdraw earnings once approved (typically
            reviewed within 24 hours).
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2.5 sm:mt-7 sm:flex-row sm:flex-wrap sm:gap-3">
            <Button
              asChild
              size="xl"
              className="group w-full gap-2 shadow-md sm:w-auto"
            >
              <a
                href={buildFullPath("/sign-up")}
                onClick={handleInternalLink("/sign-up")}
              >
                Get started — it&apos;s free
                <ArrowRight
                  className="size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              size="xl"
              className="w-full sm:w-auto"
            >
              <a
                href={buildFullPath("/blogs")}
                onClick={handleInternalLink("/blogs")}
              >
                Read the blog
              </a>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
