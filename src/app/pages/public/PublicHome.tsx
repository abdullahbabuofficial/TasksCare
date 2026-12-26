import type { MouseEvent } from "react";
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  HeartHandshake,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "../../components/ui/accordion";
import { PaymentMethodIcon } from "../../components/PaymentMethodIcon";
import { PAYMENT_METHODS } from "@/lib/paymentMethods";
import { shouldHandleClientNavigation } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { cn } from "@/lib/utils";

interface PublicHomeProps {
  onNavigate: (path: string) => void;
}

const FOCUS_LINK_CLASS =
  "rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

const FEATURE_CARDS = [
  {
    icon: Sparkles,
    accent: "bg-primary/10 text-primary",
    title: "Real microtasks",
    body: "Bite-sized jobs from vetted brands — app feedback, listing checks, surveys, and content reviews. No fake points.",
  },
  {
    icon: ShieldCheck,
    accent: "bg-success/10 text-success",
    title: "Escrow-funded",
    body: "Every campaign budget is locked before a task goes live. Approved submissions pay out directly from reserved escrow.",
  },
  {
    icon: Smartphone,
    accent: "bg-info/10 text-info",
    title: "Mobile-first",
    body: "Built for the phone in your hand. Pick a task in seconds, submit proof in two taps, and withdraw to your wallet.",
  },
];

const STEPS = [
  {
    icon: Users,
    title: "Sign up",
    body: "Create your free account, finish one-time KYC (NID + selfie), and unlock your invite link.",
  },
  {
    icon: Sparkles,
    title: "Pick a task",
    body: "Browse open campaigns by reward, time, and category. Take only what fits your schedule.",
  },
  {
    icon: CheckCircle2,
    title: "Submit proof",
    body: "Follow the clear instructions, upload a screenshot or note, and send for review.",
  },
  {
    icon: Wallet,
    title: "Get paid",
    body: "Typically reviewed within 24 hours. Withdraw via bKash, Nagad, Rocket, Upay, bank, or USDT.",
  },
];

const EXAMPLE_TASKS = [
  {
    title: "App UX Feedback",
    category: "Mobile Testing",
    usd: "$0.45",
    bdt: "≈ ৳54",
    duration: "~3 min",
    summary: "Try a new Android onboarding flow and submit two quick usability screenshots.",
  },
  {
    title: "Website Listing Check",
    category: "Data Verification",
    usd: "$0.30",
    bdt: "≈ ৳36",
    duration: "~2 min",
    summary: "Confirm store hours and contact link accuracy on a local merchant page.",
  },
  {
    title: "Social Verification",
    category: "Community",
    usd: "$0.25",
    bdt: "≈ ৳30",
    duration: "~1 min",
    summary: "Follow a verified brand channel and attach your profile handle confirmation.",
  },
];

const STATS = [
  { value: "৳3.2 Cr+", label: "Paid to workers" },
  { value: "180k+", label: "Tasks completed" },
  { value: "24h", label: "Typical review time" },
  { value: "7", label: "Withdrawal methods" },
];

const TRUST_PILLARS = [
  {
    icon: ShieldCheck,
    title: "No payment risk",
    body: "Database-level escrow means campaigns cannot publish without funding the full worker payout pool first.",
  },
  {
    icon: Zap,
    title: "Fast review",
    body: "Submissions are typically reviewed within 24 hours, with verified escrow-funded payouts once approved.",
  },
  {
    icon: HeartHandshake,
    title: "Real human support",
    body: "Stuck on KYC, a withdrawal, or a rejected task? A real person on our team responds, not a chatbot.",
  },
];

