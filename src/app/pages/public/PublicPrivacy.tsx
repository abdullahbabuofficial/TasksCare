import { useMemo, type MouseEvent } from "react";
import { SUPPORT_EMAIL, shouldHandleClientNavigation } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import {
  LEGAL_INLINE_LINK_CLASS,
  LegalDocumentLayout,
  type LegalSection,
} from "./LegalDocumentLayout";

interface PublicPrivacyProps {
  onNavigate?: (path: string) => void;
}

function buildSections(
  onInternalClick: (e: MouseEvent<HTMLAnchorElement>, path: string) => void,
): LegalSection[] {
  return [
    {
      id: "information-we-collect",
      title: "1. Information we collect",
      body: [
        <ul key="collect-list" className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="font-semibold text-foreground">Account information:</strong> name,
            email address, password (stored hashed), phone number, and optional address.
          </li>
          <li>
            <strong className="font-semibold text-foreground">KYC information:</strong> a photo of
            your government-issued ID and a selfie. This is encrypted at rest and used only for
            identity verification, fraud prevention, and regulatory compliance.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Financial information:</strong>{" "}
            payment method details (mobile wallet number, bank details, or USDT address) you choose
            to save. Payment details are stored only when you save them in Settings — we never store
            the raw credentials of any third-party account.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Usage data:</strong> device, browser,
            IP address, pages viewed, tasks submitted, and referral activity. We use this to operate
            the Service, prevent fraud, and improve reliability.
          </li>
        </ul>,
      ],
    },
    {
      id: "how-we-use-your-information",
      title: "2. How we use your information",
      body: [
        <ul key="use-list" className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="font-semibold text-foreground">
              Provide and operate the Service:
            </strong>{" "}
            account access, task review, payment processing, and human customer support.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Prevent fraud and abuse:</strong>{" "}
            detect multi-accounting, bot activity, and referral manipulation.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Meet legal obligations:</strong>{" "}
            AML/KYC compliance and tax reporting where required by law.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Improve the product:</strong>{" "}
            aggregate operational metrics on task clarity and platform reliability. Aggregate
            metrics never identify you personally.
          </li>
        </ul>,
      ],
    },
    {
      id: "how-we-share-your-information",
      title: "3. How we share your information",
      body: [
        <ul key="share-list" className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="font-semibold text-foreground">With service providers:</strong>{" "}
            payment processors, cloud hosting (Supabase, Cloudflare), and email delivery providers
            that are contractually bound to use your data only for specified purposes.
          </li>
          <li>
            <strong className="font-semibold text-foreground">With law enforcement:</strong> only
            when compelled by valid legal process (subpoena or court order) or when disclosure is
            necessary to prevent imminent harm.
          </li>
        </ul>,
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
        <ul key="rights-list" className="list-disc space-y-2.5 pl-5">
          <li>
            <strong className="font-semibold text-foreground">Access:</strong> request a copy of the
            data we hold about you via Settings → Privacy → Export my data, or by emailing support.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Correction:</strong> update most
            fields directly in Profile and Settings. For KYC corrections, contact support.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Deletion:</strong> request permanent
            deletion of your account at any time via Settings → Delete account. Closure suspends the
            account immediately and deletion is processed promptly after security and balance
            reconciliation, typically within 48 hours of confirmed request; backup logs purge within
            90 days.
          </li>
          <li>
            <strong className="font-semibold text-foreground">Withdrawal of consent:</strong> you
            may revoke processing consent at any time by deleting your account.
          </li>
        </ul>,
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
        <p key="contact-p">
          Questions about this policy or your data? Email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className={`${LEGAL_INLINE_LINK_CLASS} break-all`}>
            {SUPPORT_EMAIL}
          </a>{" "}
          or use the{" "}
          <a
            href={buildFullPath("/contact")}
            onClick={(e) => onInternalClick(e, "/contact")}
            className={LEGAL_INLINE_LINK_CLASS}
          >
            Contact page
          </a>
          .
        </p>,
      ],
    },
  ];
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
    <LegalDocumentLayout
      title="Privacy policy"
      subtitle="Last updated: 2 May 2026 · We respect your data. We'll never sell it."
      sections={sections}
      relatedLink={{
        label: "Read Terms of Service",
        description: "Account rules, escrow guarantees, referrals, and platform policies.",
        href: "/terms",
      }}
      onNavigate={onNavigate}
    />
  );
}
