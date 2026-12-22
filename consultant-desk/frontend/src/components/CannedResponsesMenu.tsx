import { useEffect, useMemo, useRef, useState } from "react";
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
}

export function CannedResponsesMenu({
  onPick,
  customerName,
  ticketSubject,
  triggerClassName,
  triggerLabel,
}: Props) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<CannedResponse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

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

  // Click-outside to close.
  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const node = containerRef.current;
      if (node && !node.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Focus search when menu opens.
  useEffect(() => {
    if (open) {
      queueMicrotask(() => inputRef.current?.focus());
    } else {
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
    const body = applyCannedTemplate(it.body, { customerName, ticketSubject });
    onPick(body);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(triggerClassName)}
      >
        {triggerLabel}
        <ChevronDown className="w-3 h-3 opacity-70" />
      </button>

      {open && (
        <div
          className={cn(
            "absolute bottom-full mb-1 left-0 z-50 w-80",
            "rounded-lg border border-slate-700 bg-slate-900 shadow-2xl",
          )}
        >
          <div className="flex items-center gap-2 border-b border-slate-800 px-2.5 py-2">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search templates…"
              className="flex-1 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="text-slate-500 hover:text-slate-200"
                aria-label="Clear"
                type="button"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto p-1">
            {items === null && !error ? (
              <div className="flex items-center justify-center text-slate-500 text-xs py-6">
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" /> Loading…
              </div>
            ) : error ? (
              <div className="text-rose-300 text-xs px-3 py-3">{error}</div>
            ) : filtered.length === 0 ? (
              <div className="text-slate-500 text-xs text-center py-6">
                No templates match.
              </div>
            ) : (
              filtered.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => pick(it)}
                  className="w-full text-left px-2.5 py-2 rounded-md hover:bg-slate-800 transition"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {it.title}
                    </span>
                    {it.owner_id === null && (
                      <span className="inline-flex items-center gap-0.5 text-[11px] uppercase tracking-wider px-1 py-0.5 rounded bg-slate-700/80 text-slate-300">
                        <Users className="w-2.5 h-2.5" /> Team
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
        </div>
      )}
    </div>
  );
}
