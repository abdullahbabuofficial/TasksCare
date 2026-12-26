import { Fragment, useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ArrowRight, ArrowUp, ChevronDown, FileText } from "lucide-react";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { prefersReducedMotion, shouldHandleClientNavigation } from "@/lib/siteConfig";
import { buildFullPath } from "@/lib/spaRouteMeta";
import { cn } from "@/lib/utils";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode[];
}

export interface LegalRelatedLink {
  label: string;
  description: string;
  href: string;
}

export interface LegalDocumentLayoutProps {
  badge?: string;
  title: string;
  subtitle: string;
  sections: LegalSection[];
  relatedLink: LegalRelatedLink;
  onNavigate?: (path: string) => void;
}

const FOCUS_RING_CLASS =
  "outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

export const LEGAL_INLINE_LINK_CLASS =
  "inline-flex items-center rounded-sm font-medium text-primary underline underline-offset-2 outline-none hover:text-primary/80 focus-visible:ring-[3px] focus-visible:ring-ring/50 [@media(pointer:coarse)]:min-h-11";

function TocList({
  sections,
  activeId,
  onSelect,
}: {
  sections: LegalSection[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
      {sections.map((s) => {
        const isActive = activeId === s.id;
        return (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              aria-current={isActive ? "location" : undefined}
              onClick={() => onSelect(s.id)}
              className={cn(
                "inline-flex min-h-11 w-full items-center rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors lg:min-h-8 lg:py-1.5",
                FOCUS_RING_CLASS,
                isActive
                  ? "bg-primary/10 font-semibold text-primary"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              {s.title}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export function LegalDocumentLayout({
  badge = "Legal",
  title,
  subtitle,
  sections,
  relatedLink,
  onNavigate,
}: LegalDocumentLayoutProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const [activeId, setActiveId] = useState<string>(() => sections[0]?.id ?? "");

  // Highlight active section as the user scrolls on desktop and mobile.
  useEffect(() => {
    if (typeof window === "undefined" || sections.length === 0) return;

    const initialHash = window.location.hash.replace(/^#/, "");
    if (initialHash && sections.some((s) => s.id === initialHash)) {
      setActiveId(initialHash);
    }

    if (typeof IntersectionObserver !== "function") return;

    const visibleMap = new Map<string, IntersectionObserverEntry>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleMap.set(entry.target.id, entry);
          } else {
            visibleMap.delete(entry.target.id);
          }
        }
        if (visibleMap.size === 0) return;
        let topId = "";
        let topY = Number.POSITIVE_INFINITY;
        for (const [id, entry] of visibleMap) {
          if (entry.boundingClientRect.top < topY) {
            topY = entry.boundingClientRect.top;
            topId = id;
          }
        }
        if (topId) setActiveId(topId);
      },
      {
        rootMargin: "-96px 0px -65% 0px",
        threshold: [0, 1],
      },
    );

    const elements: HTMLElement[] = [];
    for (const s of sections) {
      const el = document.getElementById(s.id);
      if (el) {
        observer.observe(el);
        elements.push(el);
      }
    }

    return () => {
      for (const el of elements) observer.unobserve(el);
      observer.disconnect();
    };
  }, [sections]);

  const handleTocSelect = (id: string) => {
    setActiveId(id);
    if (detailsRef.current) {
      detailsRef.current.open = false;
    }
  };

  const handleRelatedClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!onNavigate || !shouldHandleClientNavigation(e)) return;
    e.preventDefault();
    onNavigate(relatedLink.href);
  };

  const handleBackToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

  return (
    <div>
      {/* Header */}
      <section className="border-b border-border/60 bg-gradient-to-br from-primary/[0.08] via-card to-secondary/[0.05]">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
          <Badge
            variant="outline"
            className="border-primary/30 bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary"
          >
            {badge}
          </Badge>
          <h1 className="mt-3 text-3xl font-bold leading-[1.12] tracking-tight sm:text-4xl">
            {title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {subtitle}
          </p>
        </div>
      </section>

      {/* Content + Sticky TOC */}
      <section className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-14">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-10">
          {/* Mobile collapsible TOC (auto-closes on click) */}
          <details
            ref={detailsRef}
            className="group rounded-2xl border border-border/80 bg-card shadow-xs print:hidden lg:hidden"
          >
            <summary
              className={cn(
                "flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-2xl px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:px-6",
                FOCUS_RING_CLASS,
              )}
            >
              <span>On this page</span>
              <ChevronDown
                className="size-4 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <nav aria-label="On this page" className="border-t border-border/60 px-3 py-3 sm:px-4">
              <TocList sections={sections} activeId={activeId} onSelect={handleTocSelect} />
            </nav>
          </details>

          {/* Desktop sticky TOC */}
          <nav
            aria-label="On this page"
            className="hidden rounded-2xl border border-border/80 bg-card p-5 shadow-xs print:hidden lg:sticky lg:top-24 lg:col-span-4 lg:block lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto"
          >
            <p className="px-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              On this page
            </p>
            <div className="mt-3">
              <TocList sections={sections} activeId={activeId} onSelect={handleTocSelect} />
            </div>
          </nav>

          {/* Document body: full-width on mobile, framed card on sm+ */}
          <article className="min-w-0 lg:col-span-8">
            <div className="border-0 bg-transparent px-0 shadow-none sm:rounded-2xl sm:border sm:border-border/80 sm:bg-card sm:p-8 sm:shadow-xs">
              <div className="mx-auto max-w-prose divide-y divide-border/60 lg:mx-0">
                {sections.map((s) => (
                  <section key={s.id} className="py-6 first:pt-0 last:pb-0">
                    <h2
                      id={s.id}
                      className="text-lg font-semibold tracking-tight text-foreground sm:text-xl"
                    >
                      {s.title}
                    </h2>
                    <div className="mt-3 space-y-3 text-[15px] leading-7 text-muted-foreground">
                      {s.body.map((block, index) =>
                        typeof block === "string" ? (
                          <p key={index}>{block}</p>
                        ) : (
                          <Fragment key={index}>{block}</Fragment>
                        ),
                      )}
                    </div>
                  </section>
                ))}
              </div>

              {/* Cross-link + Back to top */}
              <div className="mt-8 flex flex-col gap-4 border-t border-border/60 pt-6 print:hidden sm:flex-row sm:items-center sm:justify-between">
                <a
                  href={buildFullPath(relatedLink.href)}
                  onClick={handleRelatedClick}
                  className={cn(
                    "group flex min-h-11 items-center gap-3 rounded-xl border border-border/70 bg-muted/35 px-4 py-3 text-left transition-colors hover:border-primary/35 hover:bg-muted/60",
                    FOCUS_RING_CLASS,
                  )}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <FileText className="size-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground group-hover:text-primary">
                      {relatedLink.label}
                      <ArrowRight
                        className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {relatedLink.description}
                    </span>
                  </span>
                </a>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handleBackToTop}
                  className="min-h-11 w-full shrink-0 gap-1.5 font-medium sm:w-auto"
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                  Back to top
                </Button>
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}
