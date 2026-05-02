import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "1. Acceptance of terms",
    body: [
      "By accessing or using TasksCare (the \"Service\"), you agree to be bound by these Terms of Service. If you do not agree, please do not use the Service.",
      "We may revise these terms from time to time. We will post the most current version on this page and update the \"Last updated\" date.",
    ],
  },
  {
    title: "2. Eligibility",
    body: [
      "You must be at least 18 years old, or the age of majority in your jurisdiction, to use TasksCare.",
      "You agree to provide accurate, complete, and current information during registration and KYC verification. Providing false information may result in immediate account termination and forfeiture of any unwithdrawn balance.",
    ],
  },
  {
    title: "3. Accounts and KYC",
    body: [
      "You are responsible for maintaining the confidentiality of your account credentials. You agree to notify us immediately of any unauthorised use of your account.",
      "TasksCare requires identity verification (national ID + selfie) before your first withdrawal. We retain KYC documents in encrypted storage and use them solely for verification, fraud prevention, and regulatory compliance.",
      "Each person may register only one TasksCare account. Operating multiple accounts is grounds for termination and balance forfeiture.",
    ],
  },
  {
    title: "4. Tasks and submissions",
    body: [
      "When you submit work for a task, you confirm that the submission complies with the task's stated requirements and applicable laws.",
      "We review submissions in good faith but reserve the right to reject any submission that fails to meet the task requirements, contains fraudulent activity, or appears artificially generated.",
      "Approved submissions are credited to your TasksCare wallet immediately. Rejected submissions are not paid; you may request a re-review by contacting support if you believe a rejection was made in error.",
    ],
  },
  {
    title: "5. Escrow and payments",
    body: [
      "All paying tasks are funded in advance via our escrow model — the agent (campaign creator) deposits the full reward pool before the task is published. This guarantees that approved submissions can be paid immediately from a pre-funded balance.",
      "TasksCare does not charge workers any fees on completed-task earnings or wallet withdrawals. Payment-provider fees (e.g. mobile-wallet cash-out fees, blockchain network fees) may apply on the receiving side and are not within our control.",
      "Withdrawals are subject to admin review for fraud prevention. We aim to process every withdrawal within 24-48 hours.",
    ],
  },
  {
    title: "6. Prohibited conduct",
    body: [
      "You agree not to: (a) use bots, scripts, or automated tools to complete tasks; (b) submit work that misrepresents the action taken (e.g. fake screenshots); (c) operate multiple accounts; (d) impersonate another person; (e) attempt to circumvent our anti-fraud or rate-limit systems.",
      "Violation of any of the above may result in immediate account suspension, balance forfeiture, and forwarding of evidence to law enforcement where applicable.",
    ],
  },
  {
    title: "7. Referral program",
    body: [
      "TasksCare operates a three-level referral program. Commissions are paid as a percentage of approved-task earnings of your network and credited to your wallet automatically.",
      "Self-referral, fake referrals, and circular referrals (creating chains for the sole purpose of generating commissions) are prohibited. Detected fraud results in commission forfeiture and possible account termination.",
    ],
  },
  {
    title: "8. Intellectual property",
    body: [
      "TasksCare and its logos, trademarks, and platform are the property of TasksCare. You may not copy, modify, or create derivative works of the Service without our written permission.",
      "You retain ownership of any content you submit, but grant us a worldwide, royalty-free licence to use, host, and display the submission solely for the purpose of operating and improving the Service.",
    ],
  },
  {
    title: "9. Termination",
    body: [
      "You may close your account at any time from Settings → Delete account. Closure suspends the account immediately and queues it for permanent deletion within 48 hours.",
      "We may suspend or terminate accounts that violate these terms, with or without prior notice. Where possible, any earned-but-unwithdrawn balance will be made available for withdrawal before termination, subject to anti-fraud review.",
    ],
  },
  {
    title: "10. Disclaimer of warranties",
    body: [
      "The Service is provided \"as is\" and \"as available\" without warranties of any kind, express or implied. We do not guarantee uninterrupted availability, error-free operation, or that any specific task will be available or completable.",
      "We do not guarantee any specific level of earnings. Income depends on task availability, completion rate, and review outcomes.",
    ],
  },
  {
    title: "11. Limitation of liability",
    body: [
      "To the maximum extent permitted by law, TasksCare shall not be liable for indirect, incidental, special, consequential, or punitive damages arising from your use of the Service.",
      "Our aggregate liability for any direct damages shall not exceed the total earnings credited to your wallet in the 12 months preceding the claim.",
    ],
  },
  {
    title: "12. Governing law",
    body: [
      "These terms are governed by the laws of Bangladesh. Any dispute shall be resolved in the courts of Dhaka, Bangladesh.",
    ],
  },
  {
    title: "13. Contact",
    body: [
      "Questions about these terms? Email hello@taskscare.app or use the form on the Contact page.",
    ],
  },
];

export function PublicTerms() {
  return (
    <div>
      <section className="border-b border-border/60 bg-card/50">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
          <Badge
            variant="outline"
            className="border-primary/30 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary"
          >
            Legal
          </Badge>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Terms of service
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Last updated: 2 May 2026 · Plain-language summaries below the legal text where helpful.
          </p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
        <Card className="rounded-2xl border-border/60 p-6 sm:p-8">
          <div className="space-y-8">
            {SECTIONS.map((s) => (
              <div key={s.title}>
                <h2 className="text-base font-semibold tracking-tight">{s.title}</h2>
                <div className="mt-2 space-y-3 text-sm leading-relaxed text-muted-foreground">
                  {s.body.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </section>
    </div>
  );
}
