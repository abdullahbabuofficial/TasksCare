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

interface PublicHomeProps {
  onNavigate: (path: string) => void;
}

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
      "Every campaign budget is reserved before the task goes live. The moment your submission is approved, the money is already there.",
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
    body: "Approved within 24h. Withdraw to bKash, Nagad, Rocket, Upay, bank or USDT.",
  },
];

const STATS = [
  { value: "৳3.2 Cr+", label: "Paid to workers" },
  { value: "180k+", label: "Tasks completed" },
  { value: "24h", label: "Avg review time" },
  { value: "7", label: "Withdrawal methods" },
];

const FAQS: { q: string; a: string }[] = [
  {
    q: "Is TasksCare really free?",
    a: "Yes. Creating an account, completing tasks, and withdrawing your earnings are 100% free. We make money from agents (clients) who post the campaigns — never from workers.",
  },
  {
    q: "How quickly do I get paid?",
    a: "Submissions are reviewed within 24 hours. Once approved, the reward lands in your TasksCare wallet immediately. Withdrawals to mobile wallets typically clear within 24–48 hours after admin review.",
  },
  {
    q: "Do I need KYC verification?",
    a: "Yes. We require a one-time identity check (national ID + selfie) before your first withdrawal. This is what keeps the platform safe — and lets us guarantee no scam-buyer can drain the wallet.",
  },
  {
    q: "What payment methods do you support?",
    a: "Seven methods today: bKash, Nagad, Rocket, Upay, bank transfer (any Bangladeshi bank), USDT on TRON (TRC20), and USDT on Ethereum (ERC20). Minimum withdrawal is $5.",
  },
  {
    q: "What is escrow and why does it matter?",
    a: "Every campaign budget is locked from the agent's wallet at task creation. The money is gone from the agent's available balance the moment the task goes live. So when your submission is approved, the platform pays you from a pool we already hold — never an IOU.",
  },
  {
    q: "How do referrals work?",
    a: "Three levels: 20% from your direct referrals (Level 1), 5% from their referrals (Level 2), and 2% one tier deeper (Level 3). It's a small percentage of every approved task across your network — for as long as they stay active.",
  },
  {
    q: "Can I withdraw outside Bangladesh?",
    a: "Yes — we support USDT (TRC20 and ERC20) for global workers. Mobile wallets and bank transfers are Bangladesh-only.",
  },
  {
    q: "Is there a minimum withdrawal?",
    a: "$5 USD (≈ ৳600). There is no maximum, although bank transfers are the most efficient choice for amounts above $50.",
  },
];

