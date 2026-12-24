import {
  ArrowRight,
  Sparkles,
  ShieldCheck,
  Smartphone,
  Wallet,
  Trophy,
  CheckCircle2,
  Users,
  Zap,
  HeartHandshake,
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
    body:
      "Bite-sized jobs from vetted brands — social engagements, surveys, app installs, content moderation. No surveys-for-points scams.",
  },
  {
    icon: ShieldCheck,
    accent: "bg-success/10 text-success",
    title: "Escrow-funded",
    body:
      "Every campaign budget is reserved before the task goes live. Approved submissions receive verified escrow-funded payouts.",
  },
  {
    icon: Smartphone,
    accent: "bg-info/10 text-info",
    title: "Mobile-first",
    body:
      "Built for the phone in your hand. Pick a task on the bus, submit proof in two taps, withdraw to your wallet on the way home.",
  },
];

const STEPS = [
  {
    icon: Users,
    title: "Sign up",
    body: "Create your account, pass quick KYC (NID + selfie), and get your invite link.",
  },
  {
    icon: Sparkles,
    title: "Pick a task",
    body: "Browse open campaigns by reward, difficulty, and time. Filter what suits you.",
  },
  {
    icon: CheckCircle2,
    title: "Submit proof",
    body: "Follow the requirements, attach a screenshot or short note, and hit send.",
  },
  {
    icon: Wallet,
    title: "Get paid",
    body: "Typically reviewed within 24 hours. Withdraw to bKash, Nagad, Rocket, Upay, bank or USDT.",
  },
];

const STATS = [
  { value: "৳3.2 Cr+", label: "Paid to workers" },
  { value: "180k+", label: "Tasks completed" },
  { value: "24h", label: "Typical review time" },
  { value: "7", label: "Withdrawal methods" },
];

