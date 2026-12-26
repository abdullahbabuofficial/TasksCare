import type { MouseEvent } from "react";
import { BookOpen, Compass, Home, LogIn, Mail } from "lucide-react";
import { Button } from "../../components/ui/button";
import { buildFullPath } from "@/lib/spaRouteMeta";
import {
  safeDecodeURIComponent,
  shouldHandleClientNavigation,
  stripBasePath,
} from "@/lib/siteConfig";

interface PublicNotFoundProps {
  onNavigate?: (path: string) => void;
  /** Optional raw pathname to display in a sanitized code pill for typo recovery. */
  requestedPath?: string;
}

const MAX_DISPLAY_PATH_LENGTH = 64;

function sanitizeDisplayPath(raw: string | undefined): string | null {
  const fallback =
    typeof window !== "undefined" ? stripBasePath(window.location.pathname) : "";
  const source = raw ? stripBasePath(raw) : fallback;
  if (!source || source === "/") return null;
  const decoded = safeDecodeURIComponent(source) ?? source;
  // Strip ASCII control characters so the display pill stays clean and safe.
  const cleaned = Array.from(decoded)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 0x20 && code !== 0x7f;
    })
    .join("")
    .trim();
  if (!cleaned || cleaned === "/") return null;
  if (cleaned.length > MAX_DISPLAY_PATH_LENGTH) {
    return `${cleaned.slice(0, MAX_DISPLAY_PATH_LENGTH - 1)}…`;
  }
  return cleaned;
}

export function PublicNotFound({ onNavigate, requestedPath }: PublicNotFoundProps) {
  const displayPath = sanitizeDisplayPath(requestedPath);

  const handleInternalClick = (
    e: MouseEvent<HTMLAnchorElement>,
    path: string,
  ) => {
    if (!onNavigate || !shouldHandleClientNavigation(e)) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <section className="mx-auto flex min-h-[60vh] supports-[min-height:60dvh]:min-h-[60dvh] max-w-2xl flex-col items-center justify-center px-4 py-14 text-center sm:px-6 sm:py-20">
      <div
        className="mb-6 flex size-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary"
        aria-hidden="true"
      >
        <Compass className="size-8" aria-hidden="true" />
      </div>

      <p className="text-xs font-semibold uppercase tracking-widest text-primary">
        Error 404
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
        Page not found
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
        The page you&apos;re looking for may have moved, been removed, or never
        existed. Use one of the links below to get back on track.
      </p>

      {displayPath && (
        <p className="mt-4 max-w-full text-xs text-muted-foreground">
          Requested path:{" "}
          <code className="inline-block max-w-full break-all rounded-md border border-border/70 bg-muted/70 px-2.5 py-1 font-mono text-xs text-foreground">
            {displayPath}
          </code>
        </p>
      )}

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

        <Button
          asChild
          variant="outline"
          className="min-h-11 w-full gap-2 px-5 font-semibold sm:w-auto"
        >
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
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <Mail className="size-4" aria-hidden="true" />
          Contact support
        </a>
        <a
          href={buildFullPath("/sign-in")}
          onClick={(e) => handleInternalClick(e, "/sign-in")}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <LogIn className="size-4" aria-hidden="true" />
          Sign in
        </a>
      </div>
    </section>
  );
}