export function PublicHome({ onNavigate }: PublicHomeProps) {
  return (
    <div className="flex flex-col">
      {/* ────────────────────────── Hero ─────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-[radial-gradient(ellipse_60%_60%_at_50%_-10%,hsl(var(--primary)/0.15),transparent)]" />

        <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-14 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-12 lg:gap-12 lg:pb-24 lg:pt-24">
          <div className="lg:col-span-7">
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary"
            >
              Earn from anywhere
            </Badge>
            <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Work Smart.
              <br />
              Earn More.
              <br />
              <span className="bg-gradient-to-br from-primary via-primary-dark to-secondary bg-clip-text text-transparent">
                Grow Without Limits.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Join a trusted platform where freelancers complete simple microtasks, earn real
              rewards, and build a steady income stream — all in one place. Every campaign is
              escrow-funded, so your work is paid the moment it&apos;s approved.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                className="group h-12 gap-2 px-6 text-sm font-semibold shadow-md"
                onClick={() => (window.location.href = "/sign-up")}
              >
                Get started — it&apos;s free
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="h-12 px-6 text-sm font-semibold"
                onClick={() => (window.location.href = "/sign-in")}
              >
                Sign in
              </Button>
            </div>

            <ul className="mt-7 grid max-w-lg gap-2.5 text-sm text-muted-foreground sm:grid-cols-2">
              {[
                "No credit card needed",
                "Withdraw from $5",
                "24h average review",
                "Three-level referral commissions",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative hidden lg:col-span-5 lg:block">
            <div className="relative aspect-[4/5] overflow-hidden rounded-3xl shadow-2xl ring-1 ring-border/60">
              <img
                src="/auth-hero.jpg"
                alt="A worker earning on TasksCare from her phone"
                className="h-full w-full object-cover"
                loading="eager"
                decoding="async"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-card/80 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 rounded-2xl border border-white/30 bg-card/80 p-4 backdrop-blur-md">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-success/15 text-success">
                    <Wallet className="size-5" />
                  </span>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Today&apos;s earnings
                    </p>
                    <p className="text-lg font-semibold tabular-nums">$12.40</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] text-muted-foreground">
                  <div>
                    <p className="font-semibold tabular-nums text-foreground">9</p>
                    <p>tasks</p>
                  </div>
                  <div>
                    <p className="font-semibold tabular-nums text-foreground">7</p>
                    <p>day streak</p>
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

        {/* Stats strip */}
        <div className="border-t border-b border-border/60 bg-card/50 backdrop-blur">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-2 px-4 py-5 sm:grid-cols-4 sm:px-6 sm:py-6">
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
      <section id="what-is-taskscare" className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
            What is TasksCare
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            A microtask marketplace built for real income — not a points game.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground">
            We connect everyday workers with brands and agencies that need real human attention —
            social engagements, app testing, content moderation, surveys. Every campaign is
            paid in real money, sourced from a pre-funded escrow pool.
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {FEATURE_CARDS.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="rounded-2xl border-border/60 p-6">
                <span
                  className={`inline-flex size-11 items-center justify-center rounded-xl ${f.accent}`}
                >
                  <Icon className="size-5" strokeWidth={2.25} />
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
        className="border-y border-border/60 bg-gradient-to-b from-card to-card/40"
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
              How it works
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              From sign-up to first payout in under a day.
            </h2>
          </div>

          <ol className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.title}
                  className="relative rounded-2xl border border-border/60 bg-card p-5 shadow-sm"
                >
                  <span className="absolute -top-3 left-5 inline-flex size-7 items-center justify-center rounded-full bg-primary text-xs font-bold tabular-nums text-primary-foreground shadow ring-4 ring-background">
                    {i + 1}
                  </span>
                  <span className="mt-2 inline-flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" strokeWidth={2.25} />
                  </span>
                  <p className="mt-3 text-base font-semibold tracking-tight">{step.title}</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* ────────────── Payment methods strip ───────────── */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="rounded-3xl border border-border/60 bg-card p-6 sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
                Withdraw your way
              </p>
              <h3 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                Seven methods. One wallet.
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Cash out to a Bangladeshi mobile wallet, a bank account, or stablecoins on TRON or
                Ethereum. Minimum $5. Most withdrawals clear within 24-48 hours.
              </p>
            </div>
            <div className="lg:col-span-8">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4">
                {PAYMENT_METHODS.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col items-center gap-2 rounded-xl border border-border/60 bg-card p-4 transition-colors hover:border-primary/40"
                  >
                    <PaymentMethodIcon method={m} className="size-12" />
                    <p className="text-center text-xs font-medium leading-tight">{m.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────── Prize milestones teaser ────────── */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
        <Card className="overflow-hidden rounded-3xl border-border/60 p-0">
          <div className="grid items-center gap-6 bg-gradient-to-br from-violet-700 via-fuchsia-600 to-rose-500 p-6 text-white sm:p-10 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-8">
              <Badge
                variant="outline"
                className="border-white/30 bg-white/10 text-[10px] font-semibold uppercase tracking-wider text-white"
              >
                Bonus rewards
              </Badge>
              <h3 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                Unlock real-world prizes as you complete tasks.
              </h3>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/85">
                Every approved task counts towards a milestone. Hit the threshold and the prize —
                smartphones, vouchers, gear — ships to your door, in addition to your cash
                earnings. No purchase, no random draws.
              </p>
              <div className="mt-5">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-11 gap-2 border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                  onClick={() => (window.location.href = "/sign-up")}
                >
                  Start earning prizes
                  <Trophy className="size-4" />
                </Button>
              </div>
            </div>
            <div className="lg:col-span-4">
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {[
                  { count: "50", label: "Voucher" },
                  { count: "200", label: "Gear pack" },
                  { count: "500", label: "Smartphone" },
                ].map((p) => (
                  <div
                    key={p.label}
                    className="rounded-2xl border border-white/30 bg-white/10 p-3 text-center backdrop-blur-sm"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
                      {p.count} tasks
                    </p>
                    <p className="mt-1 text-sm font-semibold">{p.label}</p>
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
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Trust built into every layer.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {[
              {
                icon: ShieldCheck,
                title: "No payment risk",
                body: "Escrow at the database level — campaigns can't go live without funding the full pool.",
              },
              {
                icon: Zap,
                title: "Fast review",
                body: "Most submissions reviewed within 24 hours. Approved? You're paid the same minute.",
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
                  className="flex items-start gap-4 rounded-2xl border border-border/60 bg-card p-5"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" strokeWidth={2.25} />
                  </span>
                  <div>
                    <p className="font-semibold tracking-tight">{b.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{b.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─────────────────────── FAQ ─────────────────────── */}
      <section id="faq" className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
            Frequently asked
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Common questions, answered honestly.
          </h2>
        </div>
        <Accordion type="single" collapsible className="mt-8 space-y-2">
          {FAQS.map((f, i) => (
            <AccordionItem
              key={i}
              value={`q-${i}`}
              className="overflow-hidden rounded-xl border border-border/60 bg-card px-4"
            >
              <AccordionTrigger className="text-left text-sm font-semibold hover:no-underline">
                {f.q}
              </AccordionTrigger>
              <AccordionContent className="text-sm leading-relaxed text-muted-foreground">
                {f.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <p className="mt-8 text-center text-sm text-muted-foreground">
          Still have a question?{" "}
          <button
            className="font-medium text-primary underline-offset-2 hover:underline"
            onClick={() => onNavigate("/contact")}
          >
            Contact us
          </button>
          .
        </p>
      </section>

      {/* ────────────────── Final CTA band ───────────────── */}
      <section className="border-t border-border/60 bg-gradient-to-br from-primary/[0.06] via-card to-secondary/[0.05]">
        <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-20">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Ready to turn your time into real income?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
            Sign up in under a minute. No credit card. Withdraw your first earnings to bKash within
            48 hours.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Button
              size="lg"
              className="group h-12 gap-2 px-6 text-sm font-semibold shadow-md"
              onClick={() => (window.location.href = "/sign-up")}
            >
              Create my free account
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="h-12 px-6 text-sm font-semibold"
              onClick={() => onNavigate("/blogs")}
            >
              Read the blog first
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
