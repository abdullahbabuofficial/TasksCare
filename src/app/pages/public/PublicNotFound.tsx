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
        <Button asChild className="min-h-11 w-full gap-2 px-5 font-semibold sm:w-auto">
          <a
            href={buildFullPath("/")}
            onClick={(e) => handleInternalClick(e, "/")}
          >
            <Home className="size-4" aria-hidden="true" />
            Go home
          </a>
        </Button>

        <Button asChild variant="outline" className="min-h-11 w-full gap-2 px-5 font-semibold sm:w-auto">
          <a
            href={buildFullPath("/blogs")}
            onClick={(e) => handleInternalClick(e, "/blogs")}
          >
            <BookOpen className="size-4" aria-hidden="true" />
            Browse blog
          </a>
        </Button>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <a
          href={buildFullPath("/contact")}
          onClick={(e) => handleInternalClick(e, "/contact")}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [@media(pointer:fine)]:min-h-9"
        >
          <Mail className="size-4" aria-hidden="true" />
          Contact support
        </a>
        <a
          href={buildFullPath("/sign-in")}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [@media(pointer:fine)]:min-h-9"
        >
          <LogIn className="size-4" aria-hidden="true" />
          Sign in
        </a>
      </div>
    </section>
  );
}
