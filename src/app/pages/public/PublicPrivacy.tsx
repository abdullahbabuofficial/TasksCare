import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "1. Information we collect",
    body: [
      "Account information: name, email address, password (stored hashed), phone number, optional address.",
      "KYC information: a photo of your government-issued ID and a selfie. This is encrypted at rest and used only for identity verification, fraud prevention, and regulatory compliance.",
      "Financial information: payment method details (mobile wallet number, bank details, or USDT address) you choose to save. Payment method credentials are stored only when you save them in Settings — we never store the raw credentials of any third-party account.",
      "Usage data: device, browser, IP address, pages viewed, tasks submitted, referral activity. We use this to operate the Service, prevent fraud, and improve the product.",
    ],
  },
  {
    title: "2. How we use your information",
    body: [
      "To provide and operate the Service: account access, task review, payment processing, customer support.",
      "To prevent fraud and abuse: detect multi-accounting, bot activity, and referral manipulation.",
      "To meet legal obligations: AML/KYC compliance, tax reporting where required.",
      "To improve the product: aggregate analytics on which tasks workers find easy or hard, where users get stuck. Aggregate analytics never identify you personally.",
    ],
  },
  {
    title: "3. How we share your information",
    body: [
      "With service providers: payment processors, cloud hosting (Supabase, Cloudflare), email delivery. These providers are contractually bound to use your data only for the purposes we specify.",
      "With law enforcement: only when compelled by valid legal process (subpoena, court order) or when we believe disclosure is necessary to prevent imminent harm.",
      "We never sell your personal data. We never share KYC documents with anyone outside our verification pipeline.",
    ],
  },
  {
    title: "4. Cookies and tracking",
    body: [
      "TasksCare uses essential cookies for authentication and session management. We use minimal first-party analytics to understand how the product is used in aggregate; you can opt out under Settings → Privacy → Allow analytics.",
      "We do not use third-party advertising trackers.",
    ],
  },
  {
    title: "5. Your rights",
    body: [
      "Access: request a copy of the data we hold about you. Use Settings → Privacy → Export my data, or email us.",
      "Correction: update most fields directly in Profile and Settings. For KYC corrections, contact support.",
      "Deletion: request permanent deletion of your account at any time via Settings → Delete account. Your account is suspended immediately and processed within 48 hours.",
      "Withdrawal of consent: you may revoke processing consent at any time by deleting your account.",
    ],
  },
  {
    title: "6. Data retention",
    body: [
      "We retain your personal data while your account is active. After account deletion, identifying data is removed within 90 days, except where retention is required by law (e.g. tax records, anti-fraud audit trails).",
      "KYC documents are retained for a minimum period required by Bangladeshi AML regulations and securely deleted thereafter.",
    ],
  },
  {
    title: "7. Security",
    body: [
      "We use industry-standard encryption in transit (TLS 1.2+) and at rest. Passwords are hashed with bcrypt-equivalent algorithms. KYC documents are stored in a private bucket with row-level access control.",
      "No system is perfectly secure. If we discover a breach affecting your data, we will notify you and the relevant authorities within 72 hours, as required by applicable law.",
    ],
  },
  {
    title: "8. International transfers",
    body: [
      "TasksCare's data is hosted in the Asia-Pacific region (Tokyo) by Supabase. If you access the Service from outside this region, your data may be transferred internationally for the purpose of providing the Service. We rely on standard contractual clauses where applicable.",
    ],
  },
  {
    title: "9. Children",
    body: [
      "TasksCare is not directed to children under 18. We do not knowingly collect data from minors. If you believe a minor has provided us with personal information, please contact us so we can delete it.",
    ],
  },
  {
    title: "10. Changes to this policy",
    body: [
      "We may update this Privacy Policy from time to time. Material changes will be communicated by email or in-app notification at least 7 days before they take effect.",
    ],
  },
  {
    title: "11. Contact",
    body: [
      "Questions about this policy or your data? Email privacy@taskscare.app or use the Contact page.",
    ],
  },
];

export function PublicPrivacy() {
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
            Privacy policy
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Last updated: 2 May 2026 · We respect your data. We&apos;ll never sell it.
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
