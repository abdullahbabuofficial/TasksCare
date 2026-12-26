import { useEffect, useState, type MouseEvent } from "react";
import {
  Menu,
  X,
  ArrowRight,
  Home,
  Info,
  BookOpen,
  Mail,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { Button } from "../ui/button";
import { BrandLogo } from "../BrandLogo";
import { ThemeToggleButton } from "../ThemeToggleButton";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "../ui/sheet";
import { cn } from "@/lib/utils";
import { shouldHandleClientNavigation, stripBasePath } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";

/** Public marketing top nav. Renders inside `PublicSite`'s shell. */
export interface PublicNavItem {
  label: string;
  href: string;
  description: string;
  icon: LucideIcon;
}

const NAV_ITEMS: PublicNavItem[] = [
  { label: "Home", href: "/", description: "Overview & highlights", icon: Home },
  { label: "About", href: "/about", description: "Mission & escrow", icon: Info },
  { label: "Blog", href: "/blogs", description: "Guides & updates", icon: BookOpen },
  { label: "Contact", href: "/contact", description: "Support & inquiries", icon: Mail },
];

export interface SiteHeaderProps {
  /** Path of the current public route (used to highlight the active link). */
  currentPath: string;
  /** Programmatic navigation (uses pushState — no full reload). */
  onNavigate: (path: string) => void;
  /** When true, show a single Dashboard CTA instead of Sign in + Get started. */
  isSignedIn?: boolean;
}

export function SiteHeader({
  currentPath,
  onNavigate,
  isSignedIn = false,
}: SiteHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const normalizedCurrent = stripBasePath(currentPath);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mql = window.matchMedia("(min-width: 768px)");
    const handleChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setMobileOpen(false);
      }
    };
    if (mql.matches) {
      setMobileOpen(false);
    }
    mql.addEventListener("change", handleChange);
    return () => mql.removeEventListener("change", handleChange);
  }, []);

  const isNavItemActive = (href: string) =>
    href === "/"
      ? normalizedCurrent === "/"
      : normalizedCurrent === href || normalizedCurrent.startsWith(`${href}/`);

  const handleInternalClick = (
    e: MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    if (!shouldHandleClientNavigation(e)) return;
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(href);
  };

  const primaryCtaPath = isSignedIn ? "/sign-in" : "/sign-up";
  const primaryCtaLabel = isSignedIn ? "Dashboard" : "Get started";

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-card/85 pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] backdrop-blur-md">
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 lg:gap-4">
          <a
            href={buildFullPath("/")}
            onClick={(e) => handleInternalClick(e, "/")}
            aria-label="TasksCare home"
            className="flex min-h-11 min-w-0 shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <BrandLogo
              size="sm"
              imageClassName="lg:size-9"
              wordmarkClassName="lg:text-[21px]"
            />
          </a>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = isNavItemActive(item.href);
              return (
                <a
                  key={item.href}
                  href={buildFullPath(item.href)}
                  onClick={(e) => handleInternalClick(e, item.href)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-lg px-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 [@media(pointer:coarse)]:min-h-11 lg:px-3",
                    isActive
                      ? "bg-primary/10 font-semibold text-primary"
                      : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="hidden shrink-0 items-center gap-1.5 md:flex lg:gap-2">
            <ThemeToggleButton />
            {isSignedIn ? (
              <Button
                asChild
                size="default"
                className="gap-1.5 whitespace-nowrap px-3.5 text-sm font-semibold shadow-sm"
              >
                <a
                  href={buildFullPath("/sign-in")}
                  onClick={(e) => handleInternalClick(e, "/sign-in")}
                >
                  Dashboard
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </a>
              </Button>
            ) : (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="default"
                  className="whitespace-nowrap px-3 text-sm font-medium"
                >
                  <a
                    href={buildFullPath("/sign-in")}
                    onClick={(e) => handleInternalClick(e, "/sign-in")}
                  >
                    Sign in
                  </a>
                </Button>
                <Button
                  asChild
                  size="default"
                  className="gap-1.5 whitespace-nowrap px-3.5 text-sm font-semibold shadow-sm"
                >
                  <a
                    href={buildFullPath("/sign-up")}
                    onClick={(e) => handleInternalClick(e, "/sign-up")}
                  >
                    Get started
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </a>
                </Button>
              </>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 md:hidden">
            <Button
              asChild
              size="sm"
              className="hidden h-9 gap-1 whitespace-nowrap px-2.5 text-xs font-semibold shadow-sm min-[340px]:inline-flex min-[380px]:px-3"
            >
              <a
                href={buildFullPath(primaryCtaPath)}
                onClick={(e) => handleInternalClick(e, primaryCtaPath)}
              >
                {isSignedIn ? (
                  primaryCtaLabel
                ) : (
                  <>
                    <span className="min-[380px]:hidden">Join</span>
                    <span className="hidden min-[380px]:inline">{primaryCtaLabel}</span>
                  </>
                )}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </a>
            </Button>
            <ThemeToggleButton className="size-11 [@media(pointer:fine)]:size-11 [&_svg]:size-5" />
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="-mr-2 size-11"
                aria-label="Open menu"
              >
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
          </div>
        </div>

        <SheetContent
          side="right"
          hideCloseButton
          className="flex w-[min(84vw,20rem)] flex-col gap-0 p-0 pt-[env(safe-area-inset-top,0px)] pr-[env(safe-area-inset-right,0px)] pb-0"
        >
          <SheetHeader className="shrink-0 flex-row items-center justify-between gap-2 border-b px-4 py-3">
            <SheetTitle className="sr-only">Site navigation</SheetTitle>
            <SheetDescription className="sr-only">
              Site navigation and account links
            </SheetDescription>
            <a
              href={buildFullPath("/")}
              onClick={(e) => handleInternalClick(e, "/")}
              aria-label="TasksCare home"
              className="inline-flex min-h-11 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              <BrandLogo size="sm" />
            </a>
            <SheetClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close navigation menu"
                className="size-11 shrink-0 text-muted-foreground hover:text-foreground [@media(pointer:fine)]:size-9"
              >
                <X className="size-5" aria-hidden="true" />
              </Button>
            </SheetClose>
          </SheetHeader>

          <nav
            aria-label="Mobile navigation"
            className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-3"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = isNavItemActive(item.href);
              return (
                <a
                  key={item.href}
                  href={buildFullPath(item.href)}
                  onClick={(e) => handleInternalClick(e, item.href)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex min-h-14 [@media(max-height:440px)]:min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 [@media(max-height:440px)]:py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      isActive
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold leading-tight">
                      {item.label}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {item.description}
                    </span>
                  </span>
                  <ChevronRight
                    className={cn(
                      "size-4 shrink-0",
                      isActive ? "text-primary" : "text-muted-foreground/60",
                    )}
                    aria-hidden="true"
                  />
                </a>
              );
            })}
          </nav>

          <div className="mt-auto shrink-0 space-y-2.5 border-t bg-muted/20 px-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
            {isSignedIn ? (
              <Button asChild className="h-11 w-full gap-1.5 font-semibold shadow-sm">
                <a
                  href={buildFullPath("/sign-in")}
                  onClick={(e) => handleInternalClick(e, "/sign-in")}
                >
                  Dashboard
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </a>
              </Button>
            ) : (
              <>
                <Button asChild variant="outline" className="h-11 w-full font-medium">
                  <a
                    href={buildFullPath("/sign-in")}
                    onClick={(e) => handleInternalClick(e, "/sign-in")}
                  >
                    Sign in
                  </a>
                </Button>
                <Button asChild className="h-11 w-full gap-1.5 font-semibold shadow-sm">
                  <a
                    href={buildFullPath("/sign-up")}
                    onClick={(e) => handleInternalClick(e, "/sign-up")}
                  >
                    Get started
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </a>
                </Button>
              </>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
