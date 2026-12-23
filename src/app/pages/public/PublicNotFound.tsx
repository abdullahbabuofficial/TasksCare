import type { MouseEvent } from "react";
import { BookOpen, Compass, Home, LogIn, Mail } from "lucide-react";
import { Button } from "../../components/ui/button";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { shouldHandleClientNavigation } from "@/lib/siteConfig";

interface PublicNotFoundProps {
  onNavigate?: (path: string) => void;
}

export function PublicNotFound({ onNavigate }: PublicNotFoundProps) {
  const handleInternalClick = (
    e: MouseEvent<HTMLAnchorElement>,
    path: string,
  ) => {
    if (!onNavigate || !shouldHandleClientNavigation(e)) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <section className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
      <div
        className="mb-6 flex size-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary"
        aria-hidden="true"
      >
        <Compass className="size-8" aria-hidden="true" />
      </div>

      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        Error 404
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
        The page you&apos;re looking for may have moved, been removed, or never
        existed. Use one of the links below to get back on track.
      </p>

      <div className="mt-8 flex w-full max-w-md flex-col gap-3 sm:max-w-none sm:flex-row sm:flex-wrap sm:justify-center">
        <Button asChild className="min-h-11 w-full gap-2 px-5 sm:w-auto">
          <a
            href={buildFullPath("/")}
            onClick={(e) => handleInternalClick(e, "/")}
          >
            <Home className="size-4" aria-hidden="true" />
            Go home
          </a>
        </Button>

        <Button asChild variant="outline" className="min-h-11 w-full gap-2 px-5 sm:w-auto">
          <a
            href={buildFullPath("/blogs")}
            onClick={(e) => handleInternalClick(e, "/blogs")}
          >
            <BookOpen className="size-4" aria-hidden="true" />
            Browse blog
          </a>
        </Button>

        <Button asChild variant="outline" className="min-h-11 w-full gap-2 px-5 sm:w-auto">
          <a
            href={buildFullPath("/contact")}
            onClick={(e) => handleInternalClick(e, "/contact")}
          >
            <Mail className="size-4" aria-hidden="true" />
            Contact support
          </a>
        </Button>

        <Button asChild variant="ghost" className="min-h-11 w-full gap-2 px-5 sm:w-auto">
          <a href={buildFullPath("/sign-in")}>
            <LogIn className="size-4" aria-hidden="true" />
            Sign in
          </a>
        </Button>
      </div>
    </section>
  );
}