const FAQS: { q: string; a: string }[] = [
  {
    q: "Is TasksCare really free?",
    a: "Yes. Creating an account, completing tasks, and withdrawing your earnings are 100% free. We earn from agents (clients) who post campaigns — never from workers.",
  },
  {
    q: "How quickly do I get paid?",
    a: "Submissions are typically reviewed within 24 hours. Once approved, verified escrow-funded payouts are credited to your TasksCare wallet. Withdrawals typically clear within 24–48 hours after admin review.",
  },
  {
    q: "Do I need KYC verification?",
    a: "Yes. We require a one-time identity check (national ID + selfie) before your first withdrawal. This keeps the platform safe and protects both workers and campaign funds.",
  },
  {
    q: "What payment methods do you support?",
    a: "Seven methods today: bKash, Nagad, Rocket, Upay, bank transfer (any Bangladeshi bank), USDT on TRON (TRC20), and USDT on Ethereum (ERC20). Withdrawal minimums and maximums are configurable by the platform.",
  },
  {
    q: "What is escrow and why does it matter?",
    a: "Every campaign budget is locked from the agent's wallet at task creation. Funds are reserved from the agent's available balance before the task goes live, so approved submissions receive verified escrow-funded payouts from a pool we already hold.",
  },
  {
    q: "How do referrals work?",
    a: "TasksCare offers up to 3-level referral rewards on approved tasks across your network. Commission rates are platform-configured and displayed in your Referrals dashboard.",
  },
  {
    q: "Can I withdraw outside Bangladesh?",
    a: "Yes — we support USDT (TRC20 and ERC20) for global workers. Mobile wallets and bank transfers are Bangladesh-only.",
  },
  {
    q: "Is there a minimum withdrawal?",
    a: "Yes — withdrawals follow configurable minimum and maximum limits set by the platform. Current limits are shown on the Withdraw page before you submit a request, and bank transfers are often the most efficient choice for larger amounts.",
  },
];

const MOBILE_WALLETS = PAYMENT_METHODS.filter((m) => m.kind === "mobile_wallet");
const BANK_AND_CRYPTO = PAYMENT_METHODS.filter((m) => m.kind !== "mobile_wallet");

