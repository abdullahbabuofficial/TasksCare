import { useRef, useState, type FormEvent, type MouseEvent } from "react";
import {
  Mail,
  MapPin,
  Twitter,
  Facebook,
  Instagram,
  Linkedin,
  Github,
  Star,
  ExternalLink,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SOCIAL_LINKS,
  SUPPORT_EMAIL,
  shouldHandleClientNavigation,
  type SocialLinkId,
} from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { submitBlogSubscriptionRemote } from "@/lib/api/newsletterApi";
import { isValidEmail } from "@/lib/validators";
import { BrandLogo } from "../BrandLogo";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

interface SiteFooterProps {
  /** SPA navigation handler used by the parent `PublicSite`. */
  onNavigate: (path: string) => void;
}

interface FooterLink {
  label: string;
  href: string;
  /** When true, render as a normal anchor (external / mailto / tel). */
  external?: boolean;
}

interface FooterColumn {
  title: string;
  links: FooterLink[];
}

const COLUMNS: FooterColumn[] = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "/#how-it-works" },
      { label: "Tasks", href: "/#what-is-taskscare" },
      { label: "Prize events", href: "/#prize-milestones" },
      { label: "Refer & earn", href: "/blogs/three-level-referrals" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About us", href: "/about" },
      { label: "Blog", href: "/blogs" },
      { label: "Contact", href: "/contact" },
      {
        label: "Careers",
        href: `mailto:${SUPPORT_EMAIL}?subject=Careers%20at%20TasksCare`,
        external: true,
      },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Help & FAQ", href: "/#faq" },
      { label: "Withdrawal guide", href: "/blogs/how-to-withdraw-bkash-nagad-usdt" },
      { label: "Why escrow", href: "/blogs/why-escrow-funded" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Terms of service", href: "/terms" },
      { label: "Privacy policy", href: "/privacy" },
      { label: "Sign in", href: "/sign-in" },
      { label: "Create account", href: "/sign-up" },
    ],
  },
];

const SOCIAL_ICONS: Record<SocialLinkId, LucideIcon> = {
  facebook: Facebook,
  instagram: Instagram,
  twitter: Twitter,
  linkedin: Linkedin,
  github: Github,
};

const TRUSTPILOT_REVIEW_URL = "https://www.trustpilot.com/review/tasks.care";

const FOCUS_RING_CLASS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60";