const FAQS: { q: string; a: string }[] = [
  {
    q: "Is TasksCare really free?",
    a: "Yes. Creating an account, completing tasks, and withdrawing your earnings are 100% free. We make money from agents (clients) who post the campaigns — never from workers.",
  },
  {
    q: "How quickly do I get paid?",
    a: "Submissions are typically reviewed within 24 hours. Once approved, verified escrow-funded payouts are credited to your TasksCare wallet. Withdrawals typically clear within 24–48 hours after admin review.",
  },
  {
    q: "Do I need KYC verification?",
    a: "Yes. We require a one-time identity check (national ID + selfie) before your first withdrawal. This is what keeps the platform safe — and helps protect workers and campaign funds.",
  },
  {
    q: "What payment methods do you support?",
    a: "Seven methods today: bKash, Nagad, Rocket, Upay, bank transfer (any Bangladeshi bank), USDT on TRON (TRC20), and USDT on Ethereum (ERC20). Withdrawal minimums and maximums are configurable by the platform.",
  },
  {
    q: "What is escrow and why does it matter?",
    a: "Every campaign budget is locked from the agent's wallet at task creation. The funds are reserved from the agent's available balance before the task goes live, so approved submissions receive verified escrow-funded payouts from a pool we already hold.",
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

export function PublicHome({ onNavigate }: PublicHomeProps) {
  const handleInternalLink =
    (path: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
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

        <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-12 lg:items-center lg:gap-12 lg:pb-24 lg:pt-24">
          <div className="lg:col-span-7">
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary"
            >
              Earn from anywhere
            </Badge>
            <h1 className="mt-4 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Work Smart.
              <br />
              Earn More.
              <br />
              <span className="bg-gradient-to-br from-primary via-primary-dark to-[var(--success)] bg-clip-text text-transparent dark:via-primary-light dark:to-[var(--success)]">
                Grow Without Limits.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Join a trusted platform where freelancers complete simple microtasks, earn real
              rewards, and build a steady income stream — all in one place. Every campaign offers
              verified escrow-funded payouts, typically reviewed within 24 hours.
            </p>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Button
                asChild
                size="lg"
                className="group h-12 w-full gap-2 px-6 text-sm font-semibold shadow-md sm:w-auto"
              >
                <a href={buildFullPath("/sign-up")}>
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
                size="lg"
                className="h-12 w-full border-border bg-card px-6 text-sm font-semibold dark:border-white/15 dark:bg-white/[0.05] sm:w-auto"
              >
                <a href={buildFullPath("/sign-in")}>Sign in</a>
              </Button>
            </div>

            <ul className="mt-7 grid max-w-lg gap-2.5 text-sm text-muted-foreground sm:grid-cols-2">
              {[
                "No credit card needed",
                "Verified escrow-funded payouts",
                "Typically reviewed within 24h",
                "Up to 3-level referral rewards",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-0.5 size-4 shrink-0 text-success"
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
              <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-t from-card/85 via-transparent to-transparent lg:block" />
              <div className="p-4 lg:absolute lg:bottom-4 lg:left-4 lg:right-4 lg:rounded-2xl lg:border lg:border-border/70 lg:bg-card/95 lg:p-3.5 lg:shadow-lg lg:ring-1 lg:ring-black/5 lg:backdrop-blur-md dark:lg:border-white/15 dark:lg:ring-white/10">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full border border-border/70 bg-muted/70 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Sample dashboard preview
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success">
                    <Wallet className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground">
                      Today&apos;s earnings
                    </p>
                    <p className="text-lg font-semibold leading-tight tabular-nums">$12.40</p>
                  </div>
                  <div className="ml-auto grid grid-cols-3 gap-3 text-center text-[11px] text-muted-foreground">
                    <div>
                      <p className="font-semibold tabular-nums text-foreground">9</p>
                      <p>tasks</p>
                    </div>
                    <div>
                      <p className="font-semibold tabular-nums text-foreground">7</p>
                      <p>streak</p>
                    </div>
                    <div>
                      <p className="font-semibold tabular-nums text-foreground">L4</p>
                      <p>level</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Stats strip */}
        <div className="border-t border-b border-border/60 bg-card/50 backdrop-blur">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-y-4 px-4 py-5 sm:grid-cols-4 sm:gap-y-0 sm:divide-x sm:divide-border/60 sm:px-6 sm:py-6">
            {STATS.map((s) => (
              <div key={s.label} className="text-center">
                <p className="text-xl font-semibold tabular-nums tracking-tight sm:text-2xl">
                  {s.value}
                </p>
                <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  {s.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─────────────── What is TasksCare ──────────────── */}
      <section
        id="what-is-taskscare"
        className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20"
      >
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
            What is TasksCare
          </p>
          <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
            A microtask marketplace built for real income — not a points game.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            We connect everyday workers with brands and agencies that need real human attention —
            social engagements, app testing, content moderation, surveys. Every campaign is
            paid in real money, sourced from a pre-funded escrow pool.
          </p>
        </div>

        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {FEATURE_CARDS.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="gap-0 rounded-2xl border-border/80 p-6 shadow-xs">
                <span
                  className={`inline-flex size-11 items-center justify-center rounded-xl ${f.accent}`}
                >
                  <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </Card>
            );
          })}
        </div>
      </section>

      {/* ───────────────── How it works ─────────────────── */}
      <section
        id="how-it-works"
        className="scroll-mt-20 border-y border-border/60 bg-gradient-to-b from-card to-card/40"
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
              How it works
            </p>
            <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
              From sign-up to first payout — simple and transparent.
            </h2>
          </div>

          <ol className="mt-10 grid gap-6 sm:grid-cols-2 sm:gap-x-4 sm:gap-y-7 lg:grid-cols-4 lg:gap-4">
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.title}
                  className="relative rounded-2xl border border-border/80 bg-card p-6 shadow-xs"
                >
                  <span
                    aria-hidden="true"
                    className="absolute -top-3 left-6 inline-flex size-7 items-center justify-center rounded-full bg-primary text-xs font-bold tabular-nums text-primary-foreground shadow ring-4 ring-card"
                  >
                    {i + 1}
                  </span>
                  <span className="mt-2 inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
                  </span>
                  <h3 className="mt-3 text-base font-semibold tracking-tight">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* ────────────── Payment methods strip ───────────── */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                Withdraw your way
              </p>
              <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
                Seven methods. One wallet.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Cash out to a Bangladeshi mobile wallet, a bank account, or stablecoins on TRON or
                Ethereum. Configurable minimum and maximum limits apply; most withdrawals clear
                within 24–48 hours after admin review.
              </p>
            </div>
            <div className="lg:col-span-8">
              <div className="flex flex-wrap justify-center gap-2.5 sm:gap-3">
                {PAYMENT_METHODS.map((m) => (
                  <div
                    key={m.id}
                    className="group flex w-[calc(50%-0.3125rem)] flex-col items-center gap-2 rounded-xl border border-border/60 bg-muted/40 px-2 py-3 transition-colors hover:border-primary/35 hover:bg-muted/60 sm:w-[152px] sm:p-4"
                  >
                    <PaymentMethodIcon method={m} hideBadge className="size-11 sm:size-12" />
                    <p className="text-center text-[11px] font-medium leading-tight sm:text-xs">{m.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────── Prize milestones teaser ────────── */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
        <Card className="gap-0 overflow-hidden rounded-2xl border-border/80 p-0 shadow-xs">
          <div className="grid items-center gap-6 bg-gradient-to-br from-[#0b2559] via-[#0044ad] to-[#065f46] p-5 text-white dark:from-[#0f1f45] dark:via-[#122b66] dark:to-[#0b3b36] sm:p-10 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-6">
              <Badge
                variant="outline"
                className="border-white/30 bg-white/10 text-[11px] font-semibold uppercase tracking-wider text-white"
              >
                Bonus rewards
              </Badge>
              <h2 className="mt-3 text-2xl font-semibold leading-[1.18] tracking-tight text-white sm:text-3xl lg:text-4xl">
                Unlock real-world prizes as you complete tasks.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/95">
                Every approved task counts towards a milestone. Hit the threshold and the prize —
                smartphones, vouchers, gear — ships to your door, in addition to your cash
                earnings. No purchase, no random draws.
              </p>
              <div className="mt-5">
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-11 w-full gap-2 border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white sm:w-auto"
                >
                  <a href={buildFullPath("/sign-up")}>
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
                    className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-white/30 bg-white/10 px-3.5 py-3 backdrop-blur-sm sm:flex-col sm:items-start sm:gap-1"
                  >
                    <p className="whitespace-nowrap text-xs font-semibold uppercase tracking-wider tabular-nums text-white/95">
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

      {/* ───────────── Why workers choose us ─────────────── */}
      <section className="border-t border-border/60 bg-card/50">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
              Why TasksCare
            </p>
            <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
              Trust built into every layer.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {[
              {
                icon: ShieldCheck,
                title: "No payment risk",
                body: "Escrow at the database level — campaigns can't go live without funding the full pool.",
              },
              {
                icon: Zap,
                title: "Fast review",
                body: "Submissions are typically reviewed within 24 hours, with verified escrow-funded payouts once approved.",
              },
              {
                icon: HeartHandshake,
                title: "Real human support",
                body: "Stuck on KYC, withdrawal or a rejected task? Our team responds, not a chatbot.",
              },
            ].map((b) => {
              const Icon = b.icon;
              return (
                <div
                  key={b.title}
                  className="flex items-start gap-4 rounded-2xl border border-border/80 bg-card p-6 shadow-xs"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" strokeWidth={2.25} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold tracking-tight">{b.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{b.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─────────────────────── FAQ ─────────────────────── */}
      <section
        id="faq"
        className="mx-auto w-full max-w-3xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20"
      >
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
            Frequently asked
          </p>
          <h2 className="mt-2 text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
            Common questions, answered honestly.
          </h2>
        </div>
        <Accordion type="single" collapsible className="mt-8 space-y-2">
          {FAQS.map((f, i) => (
            <AccordionItem
              key={i}
              value={`q-${i}`}
              className="overflow-hidden rounded-xl border border-border/80 bg-card px-0 shadow-xs last:border-b"
            >
              <AccordionTrigger className="rounded-none px-5 text-left text-sm font-semibold hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="px-5 text-sm leading-relaxed text-muted-foreground">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <p className="mt-8 text-center text-sm text-muted-foreground">
          Still have a question?{" "}
          <a
            href={buildFullPath("/contact")}
            onClick={handleInternalLink("/contact")}
            className={`inline-flex min-h-10 items-center font-medium text-primary underline-offset-2 hover:underline ${FOCUS_LINK_CLASS}`}
          >
            Contact us
          </a>
          .
        </p>
      </section>

      {/* ────────────────── Final CTA band ───────────────── */}
      <section className="border-t border-border/60 bg-gradient-to-br from-primary/[0.06] via-card to-secondary/[0.05]">
        <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-20">
          <h2 className="text-2xl font-semibold leading-[1.18] tracking-tight sm:text-3xl lg:text-4xl">
            Ready to turn your time into real income?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
            Sign up in under a minute. No credit card required. Most submissions are typically
            reviewed within 24 hours.
          </p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap">
            <Button
              asChild
              size="lg"
              className="group h-12 w-full gap-2 px-6 text-sm font-semibold shadow-md sm:w-auto"
            >
              <a href={buildFullPath("/sign-up")}>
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
              size="lg"
              className="h-12 w-full px-6 text-sm font-semibold sm:w-auto"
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
