import { useMemo, type MouseEvent, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { SUPPORT_EMAIL, shouldHandleClientNavigation } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";

interface PublicTermsProps {
  onNavigate?: (path: string) => void;
}

const FOCUS_LINK_CLASS =
  "rounded-sm font-medium text-primary underline underline-offset-2 outline-none hover:text-primary/80 focus-visible:ring-[3px] focus-visible:ring-ring/50";

interface LegalSection {
  id: string;
  title: string;
  body: ReactNode[];
}

function buildSections(
  onInternalClick: (e: MouseEvent<HTMLAnchorElement>, path: string) => void,
): LegalSection[] {
  return [
  {
    id: "acceptance-of-terms",
    title: "1. Acceptance of terms",
    body: [
      'By accessing or using TasksCare (the "Service"), you agree to be bound by these Terms of Service. If you do not agree, please do not use the Service.',
      'We may revise these terms from time to time. We will post the most current version on this page and update the "Last updated" date.',
    ],
  },
  {
    id: "eligibility",
    title: "2. Eligibility",
    body: [
      "You must be at least 18 years old, or the age of majority in your jurisdiction, to use TasksCare.",
      "You agree to provide accurate, complete, and current information during registration and KYC verification. Providing false information may result in immediate account termination and forfeiture of any unwithdrawn balance.",
    ],
  },
  {
    id: "accounts-and-kyc",
    title: "3. Accounts and KYC",
    body: [
      "You are responsible for maintaining the confidentiality of your account credentials. You agree to notify us immediately of any unauthorised use of your account.",
      "TasksCare requires identity verification (national ID + selfie) before your first withdrawal. We retain KYC documents in encrypted storage and use them solely for verification, fraud prevention, and regulatory compliance.",
      "Each person may register only one TasksCare account. Operating multiple accounts is grounds for termination and balance forfeiture.",
    ],
  },
  {
    id: "tasks-and-submissions",
    title: "4. Tasks and submissions",
    body: [
      "When you submit work for a task, you confirm that the submission complies with the task's stated requirements and applicable laws.",
      "We review submissions in good faith but reserve the right to reject any submission that fails to meet the task requirements, contains fraudulent activity, or appears artificially generated.",
      "Approved submissions are credited to your TasksCare wallet from pre-funded escrow after approval. Rejected submissions are not paid; you may request a re-review by contacting support if you believe a rejection was made in error.",
    ],
  },
  {
    id: "escrow-and-payments",
    title: "5. Escrow and payments",
    body: [
      "All paying tasks are funded in advance via our escrow model — the agent (campaign creator) deposits the full reward pool before the task is published, enabling verified escrow-funded payouts for approved submissions.",
      "TasksCare does not charge workers any fees on completed-task earnings or wallet withdrawals. Payment-provider fees (e.g. mobile-wallet cash-out fees, blockchain network fees) may apply on the receiving side and are not within our control.",
      "Withdrawals follow platform-configured minimum and maximum limits and are subject to admin review for fraud prevention. We aim to process every withdrawal within 24–48 hours.",
    ],
  },
  {
    id: "prohibited-conduct",
    title: "6. Prohibited conduct",
    body: [
      "You agree not to: (a) use bots, scripts, or automated tools to complete tasks; (b) submit work that misrepresents the action taken (e.g. fake screenshots); (c) operate multiple accounts; (d) impersonate another person; (e) attempt to circumvent our anti-fraud or rate-limit systems.",
      "Violation of any of the above may result in immediate account suspension, balance forfeiture, and forwarding of evidence to law enforcement where applicable.",
    ],
  },
  {
    id: "referral-program",
    title: "7. Referral program",
    body: [
      "TasksCare operates an up to 3-level referral program. Commissions are calculated using platform-configured rates on approved-task earnings in your network and credited to your wallet.",
      "Self-referral, fake referrals, and circular referrals (creating chains for the sole purpose of generating commissions) are prohibited. Detected fraud results in commission forfeiture and possible account termination.",
    ],
  },
  {
    id: "intellectual-property",
    title: "8. Intellectual property",
    body: [
      "TasksCare and its logos, trademarks, and platform are the property of TasksCare. You may not copy, modify, or create derivative works of the Service without our written permission.",
      "You retain ownership of any content you submit, but grant us a worldwide, royalty-free licence to use, host, and display the submission solely for the purpose of operating and improving the Service.",
    ],
  },
  {
    id: "termination",
    title: "9. Termination",
    body: [
      "You may close your account at any time from Settings → Delete account. Closure suspends the account immediately and deletion is processed promptly after security/balance reconciliation, typically within 48 hours of confirmed request; backup logs purge within 90 days.",
      "We may suspend or terminate accounts that violate these terms, with or without prior notice. Where possible, any earned-but-unwithdrawn balance will be made available for withdrawal before termination, subject to anti-fraud review.",
    ],
  },
  {
    id: "disclaimer-of-warranties",
    title: "10. Disclaimer of warranties",
    body: [
      'The Service is provided "as is" and "as available" without warranties of any kind, express or implied. We do not guarantee uninterrupted availability, error-free operation, or that any specific task will be available or completable.',
      "We do not guarantee any specific level of earnings. Income depends on task availability, completion rate, and review outcomes.",
    ],
  },
  {
    id: "limitation-of-liability",
    title: "11. Limitation of liability",
    body: [
      "To the maximum extent permitted by law, TasksCare shall not be liable for indirect, incidental, special, consequential, or punitive damages arising from your use of the Service.",
      "Our aggregate liability for any direct damages shall not exceed the total earnings credited to your wallet in the 12 months preceding the claim.",
    ],
  },
  {
    id: "governing-law",
    title: "12. Governing law",
    body: [
      "These terms are governed by the laws of Bangladesh. Any dispute shall be resolved in the courts of Dhaka, Bangladesh.",
    ],
  },
  {
    id: "contact",
    title: "13. Contact",
    body: [
      <>
        Questions about these terms? Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className={`${FOCUS_LINK_CLASS} break-all`}>
          {SUPPORT_EMAIL}
        </a>{" "}
        or use the form on the{" "}
        <a
          href={buildFullPath("/contact")}
          onClick={(e) => onInternalClick(e, "/contact")}
          className={FOCUS_LINK_CLASS}
        >
          Contact page
        </a>
        .
      </>,
    ],
  },
  ];
}

function TocList({ sections }: { sections: LegalSection[] }) {
  return (
    <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
      {sections.map((s) => (
        <li key={s.id}>
          <a
            href={`#${s.id}`}
            className="inline-flex min-h-11 w-full items-center rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground outline-none transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 lg:min-h-8 lg:py-1"
          >
            {s.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function PublicTerms({ onNavigate }: PublicTermsProps) {
  const sections = useMemo(
    () =>
      buildSections((e, path) => {
        if (!onNavigate || !shouldHandleClientNavigation(e)) return;
        e.preventDefault();
        onNavigate(path);
      }),
    [onNavigate],
  );

  return (
    <div>
      <section className="border-b border-border/60 bg-gradient-to-br from-primary/[0.08] via-card to-secondary/[0.05]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <Badge
            variant="outline"
            className="border-primary/30 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary"
          >
            Legal
          </Badge>
          <h1 className="mt-3 text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl">
            Terms of service
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Last updated: 2 May 2026 · Please read these terms carefully before using TasksCare.
          </p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
          <details className="group rounded-2xl border border-border/80 bg-card shadow-xs print:hidden lg:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-6 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
              <span>On this page</span>
              <ChevronDown
                className="size-4 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <nav aria-label="On this page" className="border-t border-border/60 px-4 py-3">
              <TocList sections={sections} />
            </nav>
          </details>

          <nav
            aria-label="On this page"
            className="hidden rounded-2xl border border-border/80 bg-card p-6 shadow-xs print:hidden lg:sticky lg:top-20 lg:col-span-4 lg:block"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              On this page
            </p>
            <div className="mt-3">
              <TocList sections={sections} />
            </div>
          </nav>

          <Card className="gap-0 rounded-2xl border-border/80 p-6 shadow-xs lg:col-span-8">
            <div className="divide-y divide-border/50">
              {sections.map((s) => (
                <div key={s.id} className="py-6 first:pt-0 last:pb-0">
                  <h2
                    id={s.id}
                    className="scroll-mt-20 text-lg font-semibold tracking-tight"
                  >
                    {s.title}
                  </h2>
                  <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted-foreground">
                    {s.body.map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