function FooterNewsletterBar() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const inFlightRef = useRef(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlightRef.current) return;

    const normalized = email.trim().toLowerCase();
    if (!isValidEmail(normalized)) {
      setError("Please enter a valid email address.");
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    setError("");
    try {
      await submitBlogSubscriptionRemote(normalized);
      setSubscribed(true);
      setEmail("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not subscribe right now. Please try again shortly.",
      );
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-10 rounded-xl border border-border/70 bg-muted/35 p-4 sm:p-5 dark:border-white/[0.08]">
      {subscribed ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success/15 text-success-text">
              <CheckCircle2 className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">
                You&apos;re subscribed to TasksCare updates.
              </p>
              <p className="text-xs text-muted-foreground">
                We&apos;ll send payout guides, earning tips, and platform releases straight to your inbox.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="self-start sm:self-auto"
            onClick={() => {
              setSubscribed(false);
              setError("");
            }}
          >
            Add another email
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              Get earning guides &amp; payout updates
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              No spam — unsubscribe anytime.
            </p>
          </div>
          <form
            onSubmit={handleSubmit}
            noValidate
            className="w-full md:max-w-md"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label htmlFor="footer-newsletter-email" className="sr-only">
                Email address
              </label>
              <Input
                id="footer-newsletter-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError("");
                }}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "footer-newsletter-error" : undefined}
                disabled={submitting}
                className="h-11 flex-1"
              />
              <Button
                type="submit"
                loading={submitting}
                className="h-11 shrink-0 px-5 font-semibold"
              >
                Subscribe
              </Button>
            </div>
            {error && (
              <p
                id="footer-newsletter-error"
                role="alert"
                className="mt-1.5 text-xs font-medium text-destructive-text"
              >
                {error}
              </p>
            )}
          </form>
        </div>
      )}
    </div>
  );
}

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const handleInternalClick = (
    e: MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    if (!shouldHandleClientNavigation(e)) return;
    e.preventDefault();
    onNavigate(href);
  };

  const handleClick = (
    e: MouseEvent<HTMLAnchorElement>,
    link: FooterLink,
  ) => {
    if (link.external) return;
    handleInternalClick(e, link.href);
  };

  return (
    <footer className="mt-0 border-t border-border/60 bg-card pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]">
      <div className="mx-auto max-w-6xl px-4 pt-12 pb-[max(2rem,env(safe-area-inset-bottom,0px))] sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Brand block */}
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between lg:col-span-4 lg:flex-col lg:justify-start">
            <div className="min-w-0">
              <a
                href={buildFullPath("/")}
                onClick={(e) => handleInternalClick(e, "/")}
                className={cn(
                  "inline-flex items-center rounded-lg",
                  FOCUS_RING_CLASS,
                )}
                aria-label="TasksCare home"
              >
                <BrandLogo size="lg" />
              </a>
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
                Work smart. Earn more. Grow without limits. Real microtasks from trusted brands,
                with verified escrow-funded payouts, typically reviewed within 24 hours.
              </p>
              <div className="mt-5 space-y-1 text-xs text-muted-foreground">
                <p className="flex items-center gap-2">
                  <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                  <a
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-sm transition-colors hover:text-foreground md:min-h-8 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:py-1.5",
                      FOCUS_RING_CLASS,
                    )}
                    href={`mailto:${SUPPORT_EMAIL}`}
                  >
                    {SUPPORT_EMAIL}
                  </a>
                </p>
                <p className="flex items-center gap-2 py-1">
                  <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>Dhaka, Bangladesh</span>
                </p>
              </div>

              {SOCIAL_LINKS.length > 0 && (
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  {SOCIAL_LINKS.map(({ id, href, label }) => {
                    const Icon = SOCIAL_ICONS[id];
                    return (
                      <a
                        key={id}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${label} (opens in new tab)`}
                        className={cn(
                          "flex size-11 items-center justify-center rounded-lg border border-border/60 text-muted-foreground transition-colors [@media(pointer:fine)]:size-9",
                          "hover:border-primary/40 hover:bg-primary/5 hover:text-primary",
                          FOCUS_RING_CLASS,
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </a>
                    );
                  })}
                </div>
              )}
            </div>

            <a
              href={TRUSTPILOT_REVIEW_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(
                "flex w-full shrink-0 items-start gap-3 rounded-lg border border-[#00b67a]/50 bg-[#00b67a]/10 p-3 text-left transition-colors sm:max-w-xs",
                "hover:border-[#00b67a]/75 hover:bg-[#00b67a]/15",
                FOCUS_RING_CLASS,
              )}
            >
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-md bg-[#00b67a] text-[#0f172a]"
                aria-hidden="true"
              >
                <Star className="size-5 fill-current" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="flex items-start gap-1.5 text-sm font-semibold leading-snug text-foreground">
                  <span>Review us on Trustpilot</span>
                  <ExternalLink className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span className="sr-only"> (opens in new tab)</span>
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                  Share your TasksCare experience with future workers and agents.
                </span>
              </span>
            </a>
          </div>

          {/* Link columns */}
          <nav
            aria-label="Footer"
            className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8 lg:gap-6"
          >
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <p className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  {col.title}
                </p>
                <ul className="mt-3 space-y-0">
                  {col.links.map((link) => {
                    const opensNewTab = Boolean(
                      link.external && !link.href.startsWith("mailto:"),
                    );
                    const href = link.external
                      ? link.href
                      : buildFullPath(link.href);
                    return (
                      <li key={`${col.title}-${link.label}`}>
                        <a
                          href={href}
                          target={opensNewTab ? "_blank" : undefined}
                          rel={opensNewTab ? "noopener noreferrer" : undefined}
                          onClick={(e) => handleClick(e, link)}
                          className={cn(
                            "inline-flex min-h-11 items-center rounded-sm break-words text-sm text-muted-foreground transition-colors hover:text-foreground [@media(pointer:fine)]:min-h-8 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 [@media(pointer:coarse)]:py-1.5",
                            FOCUS_RING_CLASS,
                          )}
                        >
                          {link.label}
                          {opensNewTab && (
                            <span className="sr-only"> (opens in new tab)</span>
                          )}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <FooterNewsletterBar />

        <div className="mt-8 flex flex-col gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} TasksCare. All rights reserved.</p>
          <p className="flex items-center gap-1.5">
            <span
              className="inline-block size-1.5 rounded-full bg-success"
              aria-hidden="true"
            />
            Made with care in Bangladesh
          </p>
        </div>
      </div>
    </footer>
  );
}
