import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronDown, Loader2, RefreshCcw, Search, Users, X } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  applyCannedTemplate,
  listCannedResponses,
  type CannedResponse,
} from "@/api/canned";

interface Props {
  onPick: (substitutedBody: string) => void;
  customerName?: string | null;
  ticketSubject?: string | null;
  triggerClassName?: string;
  triggerLabel: React.ReactNode;
  triggerAriaLabel?: string;
  disabled?: boolean;
}

export function CannedResponsesMenu({
  onPick,
  customerName,
  ticketSubject,
  triggerClassName,
  triggerLabel,
  triggerAriaLabel = "Canned responses",
  disabled = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CannedResponse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const contentRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pickedRef = useRef(false);

  // Lazy-load on first open (or explicit retry).
  useEffect(() => {
    if (!open || items !== null) return;
    let cancelled = false;
    setError(null);
    listCannedResponses()
      .then((rows) => {
        if (!cancelled) setItems(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load templates");
      });
    return () => {
      cancelled = true;
    };
  }, [open, items, loadAttempt]);

  // Reset search query when closed.
  useEffect(() => {
    if (!open) {
      setQuery("");
    }
  }, [open]);

  const filtered = useMemo(() => {
    if (!items) return [];
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (it) =>
        it.title.toLowerCase().includes(q) ||
        it.shortcut.toLowerCase().includes(q) ||
        it.body.toLowerCase().includes(q),
    );
  }, [items, query]);

  function pick(it: CannedResponse) {
    pickedRef.current = true;
    const body = applyCannedTemplate(it.body, { customerName, ticketSubject });
    setOpen(false);
    onPick(body);
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={triggerAriaLabel}
          title={triggerAriaLabel}
          className={cn(
            "min-w-11 min-h-11 [@media(pointer:fine)]:min-w-9 [@media(pointer:fine)]:min-h-9",
            triggerClassName,
          )}
        >
          {triggerLabel}
          <ChevronDown className="hidden sm:block w-3 h-3 opacity-70" aria-hidden="true" />
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#0a0e1a]/75 backdrop-blur-xs" />
        <Dialog.Content
          ref={contentRef}
          tabIndex={-1}
          aria-label="Canned responses"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            const isFinePointer =
              typeof window !== "undefined" &&
              window.matchMedia("(pointer: fine)").matches;
            if (isFinePointer) {
              inputRef.current?.focus();
            } else {
              contentRef.current?.focus();
            }
          }}
          onCloseAutoFocus={(e) => {
            if (pickedRef.current) {
              e.preventDefault();
              pickedRef.current = false;
            }
          }}
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] flex flex-col",
            "rounded-t-2xl border-t border-[#2d3b5e] bg-[#0f1729] shadow-2xl",
            "pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]",
            "sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2",
            "sm:w-[min(28rem,calc(100vw-2rem))] sm:max-h-[min(34rem,80dvh)]",
            "sm:rounded-2xl sm:border sm:border-[#2d3b5e] sm:pb-0 sm:pl-0 sm:pr-0",
            "overscroll-contain focus:outline-none",
          )}
        >
          <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[#1c2541] px-4 py-3">
            <Dialog.Title className="font-display text-sm font-semibold text-slate-100">
              Canned responses
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              Search and choose a saved reply template to insert into your message.
            </Dialog.Description>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close canned responses"
                className="inline-flex items-center justify-center min-w-11 min-h-11 [@media(pointer:fine)]:min-w-8 [@media(pointer:fine)]:min-h-8 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1a2440] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className="shrink-0 border-b border-[#1c2541] px-4 py-2.5">
            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search canned responses"
                placeholder="Search templates or /shortcuts…"
                className="w-full h-10 [@media(pointer:coarse)]:min-h-11 rounded-xl bg-[#0a0e1a] border border-[#2d3b5e] hover:border-[#475569] focus:border-blue-500 pl-9 pr-9 py-2 text-sm [@media(pointer:coarse)]:text-base text-slate-100 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/35"
              />
              {query && (
                <button
                  onClick={() => setQuery("")}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-9 min-h-9 [@media(pointer:coarse)]:min-w-11 [@media(pointer:coarse)]:min-h-11 text-slate-400 hover:text-slate-100 hover:bg-[#1a2440] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 rounded-lg shrink-0"
                  aria-label="Clear search"
                  type="button"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-2 space-y-1">
            {items === null && !error ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-center text-slate-400 text-xs py-8"
              >
                <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#3d8bff]" aria-hidden="true" /> Loading templates…
              </div>
            ) : error ? (
              <div role="alert" className="px-4 py-6 text-center">
                <p className="text-rose-200 text-xs leading-relaxed">{error}</p>
                <button
                  type="button"
                  onClick={() => setLoadAttempt((n) => n + 1)}
                  className="mt-3 min-h-11 [@media(pointer:fine)]:min-h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0057d9] hover:bg-[#1a6ef0] px-3.5 py-1.5 text-xs font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  <RefreshCcw className="w-3.5 h-3.5" aria-hidden="true" /> Retry
                </button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-slate-400 text-xs text-center py-8">
                No templates match.
              </div>
            ) : (
              filtered.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => pick(it)}
                  className="w-full min-h-11 text-left px-3 py-2.5 rounded-xl hover:bg-[#131d33] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 transition-colors"
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {it.title}
                    </span>
                    {it.shortcut && (
                      <span className="shrink-0 font-mono text-[11px] leading-none px-1.5 py-1 rounded-md bg-blue-500/15 text-blue-200 ring-1 ring-blue-400/30">
                        {it.shortcut}
                      </span>
                    )}
                    {it.owner_id === null && (
                      <span className="shrink-0 inline-flex items-center gap-0.5 h-5 px-1.5 rounded-full text-[11px] leading-none uppercase tracking-wider bg-[#1a2440] text-slate-300 ring-1 ring-[#2d3b5e]">
                        <Users className="w-2.5 h-2.5" aria-hidden="true" /> Team
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                    {it.body}
                  </div>
                </button>
              ))
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
