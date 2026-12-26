import { type MouseEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { shouldHandleClientNavigation } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { isAdminSubdomain } from "@/lib/siteUrl";
import { isNativeApp } from "@/lib/nativePlatform";
import { BrandLogo } from "./BrandLogo";
import { ThemeToggleButton } from "./ThemeToggleButton";

/**
 * Navigates between AuthenticatedApp and PublicSite via SPA history pushState +
 * popstate so public links (Home, Terms, Privacy, Support) transition without a
 * full page reload while respecting modifier clicks (Cmd/Ctrl/Shift/middle-click).
 */
export function navigateToPublicPath(
  e: MouseEvent<HTMLAnchorElement>,
  routePath: string,
): void {
  if (!shouldHandleClientNavigation(e)) return;
  e.preventDefault();
  const fullUrl = buildFullPath(routePath);
  window.history.pushState({}, "", fullUrl);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
}

const PUBLIC_FOOTER_LINKS = [
  { label: "Home", path: "/" },
  { label: "Terms", path: "/terms" },
  { label: "Privacy", path: "/privacy" },
  { label: "Support", path: "/contact" },
] as const;

export function AuthFooter({ className }: { className?: string }) {
  const showPublicLinks = !isAdminSubdomain() && !isNativeApp();

  return (
    <footer
      className={cn(
        "mx-auto flex w-full flex-col items-center gap-2 text-center text-xs text-muted-foreground",
        className,
      )}
    >
      {showPublicLinks && (
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center justify-center gap-x-1 gap-y-1">
          {PUBLIC_FOOTER_LINKS.map((item, idx) => (
            <span key={item.path} className="inline-flex items-center">
              {idx > 0 && (
                <span className="mx-1 text-muted-foreground/60" aria-hidden="true">
                  ·
                </span>
              )}
              <a
                href={buildFullPath(item.path)}
                onClick={(e) => navigateToPublicPath(e, item.path)}
                className="inline-flex min-h-9 items-center rounded-sm px-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                {item.label}
              </a>
            </span>
          ))}
        </nav>
      )}
      <p>© {new Date().getFullYear()} TasksCare. All rights reserved.</p>
    </footer>
  );
}

const MAX_WIDTH_CLASS: Record<"md" | "2xl" | "4xl", string> = {
  md: "max-w-md",
  "2xl": "max-w-2xl",
  "4xl": "max-w-4xl",
};

interface AuthCardShellProps {
  children: ReactNode;
  maxWidth?: "md" | "2xl" | "4xl";
  /** Optional subtle step badge displayed in the top bar (e.g. "Step 1 of 3"). */
  stepLabel?: string;
  /**
   * When true (default), wraps children in the mobile-first borderless-to-card
   * container. Set false for multi-card layouts like RoleSelection.
   */
  cardSurface?: boolean;
  /** Optional extra control placed in the top bar next to the theme toggle. */
  headerExtra?: ReactNode;
  className?: string;
}

/**
 * Unified mobile-first shell for standalone auth & onboarding steps
 * (OTPVerification, ForgotPassword, PasswordResetVerify, RoleSelection, KYCForm).
 *
 * On `< sm` phones the form sits borderless and edge-to-edge (reclaiming ~34px
 * of horizontal breathing room on 360px screens); on `sm+` viewports it elevates
 * into a clean rounded card.
 */
export function AuthCardShell({
  children,
  maxWidth = "md",
  stepLabel,
  cardSurface = true,
  headerExtra,
  className,
}: AuthCardShellProps) {
  const showPublicHomeLink = !isAdminSubdomain() && !isNativeApp();
  const widthClass = MAX_WIDTH_CLASS[maxWidth];

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-background pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] pt-[max(0.75rem,env(safe-area-inset-top,0px))] supports-[min-height:100dvh]:min-h-dvh sm:pb-[max(2rem,env(safe-area-inset-bottom,0px))] sm:pl-[max(1.5rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.5rem,env(safe-area-inset-right,0px))] sm:pt-[max(1.25rem,env(safe-area-inset-top,0px))]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-[3px] focus:ring-ring/50"
      >
        Skip to main content
      </a>

      <header
        className={cn(
          "mx-auto flex w-full shrink-0 items-center justify-between gap-2 pb-4 sm:pb-6",
          widthClass,
        )}
      >
        {showPublicHomeLink ? (
          <a
            href={buildFullPath("/")}
            aria-label="TasksCare home"
            onClick={(e) => navigateToPublicPath(e, "/")}
            className="-ml-1 inline-flex min-h-11 items-center rounded-lg px-1 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [@media(pointer:fine)]:min-h-9"
          >
            <BrandLogo size="sm" aria-hidden="true" />
          </a>
        ) : (
          <BrandLogo size="sm" />
        )}

        <div className="flex items-center gap-2">
          {stepLabel && (
            <span className="inline-flex items-center rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              {stepLabel}
            </span>
          )}
          {headerExtra}
          <ThemeToggleButton variant="outline" className="bg-card/80 backdrop-blur" />
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="my-auto flex w-full justify-center focus:outline-none"
      >
        {cardSurface ? (
          <div
            className={cn(
              "flex w-full flex-col gap-5 border-0 bg-transparent p-0 shadow-none sm:gap-6 sm:rounded-2xl sm:border sm:border-border/80 sm:bg-card sm:p-7 sm:shadow-sm",
              widthClass,
              className,
            )}
          >
            {children}
          </div>
        ) : (
          <div className={cn("w-full", widthClass, className)}>{children}</div>
        )}
      </main>

      <AuthFooter className={cn("shrink-0 pt-6 sm:pt-8", widthClass)} />
    </div>
  );
}
