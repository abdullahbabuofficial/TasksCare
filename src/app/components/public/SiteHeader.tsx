import { useState, type MouseEvent } from "react";
import { Menu, ArrowRight } from "lucide-react";
import { Button } from "../ui/button";
import { BrandLogo } from "../BrandLogo";
import { ThemeToggleButton } from "../ThemeToggleButton";
import {
  Sheet,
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
}

const NAV_ITEMS: PublicNavItem[] = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Blog", href: "/blogs" },
  { label: "Contact", href: "/contact" },
];

interface SiteHeaderProps {
  /** Path of the current public route (used to highlight the active link). */
  currentPath: string;
  /** Programmatic navigation (uses pushState — no full reload). */
  onNavigate: (path: string) => void;
}

export function SiteHeader({ currentPath, onNavigate }: SiteHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const normalizedCurrent = stripBasePath(currentPath);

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

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-card/80 pt-[env(safe-area-inset-top,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] backdrop-blur-md">
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 lg:gap-4">
          <a
            href={buildFullPath("/")}
            onClick={(e) => handleInternalClick(e, "/")}
            aria-label="TasksCare home"
            className="flex min-w-0 shrink-0 items-center rounded-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <BrandLogo
              size="sm"
              loading="eager"
              className="lg:px-2 lg:py-1"
              imageClassName="lg:h-9 lg:max-w-[168px]"
            />
          </a>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-0.5 md:flex lg:gap-1"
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
                    "shrink-0 whitespace-nowrap rounded-lg px-2 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 lg:px-3",
                    isActive
                      ? "bg-primary/10 font-semibold text-primary underline decoration-primary/70 decoration-2 underline-offset-[6px]"
                      : "font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="hidden shrink-0 items-center gap-1.5 md:flex lg:gap-2">
            <ThemeToggleButton className="size-9" />
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="whitespace-nowrap px-2.5 text-sm font-medium lg:px-3"
            >
              <a href={buildFullPath("/sign-in")}>Sign in</a>
            </Button>
            <Button
              asChild
              size="sm"
              className="gap-1.5 whitespace-nowrap px-2.5 text-sm font-semibold shadow-sm lg:px-3"
            >
              <a href={buildFullPath("/sign-up")}>
                Get started
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </a>
            </Button>
          </div>

          <div className="flex shrink-0 items-center gap-2 md:hidden">
            <ThemeToggleButton />
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label="Open menu"
              >
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
          </div>
        </div>

        <SheetContent
          side="right"
          className="flex w-[80vw] max-w-sm flex-col gap-0 p-0 pb-0"
        >
          <SheetHeader className="border-b px-5 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-4">
            <SheetTitle className="flex items-center text-base">
              <BrandLogo size="md" loading="eager" />
            </SheetTitle>
            <SheetDescription className="sr-only">
              Site navigation and account links
            </SheetDescription>
          </SheetHeader>

          <nav aria-label="Mobile navigation" className="flex flex-col gap-1 p-3">
            {NAV_ITEMS.map((item) => {
              const isActive = isNavItemActive(item.href);
              return (
                <a
                  key={item.href}
                  href={buildFullPath(item.href)}
                  onClick={(e) => handleInternalClick(e, item.href)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center rounded-lg border-l-2 px-3 py-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    isActive
                      ? "border-primary bg-primary/10 font-semibold text-primary"
                      : "border-transparent font-medium text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="mt-auto space-y-2 border-t px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
            <Button asChild variant="outline" className="h-11 w-full">
              <a
                href={buildFullPath("/sign-in")}
                onClick={() => setMobileOpen(false)}
              >
                Sign in
              </a>
            </Button>
            <Button asChild className="h-11 w-full gap-1.5">
              <a
                href={buildFullPath("/sign-up")}
                onClick={() => setMobileOpen(false)}
              >
                Get started
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </a>
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
