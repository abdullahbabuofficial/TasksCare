import {
  Shield,
  Mail,
  MapPin,
  Twitter,
  Facebook,
  Instagram,
  Linkedin,
  Github,
} from "lucide-react";
import { cn } from "@/lib/utils";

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
      { label: "Tasks", href: "/sign-in" },
      { label: "Refer & earn", href: "/sign-up" },
      { label: "Prize events", href: "/sign-in" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About us", href: "/about" },
      { label: "Blog", href: "/blogs" },
      { label: "Contact", href: "/contact" },
      { label: "Careers", href: "mailto:careers@taskscare.app", external: true },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Help & FAQ", href: "/#faq" },
      { label: "Withdrawal guide", href: "/blogs/how-to-withdraw-bkash-nagad-usdt" },
      { label: "Why escrow", href: "/blogs/why-escrow-funded" },
      { label: "Three-level referrals", href: "/blogs/three-level-referrals" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Terms of service", href: "/terms" },
      { label: "Privacy policy", href: "/privacy" },
    ],
  },
];

const SOCIALS = [
  { Icon: Facebook,  href: "https://facebook.com",  label: "Facebook" },
  { Icon: Instagram, href: "https://instagram.com", label: "Instagram" },
  { Icon: Twitter,   href: "https://twitter.com",   label: "Twitter / X" },
  { Icon: Linkedin,  href: "https://linkedin.com",  label: "LinkedIn" },
  { Icon: Github,    href: "https://github.com",    label: "GitHub" },
] as const;

export function SiteFooter({ onNavigate }: SiteFooterProps) {
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>, link: FooterLink) => {
    if (link.external) return;
    if (link.href.startsWith("/sign-")) return; // let the browser do a real nav
    if (link.href.startsWith("/#")) {
      // Anchors: navigate to the page first, then smooth-scroll. We let the
      // browser handle hash navigation — works on all targets.
      return;
    }
    e.preventDefault();
    onNavigate(link.href);
  };

  return (
    <footer className="mt-16 border-t border-border/60 bg-card">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-12">
          {/* Brand block */}
          <div className="md:col-span-4">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate("/");
              }}
              className="inline-flex items-center gap-2 text-base font-semibold tracking-tight"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary-dark text-primary-foreground shadow-sm">
                <Shield className="size-4" />
              </span>
              TasksCare
            </a>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted-foreground">
              Work smart. Earn more. Grow without limits. Real microtasks from trusted brands,
              paid into your wallet within minutes.
            </p>
            <div className="mt-5 space-y-1.5 text-xs text-muted-foreground">
              <p className="flex items-center gap-2">
                <Mail className="size-3.5 shrink-0" />
                <a
                  className="hover:text-foreground"
                  href="mailto:hello@taskscare.app"
                >
                  hello@taskscare.app
                </a>
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="size-3.5 shrink-0" />
                Dhaka, Bangladesh
              </p>
            </div>

            <div className="mt-5 flex items-center gap-2">
              {SOCIALS.map(({ Icon, href, label }) => (
                <a
                  key={href}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={label}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-lg border border-border/60 text-muted-foreground transition-colors",
                    "hover:border-primary/40 hover:bg-primary/5 hover:text-primary",
                  )}
                >
                  <Icon className="size-4" />
                </a>
              ))}
            </div>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-6 md:col-span-8 md:grid-cols-4">
            {COLUMNS.map((col) => (
              <div key={col.title}>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                  {col.title}
                </h4>
                <ul className="mt-3 space-y-2.5">
                  {col.links.map((link) => (
                    <li key={`${col.title}-${link.label}`}>
                      <a
                        href={link.href}
                        target={link.external ? "_blank" : undefined}
                        rel={link.external ? "noopener noreferrer" : undefined}
                        onClick={(e) => handleClick(e, link)}
                        className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} TasksCare. All rights reserved.</p>
          <p className="flex items-center gap-1.5">
            <span className="inline-block size-1.5 rounded-full bg-success" />
            Made with care in Bangladesh
          </p>
        </div>
      </div>
    </footer>
  );
}
