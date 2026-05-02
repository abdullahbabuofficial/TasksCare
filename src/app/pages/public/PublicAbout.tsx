import {
  ArrowRight,
  Compass,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Users,
  TrendingUp,
} from "lucide-react";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";

interface PublicAboutProps {
  onNavigate: (path: string) => void;
}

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
    body: "We respond, not a chatbot. KYC, withdrawals, disputes — a real person answers.",
  },
  {
    icon: Compass,
    accent: "bg-info/10 text-info",
    title: "Local first, global ready",
    body: "Bangladeshi mobile wallets at the core, USDT for the world, and a roadmap that respects both.",
  },
  {
    icon: Sparkles,
    accent: "bg-warning/10 text-warning",
    title: "Earned, not gamified",
    body: "No fake points, no surveys-for-pennies. Real money for real work, paid the same minute it clears review.",
  },
];

const MILESTONES = [
  { year: "2025", title: "TasksCare launches", body: "Founded in Dhaka with a single goal: pay workers fairly, on time, every time." },
  { year: "2026 Q1", title: "Escrow money flow", body: "Database-level escrow rolled out — campaigns can no longer go live without funded budgets." },
  { year: "2026 Q2", title: "Seven payment methods", body: "Added Rocket, Upay, USDT TRC20 and ERC20 alongside bKash, Nagad and bank transfer." },
  { year: "Today", title: "Prize milestones", body: "Real-world prizes shipped to top earners — vouchers, gear, smartphones." },
];

export function PublicAbout({ onNavigate }: PublicAboutProps) {
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06]">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_60%_60%_at_50%_-20%,hsl(var(--primary)/0.15),transparent)]" />
        <div className="relative mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-20">
          <Badge
            variant="outline"
            className="border-primary/30 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary"
          >
            About us
          </Badge>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            Real income for real work — without the fine print.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            TasksCare is a microtask marketplace built in Bangladesh, for Bangladesh first, with a
            global wallet for everyone else. We started because most "earn online" platforms
            either don&apos;t pay, pay late, or pay in points you can&apos;t cash out. We built the
            opposite of all three.
          </p>
        </div>
      </section>

      {/* Mission */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
              Our mission
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Make freelance income simple, fair, and instant.
            </h2>
          </div>
          <div className="lg:col-span-7">
            <p className="text-base leading-relaxed text-muted-foreground">
              For most workers in our region, "freelancing" still means waiting two weeks for a
              client to release a payment, dealing with platforms that take 20% off the top, or
              chasing a buyer who ghosted after the work was done. We think that&apos;s broken.
            </p>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              We built TasksCare around a single principle: <span className="font-semibold text-foreground">if a campaign is live, the money is already on the platform</span>. That one
              guarantee changes everything — workers stop hedging, agents stop making excuses, and
              the whole ecosystem becomes about doing good work and being paid for it.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                size="lg"
                className="gap-2 shadow-sm"
                onClick={() => (window.location.href = "/sign-up")}
              >
                Join us
                <ArrowRight className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => onNavigate("/contact")}
              >
                Talk to the team
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="border-y border-border/60 bg-card/50">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
              What we believe
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Four principles we don&apos;t compromise on.
            </h2>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:gap-6">
            {VALUES.map((v) => {
              const Icon = v.icon;
              return (
                <Card key={v.title} className="rounded-2xl border-border/60 p-6">
                  <span
                    className={`inline-flex size-11 items-center justify-center rounded-xl ${v.accent}`}
                  >
                    <Icon className="size-5" strokeWidth={2.25} />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight">{v.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{v.body}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* Milestones */}
      <section className="mx-auto w-full max-w-4xl px-4 py-16 sm:px-6 sm:py-20">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
            Our journey
          </p>
          <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            From a small Dhaka launch to a global wallet.
          </h2>
        </div>

        <ol className="mt-10 space-y-5 border-l-2 border-primary/20 pl-6">
          {MILESTONES.map((m) => (
            <li key={m.year} className="relative">
              <span className="absolute -left-[31px] top-1 flex size-4 items-center justify-center rounded-full border-2 border-primary bg-card" />
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                {m.year}
              </p>
              <p className="mt-0.5 text-base font-semibold tracking-tight">{m.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{m.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* By the numbers */}
      <section className="border-t border-border/60 bg-card/50">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">
              By the numbers
            </p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              Trusted by thousands.
            </h2>
          </div>
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { icon: Users, value: "12k+", label: "Active workers" },
              { icon: TrendingUp, value: "180k+", label: "Tasks completed" },
              { icon: ShieldCheck, value: "100%", label: "Escrow-funded" },
              { icon: Sparkles, value: "৳3.2 Cr+", label: "Paid out" },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.label}
                  className="rounded-2xl border border-border/60 bg-card p-5 text-center"
                >
                  <Icon className="mx-auto size-5 text-primary" />
                  <p className="mt-3 text-2xl font-semibold tabular-nums tracking-tight">{s.value}</p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    {s.label}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-4xl px-4 py-16 text-center sm:px-6 sm:py-20">
        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Ready to start earning the right way?
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted-foreground">
          Free to join. No credit card. Withdraw your first earnings within 48 hours of approval.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button
            size="lg"
            className="gap-2 shadow-sm"
            onClick={() => (window.location.href = "/sign-up")}
          >
            Get started — it&apos;s free
            <ArrowRight className="size-4" />
          </Button>
          <Button variant="outline" size="lg" onClick={() => onNavigate("/blogs")}>
            Read the blog
          </Button>
        </div>
      </section>
    </div>
  );
}