export function PublicHome({ onNavigate }: PublicHomeProps) {
  const handleInternalLink =
    (path: string) => (e: MouseEvent<HTMLAnchorElement>) => {
      if (!shouldHandleClientNavigation(e)) return;
      e.preventDefault();
      onNavigate(path);
    };

  return (
    <div className="flex flex-col">
      {/* ────────────────────────── Hero ─────────────────────────────── */}
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-[radial-gradient(ellipse_60%_60%_at_50%_-10%,color-mix(in_srgb,var(--primary)_15%,transparent),transparent)]" />

        <div className="mx-auto grid max-w-6xl gap-7 px-4 pb-10 pt-8 sm:gap-10 sm:px-6 sm:pb-16 sm:pt-14 lg:grid-cols-12 lg:items-center lg:gap-12 lg:pb-20 lg:pt-20">
          <div className="lg:col-span-7">
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary"
            >
              Earn from anywhere
            </Badge>
            <h1 className="mt-3.5 text-[2rem] font-bold leading-[1.08] tracking-tight sm:mt-4 sm:text-5xl lg:text-6xl">
              Work Smart.
              <br />
              Earn More.
              <br />
              <span className="bg-gradient-to-br from-primary via-primary-dark to-[var(--success)] bg-clip-text text-transparent dark:via-primary-light dark:to-[var(--success)]">
                Grow Without Limits.
              </span>
            </h1>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted-foreground sm:mt-5 sm:text-lg">
              Complete simple microtasks from verified brands, earn real money, and withdraw on
              your terms. Every campaign is escrow-funded and typically reviewed within 24 hours.
            </p>

            <div className="mt-6 flex flex-col gap-2.5 sm:mt-7 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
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
                className="w-full border-border bg-card dark:border-white/15 dark:bg-white/[0.05] sm:w-auto"
              >
                <a
                  href={buildFullPath("/sign-in")}
                  onClick={handleInternalLink("/sign-in")}
                >
                  Sign in
                </a>
              </Button>
            </div>

            <ul className="mt-6 grid max-w-lg grid-cols-2 gap-x-3 gap-y-2 text-xs text-muted-foreground sm:mt-7 sm:gap-2.5 sm:text-sm">
              {[
                "No credit card needed",
                "Escrow-funded payouts",
                "24h typical review",
                "3-level referral rewards",
              ].map((item) => (
                <li key={item} className="flex items-start gap-1.5 sm:gap-2">
                  <CheckCircle2
                    className="mt-0.5 size-3.5 shrink-0 text-success sm:size-4"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative lg:col-span-5">
            <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm lg:aspect-[4/3] lg:rounded-3xl lg:border-0 lg:shadow-2xl lg:ring-1 lg:ring-border/60">
              <picture className="hidden lg:block lg:h-full lg:w-full">
                <source srcSet="/auth-hero.webp" type="image/webp" />
                <img
                  src="/auth-hero.jpg"
                  alt="A worker earning on TasksCare from her phone"
                  width={1200}
                  height={800}
                  className="h-full w-full object-cover"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                />
              </picture>
              <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-t from-card/90 via-transparent to-transparent lg:block" />
              <div className="p-4 lg:absolute lg:bottom-4 lg:left-4 lg:right-4 lg:rounded-2xl lg:border lg:border-border/70 lg:bg-card/95 lg:p-4 lg:shadow-lg lg:ring-1 lg:ring-black/5 lg:backdrop-blur-md dark:lg:border-white/15 dark:lg:ring-white/10">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success">
                      <Wallet className="size-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-muted-foreground">
                        Today&apos;s earnings
                      </p>
                      <div className="flex flex-wrap items-baseline gap-x-1.5">
                        <p className="text-lg font-bold leading-tight tabular-nums text-foreground">
                          $12.40
                        </p>
                        <span className="whitespace-nowrap text-xs font-medium tabular-nums text-muted-foreground">
                          ≈ ৳1,480
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-success/25 bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success-text">
                    <span
                      className="size-1.5 rounded-full bg-success"
                      aria-hidden="true"
                    />
                    Sample preview
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/60 pt-3 text-center">
                  <div className="min-w-0">
                    <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">
                      9
                    </p>
                    <p className="whitespace-nowrap text-xs text-muted-foreground">Tasks</p>
                  </div>
                  <div className="min-w-0">
                    <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">
                      7d
                    </p>
                    <p className="whitespace-nowrap text-xs text-muted-foreground">Streak</p>
                  </div>
                  <div className="min-w-0">
                    <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-foreground">
                      L4
                    </p>
                    <p className="whitespace-nowrap text-xs text-muted-foreground">Level</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Stats strip */}
        <div className="border-t border-b border-border/60 bg-card/60 backdrop-blur">
          <div className="mx-auto max-w-6xl px-4 py-4 sm:px-6 sm:py-6">
            <p className="mb-3 text-center text-xs font-medium uppercase tracking-wider text-muted-foreground sm:mb-4">
              Platform milestones
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-0 sm:divide-x sm:divide-border/60">
              {STATS.map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl border border-border/60 bg-card/80 px-3 py-3 text-center sm:rounded-none sm:border-0 sm:bg-transparent sm:px-4 sm:py-1"
                >
                  <p className="text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">
                    {s.value}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                    {s.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────── What is TasksCare ──────────────── */}
      <section
        id="what-is-taskscare"
        className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-16 lg:py-20"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            What is TasksCare
          </p>
          <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
            A microtask marketplace built for real income — not a points game.
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:mt-4 sm:text-base">
            We connect everyday workers with brands and agencies that need real human attention —
            app testing, listing checks, content moderation, and surveys. Every campaign pays real
            money from a pre-funded escrow pool.
          </p>
        </div>

        <div className="-mx-4 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:mt-10 sm:grid sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-3 lg:gap-6">
          {FEATURE_CARDS.map((f) => {
            const Icon = f.icon;
            return (
              <Card
                key={f.title}
                className="flex w-[80vw] max-w-[290px] shrink-0 snap-start flex-col gap-3 rounded-2xl border-border/80 p-4 shadow-xs sm:block sm:w-auto sm:max-w-none sm:gap-0 sm:p-6"
              >
                <span
                  className={`inline-flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-11 ${f.accent}`}
                >
                  <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
                </span>
                <div className="min-w-0 sm:mt-4">
                  <h3 className="text-base font-semibold tracking-tight sm:text-lg">{f.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground sm:mt-2">
                    {f.body}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* ───────────────── How it works ─────────────────── */}
      <section
        id="how-it-works"
        className="border-y border-border/60 bg-gradient-to-b from-card to-card/40"
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-16 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              How it works
            </p>
            <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
              From sign-up to first payout — simple and transparent.
            </h2>
          </div>

          <ol className="-mx-4 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4">
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.title}
                  className="w-[78vw] max-w-[280px] shrink-0 snap-start rounded-2xl border border-border/80 bg-card p-4 shadow-xs sm:w-auto sm:max-w-none sm:p-5"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold tabular-nums text-primary-foreground shadow-xs"
                    >
                      {i + 1}
                    </span>
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-4" strokeWidth={2.25} aria-hidden="true" />
                    </span>
                    <h3 className="text-base font-semibold tracking-tight">{step.title}</h3>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* ────────────── Example microtasks ──────────────── */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-16 lg:py-20">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Example microtasks
            </p>
            <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
              Quick tasks you can finish in minutes.
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Sample rates shown; live rewards vary by campaign.
          </p>
        </div>

        <div className="-mx-4 mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mt-8 md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0">
          {EXAMPLE_TASKS.map((task) => (
            <Card
              key={task.title}
              className="flex w-[82vw] max-w-[296px] shrink-0 snap-start flex-col justify-between gap-4 rounded-2xl border-border/80 p-4 shadow-xs sm:p-5 md:w-auto md:max-w-none"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant="outline"
                    className="gap-1 border-success/30 bg-success/10 px-2 py-0.5 text-xs font-medium text-success-text"
                  >
                    <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
                    Escrow funded
                  </Badge>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium tabular-nums text-muted-foreground">
                    <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                    {task.duration}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold tracking-tight text-foreground">
                  {task.title}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {task.summary}
                </p>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
                <div className="min-w-0">
                  <span className="text-base font-bold tabular-nums text-foreground">
                    {task.usd}
                  </span>
                  <span className="ml-1.5 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                    {task.bdt}
                  </span>
                </div>
                <a
                  href={buildFullPath("/sign-up")}
                  onClick={handleInternalLink("/sign-up")}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-1 whitespace-nowrap px-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80 [@media(pointer:fine)]:min-h-9",
                    FOCUS_LINK_CLASS,
                  )}
                >
                  Start earning
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* ────────────── Payment methods strip ───────────── */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6 sm:pb-16 lg:pb-20">
        <div className="sm:rounded-2xl sm:border sm:border-border/80 sm:bg-card sm:p-8 sm:shadow-xs lg:p-10">
          <div className="grid items-start gap-6 lg:grid-cols-12 lg:items-center lg:gap-10">
            <div className="lg:col-span-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Withdraw your way
              </p>
              <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
                Seven methods. One wallet.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Cash out to a Bangladeshi mobile wallet, a local bank account, or USDT on TRON or
                Ethereum. Most withdrawals clear within 24–48 hours after admin review.
              </p>
            </div>

            <div className="space-y-4 lg:col-span-8">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Mobile wallets
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {MOBILE_WALLETS.map((m) => (
                    <div
                      key={m.id}
                      className="group flex flex-col items-center gap-2 rounded-xl border border-border/70 bg-card px-2.5 py-3 text-center transition-colors hover:border-primary/35 hover:bg-muted/40 sm:bg-muted/35 sm:p-3.5"
                    >
                      <PaymentMethodIcon method={m} className="size-10 sm:size-11" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold leading-tight text-foreground">
                          {m.label}
                        </p>
                        <p className="mt-0.5 text-xs leading-tight text-muted-foreground">
                          {m.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Bank &amp; crypto
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {BANK_AND_CRYPTO.map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        "group flex flex-col items-center gap-2 rounded-xl border border-border/70 bg-card px-3 py-3 text-center transition-colors hover:border-primary/35 hover:bg-muted/40 sm:bg-muted/35 sm:p-3.5",
                        m.kind === "bank" && "col-span-2 sm:col-span-1",
                      )}
                    >
                      <PaymentMethodIcon method={m} className="size-10 sm:size-11" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold leading-tight text-foreground">
                          {m.label}
                        </p>
                        <p className="mt-0.5 text-xs leading-tight text-muted-foreground">
                          {m.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────── Prize milestones teaser ────────── */}
      <section
        id="prize-milestones"
        className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6 sm:pb-16 lg:pb-20"
      >
        <Card className="gap-0 overflow-hidden rounded-2xl border-border/80 p-0 shadow-xs">
          <div className="grid items-center gap-6 bg-gradient-to-br from-brand-hero-start via-brand-hero-mid to-brand-hero-end p-5 text-white sm:p-8 lg:grid-cols-12 lg:gap-10 lg:p-10">
            <div className="lg:col-span-6">
              <Badge
                variant="outline"
                className="border-white/30 bg-white/10 text-xs font-semibold uppercase tracking-wider text-white"
              >
                Bonus rewards
              </Badge>
              <h2 className="mt-3 text-2xl font-semibold leading-[1.18] tracking-tight text-white sm:text-3xl lg:text-4xl">
                Unlock real-world prizes as you complete tasks.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/95">
                Every approved task counts towards a milestone. Hit the threshold and the prize —
                vouchers, gear, or smartphones — ships to your door on top of your cash earnings.
                No purchase, no random draws.
              </p>
              <div className="mt-5">
                <Button
                  asChild
                  size="lg"
                  variant="on-hero"
                  className="h-11 w-full gap-2 font-semibold sm:w-auto"
                >
                  <a
                    href={buildFullPath("/sign-up")}
                    onClick={handleInternalLink("/sign-up")}
                  >
                    Start earning prizes
                    <Trophy className="size-4" aria-hidden="true" />
                  </a>
                </Button>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
                {[
                  { count: "50", label: "Voucher" },
                  { count: "200", label: "Gear pack" },
                  { count: "500", label: "Smartphone" },
                ].map((p) => (
                  <div
                    key={p.label}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 backdrop-blur-sm sm:flex-col sm:items-start sm:gap-1"
                  >
                    <p className="whitespace-nowrap text-xs font-semibold uppercase tracking-wider tabular-nums text-white/90">
                      {p.count} tasks
                    </p>
                    <p className="whitespace-nowrap text-sm font-semibold text-white">{p.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* ───────────── Why workers choose us + Brands/Agents ─────────────── */}
      <section className="border-t border-border/60 bg-card/50">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-16 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Why TasksCare
            </p>
            <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
              Trust built into every layer.
            </h2>
          </div>

          <div className="-mx-4 mt-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:mt-10 sm:grid sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-3 lg:gap-6">
            {TRUST_PILLARS.map((b) => {
              const Icon = b.icon;
              return (
                <div
                  key={b.title}
                  className="flex w-[80vw] max-w-[290px] shrink-0 snap-start items-start gap-3.5 rounded-2xl border border-border/80 bg-card p-4 shadow-xs sm:w-auto sm:max-w-none sm:p-6"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold tracking-tight">{b.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{b.body}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* For Brands & Agents callout */}
          <div className="mt-6 rounded-2xl border border-primary/20 bg-primary/[0.04] p-5 sm:mt-8 sm:p-7">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Briefcase className="size-5" strokeWidth={2.2} aria-hidden="true" />
                </span>
                <div className="min-w-0 max-w-2xl">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
                    For brands &amp; agents
                  </p>
                  <h3 className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">
                    Launch escrow-funded campaigns to verified workers.
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    Upgrade any TasksCare account to an Agent to fund task budgets, review proof
                    submissions in real time, and reach 12,000+ KYC-verified workers.
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:shrink-0">
                <Button asChild size="lg" className="min-h-11 w-full gap-1.5 font-semibold sm:w-auto">
                  <a
                    href={buildFullPath("/sign-up")}
                    onClick={handleInternalLink("/sign-up")}
                  >
                    Become an agent
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </a>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="lg"
                  className="min-h-11 w-full font-semibold sm:w-auto"
                >
                  <a
                    href={buildFullPath("/contact")}
                    onClick={handleInternalLink("/contact")}
                  >
                    Talk to our team
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────── FAQ ─────────────────────── */}
      <section
        id="faq"
        className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-16 lg:py-20"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Frequently asked
          </p>
          <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
            Common questions, answered honestly.
          </h2>
        </div>
        <Accordion type="single" collapsible className="mt-6 space-y-2 sm:mt-8">
          {FAQS.map((f, i) => (
            <AccordionItem
              key={i}
              value={`q-${i}`}
              className="overflow-hidden rounded-xl border border-border/80 bg-card px-0 shadow-xs last:border-b"
            >
              <AccordionTrigger className="rounded-none px-4 text-left text-sm font-semibold hover:no-underline sm:px-5">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="px-4 text-sm leading-relaxed text-muted-foreground sm:px-5">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <p className="mt-6 text-sm text-muted-foreground sm:mt-8">
          Still have a question?{" "}
          <a
            href={buildFullPath("/contact")}
            onClick={handleInternalLink("/contact")}
            className={`inline-flex min-h-11 items-center font-medium text-primary underline-offset-2 hover:underline ${FOCUS_LINK_CLASS}`}
          >
            Contact us
          </a>
          .
        </p>
      </section>

      {/* ────────────────── Final CTA band ───────────────── */}
      <section className="border-t border-border/60 bg-gradient-to-br from-primary/[0.06] via-card to-secondary/[0.05]">
        <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6 sm:py-16 lg:py-20">
          <h2 className="text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
            Ready to turn your time into real income?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Sign up in under a minute. No credit card required. Submissions are typically reviewed
            within 24 hours.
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
                Create my free account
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
                Read the blog first
              </a>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
