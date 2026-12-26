import { useMemo, type MouseEvent } from "react";
import { SUPPORT_EMAIL, shouldHandleClientNavigation } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import {
  LEGAL_INLINE_LINK_CLASS,
  LegalDocumentLayout,
  type LegalSection,
} from "./LegalDocumentLayout";

interface PublicTermsProps {
  onNavigate?: (path: string) => void;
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
        "You are responsible for maintaining the confidentiality of your account credentials. You agree to notify us immediately of any unauthorized use of your account.",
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
        "You retain ownership of any content you submit, but grant us a worldwide, royalty-free license to use, host, and display the submission solely for the purpose of operating and improving the Service.",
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
        <p key="contact-p">
          Questions about these terms? Email{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`} className={`${LEGAL_INLINE_LINK_CLASS} break-all`}>
            {SUPPORT_EMAIL}
          </a>{" "}
          or use the form on the{" "}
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
    <LegalDocumentLayout
      title="Terms of service"
      subtitle="Last updated: 2 May 2026 · Please read these terms carefully before using TasksCare."
      sections={sections}
      relatedLink={{
        label: "Read Privacy Policy",
        description: "How we protect your account, payouts, and encrypted KYC data.",
        href: "/privacy",
      }}
      onNavigate={onNavigate}
    />
  );
}
