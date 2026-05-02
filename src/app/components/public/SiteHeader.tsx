import { useState } from "react";
import { Menu, Shield, X, ArrowRight, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "../ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../ui/sheet";
import { cn } from "@/lib/utils";

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const isDark = theme === "dark";
  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-9 shrink-0"
      aria-label="Toggle theme"
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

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

  const go = (href: string) => {
    setMobileOpen(false);
    if (href.startsWith("/sign-")) {
      // The auth flow lives outside the public branch, so it needs a real
      // navigation rather than a SPA pushState.
      window.location.href = href;
      return;
    }
    onNavigate(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-card/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <button
          className="flex items-center gap-2 text-base font-semibold tracking-tight"
          onClick={() => go("/")}
          aria-label="TasksCare home"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-primary-dark text-primary-foreground shadow-sm">
            <Shield className="size-4" />
          </span>
          <span>TasksCare</span>
        </button>

        <nav className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === "/"
                ? currentPath === "/"
                : currentPath === item.href || currentPath.startsWith(item.href + "/");
            return (
              <button
                key={item.href}
                onClick={() => go(item.href)}
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            className="text-sm font-medium"
            onClick={() => go("/sign-in")}
          >
            Sign in
          </Button>
          <Button
            size="sm"
            className="gap-1.5 text-sm font-semibold shadow-sm"
            onClick={() => go("/sign-up")}
          >
            Get started
            <ArrowRight className="size-3.5" />
          </Button>
        </div>

        <div className="flex items-center gap-1 md:hidden">
          <ThemeToggle />
          <Button
            variant="ghost"
            size="icon"
            className="size-9"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="size-5" />
          </Button>
        </div>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="right" className="w-[80vw] max-w-sm p-0">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle className="flex items-center justify-between text-base">
              <span className="flex items-center gap-2 font-semibold">
                <span className="flex size-7 items-center justify-center rounded-md bg-gradient-to-br from-primary to-primary-dark text-primary-foreground">
                  <Shield className="size-3.5" />
                </span>
                TasksCare
              </span>
              <button
                className="rounded-md p-1 text-muted-foreground hover:bg-muted/40"
                aria-label="Close menu"
                onClick={() => setMobileOpen(false)}
              >
                <X className="size-4" />
              </button>
            </SheetTitle>
          </SheetHeader>

          <nav className="flex flex-col gap-1 p-3">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? currentPath === "/"
                  : currentPath === item.href || currentPath.startsWith(item.href + "/");
              return (
                <button
                  key={item.href}
                  onClick={() => go(item.href)}
                  className={cn(
                    "rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted/40 hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="mt-auto space-y-2 border-t p-4">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => go("/sign-in")}
            >
              Sign in
            </Button>
            <Button className="w-full gap-1.5" onClick={() => go("/sign-up")}>
              Get started
              <ArrowRight className="size-3.5" />
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </header>
  );
}
