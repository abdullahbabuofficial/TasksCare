import { useEffect, useMemo, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronDown, Loader2, Search, Users, X } from "lucide-react";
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
  const [query, setQuery] = useState("");
  const contentRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pickedRef = useRef(false);

  // Lazy-load on first open.
  useEffect(() => {
    if (!open || items !== null) return;
    let cancelled = false;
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
  }, [open, items]);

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
            "min-w-11 min-h-11 [@media(pointer:fine)]:min-w-8 [@media(pointer:fine)]:min-h-8",
            triggerClassName,
          )}
        >
          {triggerLabel}
          <ChevronDown className="hidden sm:block w-3 h-3 opacity-70" aria-hidden="true" />
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs" />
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
            "rounded-t-2xl border-t border-slate-700 bg-slate-900 shadow-2xl",
            "pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]",
            "sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2",
            "sm:w-[min(26rem,calc(100vw-2rem))] sm:max-h-[min(32rem,80dvh)]",
            "sm:rounded-xl sm:border sm:border-slate-700 sm:pb-0 sm:pl-0 sm:pr-0",
            "overscroll-contain focus:outline-none",
          )}
        >
          <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-2 sm:px-3">
            <Dialog.Title className="text-sm font-semibold text-slate-100">
              Canned responses
            </Dialog.Title>
            <Dialog.Description className="sr-only">
              Search and choose a saved reply template to insert into your message.
            </Dialog.Description>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close canned responses"
                className="inline-flex items-center justify-center min-w-11 min-h-11 [@media(pointer:fine)]:min-w-8 [@media(pointer:fine)]:min-h-8 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className="shrink-0 flex items-center gap-2 border-b border-slate-800 px-3 py-1.5">
            <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search canned responses"
              placeholder="Search templates…"
              className="flex-1 min-w-0 min-h-11 [@media(pointer:fine)]:min-h-8 bg-transparent text-base sm:text-xs [@media(pointer:coarse)]:text-base text-slate-100 placeholder:text-slate-400 focus:outline-none"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="inline-flex items-center justify-center min-w-11 min-h-11 [@media(pointer:fine)]:min-w-7 [@media(pointer:fine)]:min-h-7 text-slate-400 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-md shrink-0"
                aria-label="Clear search"
                type="button"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5">
            {items === null && !error ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-center text-slate-400 text-xs py-6"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" aria-hidden="true" /> Loading…
              </div>
            ) : error ? (
              <div role="alert" className="text-rose-300 text-xs px-3 py-3">
                {error}
              </div>
            ) : filtered.length === 0 ? (
              <div className="text-slate-400 text-xs text-center py-6">
                No templates match.
              </div>
            ) : (
              filtered.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => pick(it)}
                  className="w-full min-h-11 [@media(pointer:fine)]:min-h-8 text-left px-3 py-2.5 [@media(pointer:fine)]:px-2.5 [@media(pointer:fine)]:py-2 rounded-md hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {it.title}
                    </span>
                    {it.owner_id === null && (
                      <span className="shrink-0 inline-flex items-center gap-0.5 text-[11px] uppercase tracking-wider px-1 py-0.5 rounded bg-slate-700/80 text-slate-300">
                        <Users className="w-2.5 h-2.5" aria-hidden="true" /> Team
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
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
