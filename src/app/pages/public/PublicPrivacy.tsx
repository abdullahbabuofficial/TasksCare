import { useMemo, type MouseEvent, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { SUPPORT_EMAIL, shouldHandleClientNavigation } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";

interface PublicPrivacyProps {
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
    id: "information-we-collect",
    title: "1. Information we collect",
    body: [
      "Account information: name, email address, password (stored hashed), phone number, optional address.",
      "KYC information: a photo of your government-issued ID and a selfie. This is encrypted at rest and used only for identity verification, fraud prevention, and regulatory compliance.",
      "Financial information: payment method details (mobile wallet number, bank details, or USDT address) you choose to save. Payment method credentials are stored only when you save them in Settings — we never store the raw credentials of any third-party account.",
      "Usage data: device, browser, IP address, pages viewed, tasks submitted, referral activity. We use this to operate the Service, prevent fraud, and improve the product.",
    ],
  },
  {
    id: "how-we-use-your-information",
    title: "2. How we use your information",
    body: [
      "To provide and operate the Service: account access, task review, payment processing, customer support.",
      "To prevent fraud and abuse: detect multi-accounting, bot activity, and referral manipulation.",
      "To meet legal obligations: AML/KYC compliance, tax reporting where required.",
      "To improve the product: aggregate operational metrics on which tasks workers find easy or hard and where reliability issues occur. Aggregate metrics never identify you personally.",
    ],
  },
  {
    id: "how-we-share-your-information",
    title: "3. How we share your information",
    body: [
      "With service providers: payment processors, cloud hosting (Supabase, Cloudflare), email delivery. These providers are contractually bound to use your data only for the purposes we specify.",
      "With law enforcement: only when compelled by valid legal process (subpoena, court order) or when we believe disclosure is necessary to prevent imminent harm.",
      "We never sell your personal data. We never share KYC documents with anyone outside our verification pipeline.",
    ],
  },
  {
    id: "cookies-and-tracking",
    title: "4. Cookies and tracking",
    body: [
      "TasksCare uses essential browser storage and cookies required for authentication, session management, and security. We also collect basic first-party operational logs (such as request timestamps, device/browser details, and IP address) to keep the Service reliable and prevent abuse.",
      "We do not use third-party advertising trackers or sell browsing profiles.",
    ],
  },
  {
    id: "your-rights",
    title: "5. Your rights",
    body: [
      "Access: request a copy of the data we hold about you. Use Settings → Privacy → Export my data, or email us.",
      "Correction: update most fields directly in Profile and Settings. For KYC corrections, contact support.",
      "Deletion: request permanent deletion of your account at any time via Settings → Delete account. Closure suspends the account immediately and deletion is processed promptly after security/balance reconciliation, typically within 48 hours of confirmed request; backup logs purge within 90 days.",
      "Withdrawal of consent: you may revoke processing consent at any time by deleting your account.",
    ],
  },
  {
    id: "data-retention",
    title: "6. Data retention",
    body: [
      "We retain your personal data while your account is active. Deletion is processed promptly after security/balance reconciliation, typically within 48 hours of confirmed request; backup logs purge within 90 days, except where longer retention is required by law (e.g. tax records, anti-fraud audit trails).",
      "KYC documents are retained for a minimum period required by Bangladeshi AML regulations and securely deleted thereafter.",
    ],
  },
  {
    id: "security",
    title: "7. Security",
    body: [
      "We use industry-standard encryption in transit (TLS 1.2+) and at rest. Passwords are hashed with bcrypt-equivalent algorithms. KYC documents are stored in a private bucket with row-level access control.",
      "No system is perfectly secure. If we discover a breach affecting your data, we will notify you and the relevant authorities within 72 hours, as required by applicable law.",
    ],
  },
  {
    id: "international-transfers",
    title: "8. International transfers",
    body: [
      "TasksCare's data is hosted in the Asia-Pacific region (Tokyo) by Supabase. If you access the Service from outside this region, your data may be transferred internationally for the purpose of providing the Service. We rely on standard contractual clauses where applicable.",
    ],
  },
  {
    id: "children",
    title: "9. Children",
    body: [
      "TasksCare is not directed to children under 18. We do not knowingly collect data from minors. If you believe a minor has provided us with personal information, please contact us so we can delete it.",
    ],
  },
  {
    id: "changes-to-this-policy",
    title: "10. Changes to this policy",
    body: [
      "We may update this Privacy Policy from time to time. Material changes will be communicated by email or in-app notification at least 7 days before they take effect.",
    ],
  },
  {
    id: "contact",
    title: "11. Contact",
    body: [
      <>
        Questions about this policy or your data? Email{" "}
        <a href={`mailto:${SUPPORT_EMAIL}`} className={`${FOCUS_LINK_CLASS} break-all`}>
          {SUPPORT_EMAIL}
        </a>{" "}
        or use the{" "}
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

export function PublicPrivacy({ onNavigate }: PublicPrivacyProps) {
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
            Privacy policy
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Last updated: 2 May 2026 · We respect your data. We&apos;ll never sell it.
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
