import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Inbox, Loader2, RefreshCcw, Search, X } from "lucide-react";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useAuth } from "@/auth/AuthProvider";
import { getInboxCounts, listTickets } from "@/api/tickets";
import { getProfilesByIds } from "@/api/profiles";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/cn";
import type { InboxFilter, ProfileLite, SupportTicket } from "@/types/support";
import { InboxFilterTabs } from "@/components/InboxFilterTabs";
import { TicketListItem } from "@/components/TicketListItem";

const SEEN_STORAGE_KEY = "taskscare.consultant.lastSeen";

function loadSeen(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SEEN_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveSeen(map: Record<string, string>) {
  try {
    localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // best-effort; storage may be unavailable
  }
}

export function InboxPage({
  selectedId,
  onSelect,
  hiddenOnMobile = false,
}: {
  selectedId: string | null;
  onSelect: (id: string) => void;
  hiddenOnMobile?: boolean;
}) {
  const { profile } = useAuth();
  const meId = profile?.id ?? "";
  const [filter, setFilter] = useState<InboxFilter>("mine");
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [counts, setCounts] = useState<Record<InboxFilter, number>>({
    mine: 0,
    unassigned: 0,
    all: 0,
  });
  const [users, setUsers] = useState<Record<string, ProfileLite>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [seen, setSeen] = useState<Record<string, string>>(() => loadSeen());
  const [search, setSearch] = useState("");
  const channelRef = useRef<RealtimeChannel | null>(null);
  const loadedUserIdsRef = useRef<Set<string>>(new Set());
  const inFlightUserIdsRef = useRef<Set<string>>(new Set());

  const loadUsersFor = useCallback(async (rows: SupportTicket[]) => {
    const missing = Array.from(
      new Set(
        rows
          .map((t) => t.user_id)
          .filter(
            (id) =>
              !!id &&
              !loadedUserIdsRef.current.has(id) &&
              !inFlightUserIdsRef.current.has(id),
          ),
      ),
    );
    if (missing.length === 0) return;
    missing.forEach((id) => inFlightUserIdsRef.current.add(id));
    try {
      const map = await getProfilesByIds(missing);
      missing.forEach((id) => loadedUserIdsRef.current.add(id));
      setUsers((prev) => ({ ...prev, ...map }));
    } catch (err) {
      console.error("[inbox] profile fetch failed", err);
    } finally {
      missing.forEach((id) => inFlightUserIdsRef.current.delete(id));
    }
  }, []);

  const refreshCounts = useCallback(async () => {
    if (!meId) return;
    try {
      const next = await getInboxCounts(meId);
      setCounts(next);
    } catch (err) {
      console.error("[inbox] count fetch failed", err);
    }
  }, [meId]);

  const reload = useCallback(async () => {
    if (!meId) return;
    setRefreshing(true);
    setLoadError(null);
    try {
      const [rows, nextCounts] = await Promise.all([
        listTickets(filter, meId),
        getInboxCounts(meId).catch((err) => {
          console.error("[inbox] count fetch failed", err);
          return null;
        }),
      ]);
      setTickets(rows);
      if (nextCounts) setCounts(nextCounts);
      await loadUsersFor(rows);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load tickets";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, meId, loadUsersFor]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  // In-place state patches from realtime — no full refetch on every event.
  useEffect(() => {
    if (!meId) return;
    const sb = getSupabase();
    const ch = sb
      .channel(`inbox-${meId}-${filter}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "support_tickets" },
        (payload) => {
          const row = payload.new as SupportTicket;
          void refreshCounts();
          if (!matchesFilter(row, filter, meId)) return;
          setTickets((prev) =>
            sortByLastMessage([row, ...prev.filter((t) => t.id !== row.id)]),
          );
          if (row.user_id && !loadedUserIdsRef.current.has(row.user_id)) {
            void loadUsersFor([row]);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "support_tickets" },
        (payload) => {
          const row = payload.new as SupportTicket;
          void refreshCounts();
          setTickets((prev) => {
            const exists = prev.some((t) => t.id === row.id);
            const matches = matchesFilter(row, filter, meId);
            if (!exists && !matches) return prev;
            if (!exists && matches) {
              if (row.user_id && !loadedUserIdsRef.current.has(row.user_id)) {
                void loadUsersFor([row]);
              }
              return sortByLastMessage([row, ...prev]);
            }
            if (exists && !matches) {
              return prev.filter((t) => t.id !== row.id);
            }
            return sortByLastMessage(prev.map((t) => (t.id === row.id ? row : t)));
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "support_tickets" },
        (payload) => {
          const row = payload.old as { id?: string };
          void refreshCounts();
          if (!row?.id) return;
          setTickets((prev) => prev.filter((t) => t.id !== row.id));
        },
      )
      .subscribe();
    channelRef.current = ch;
    return () => {
      void sb.removeChannel(ch);
      channelRef.current = null;
    };
  }, [meId, filter, loadUsersFor, refreshCounts]);

  // Refresh on window focus — backstop in case Realtime missed events.
  useEffect(() => {
    function onFocus() {
      void reload();
    }
    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        void reload();
      }
    }
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [reload]);

  // Mark the currently-open ticket as seen whenever its last_message_at changes.
  useEffect(() => {
    if (!selectedId) return;
    const t = tickets.find((x) => x.id === selectedId);
    if (!t) return;
    setSeen((prev) => {
      if (prev[selectedId] === t.last_message_at) return prev;
      const next = { ...prev, [selectedId]: t.last_message_at };
      saveSeen(next);
      return next;
    });
  }, [selectedId, tickets]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return tickets;
    const qCompact = q.replace(/-/g, "");
    return tickets.filter((t) => {
      if (t.subject.toLowerCase().includes(q)) return true;
      if (t.category?.toLowerCase().includes(q)) return true;
      if (t.status.toLowerCase().includes(q)) return true;
      if (t.priority.toLowerCase().includes(q)) return true;
      if (t.id.replace(/-/g, "").includes(qCompact)) return true;
      const u = users[t.user_id];
      if (u?.email?.toLowerCase().includes(q)) return true;
      if (u?.full_name?.toLowerCase().includes(q)) return true;
      return false;
    });
  }, [tickets, search, users]);

  const unreadCount = useMemo(() => {
    return tickets.reduce((acc, t) => {
      if (t.id === selectedId) return acc;
      if (t.status === "closed" || t.status === "resolved") return acc;
      const seenAt = seen[t.id];
      if (!seenAt || seenAt < t.last_message_at) return acc + 1;
      return acc;
    }, 0);
  }, [tickets, seen, selectedId]);

  // Reflect unread count in the browser tab title.
  useEffect(() => {
    const base = "TasksCare Consultant Desk";
    document.title = unreadCount > 0 ? `(${unreadCount}) ${base}` : base;
    return () => {
      document.title = base;
    };
  }, [unreadCount]);

  return (
    <section
      aria-label="Ticket inbox"
      className={cn(
        "w-full lg:w-[340px] xl:w-[360px] shrink-0 lg:border-r border-[#1c2541] bg-[#0a0e1a] flex-col min-h-0 pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] lg:pr-0",
        hiddenOnMobile ? "hidden lg:flex" : "flex",
      )}
    >
      <div className="px-4 py-2.5 border-b border-[#1c2541] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-slate-200 min-w-0">
          <Inbox className="w-4 h-4 text-[#3d8bff] shrink-0" aria-hidden="true" />
          {!selectedId ? (
            <h1 className="font-display text-lg font-semibold tracking-tight text-slate-100">
              Inbox
            </h1>
          ) : (
            <h2 className="font-display text-lg font-semibold tracking-tight text-slate-100">
              Inbox
            </h2>
          )}
          {unreadCount > 0 && (
            <span
              aria-label={`${unreadCount} unread`}
              className="ml-1 inline-flex items-center justify-center min-w-[20px] h-5 text-[11px] font-semibold tabular-nums rounded-full bg-rose-500/20 ring-1 ring-rose-400/40 text-rose-200 px-1.5"
            >
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </div>
        <button
          type="button"
          aria-label="Refresh tickets"
          onClick={() => void reload()}
          disabled={refreshing}
          className="inline-flex items-center justify-center min-w-11 min-h-11 [@media(pointer:fine)]:min-w-8 [@media(pointer:fine)]:min-h-8 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#131d33] disabled:opacity-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          title="Refresh tickets"
        >
          {refreshing ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCcw className="w-4 h-4" aria-hidden="true" />
          )}
        </button>
      </div>

      <InboxFilterTabs value={filter} counts={counts} onChange={setFilter} />

      <div className="px-4 py-2.5 border-b border-[#1c2541]">
        <div className="relative">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search tickets"
            placeholder="Search subject, user, ticket ID…"
            autoComplete="off"
            className="w-full h-10 [@media(pointer:coarse)]:min-h-11 rounded-xl bg-[#0f1729] border border-[#2d3b5e] hover:border-[#475569] focus:border-blue-500 pl-9 pr-9 py-2 text-sm [@media(pointer:coarse)]:text-base text-slate-100 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/35"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearch("")}
              className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-9 min-h-9 [@media(pointer:coarse)]:min-w-11 [@media(pointer:coarse)]:min-h-11 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1a2440] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom,0px)]">
        {loadError && tickets.length > 0 && (
          <div
            role="alert"
            className="mx-4 mt-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200 flex items-center justify-between gap-2"
          >
            <span className="min-w-0 truncate">{loadError}</span>
            <button
              type="button"
              onClick={() => void reload()}
              className="shrink-0 min-h-11 [@media(pointer:fine)]:min-h-8 rounded-lg px-3 [@media(pointer:fine)]:px-2.5 py-1 font-medium bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center text-slate-400 text-sm py-10"
          >
            <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#3d8bff]" aria-hidden="true" /> Loading…
          </div>
        ) : loadError && tickets.length === 0 ? (
          <div role="alert" className="px-6 py-10 text-center">
            <div className="mx-auto mb-3 size-11 rounded-2xl bg-rose-500/15 ring-1 ring-rose-400/35 flex items-center justify-center">
              <AlertCircle className="w-5 h-5 text-rose-300" aria-hidden="true" />
            </div>
            <p className="font-display text-sm font-semibold text-slate-100">
              Couldn&rsquo;t load tickets
            </p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">{loadError}</p>
            <button
              type="button"
              onClick={() => void reload()}
              className="mt-4 min-h-11 [@media(pointer:fine)]:min-h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0057d9] hover:bg-[#1a6ef0] px-4 py-2 text-xs font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <RefreshCcw className="w-3.5 h-3.5" aria-hidden="true" /> Retry
            </button>
          </div>
        ) : tickets.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto mb-3.5 size-11 rounded-2xl bg-blue-500/15 ring-1 ring-blue-400/30 flex items-center justify-center">
              <Inbox className="w-5 h-5 text-[#3d8bff]" aria-hidden="true" />
            </div>
            <p className="font-display text-sm font-semibold text-slate-100">
              {filter === "mine"
                ? "Your queue is clear"
                : filter === "unassigned"
                  ? "No unassigned tickets"
                  : "No tickets yet"}
            </p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              {filter === "mine" && counts.unassigned > 0
                ? "There are unassigned tickets ready to claim."
                : "New support conversations will show up here automatically."}
            </p>
            {filter === "mine" && counts.unassigned > 0 && (
              <button
                type="button"
                onClick={() => setFilter("unassigned")}
                className="mt-4 min-h-11 [@media(pointer:fine)]:min-h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0057d9] hover:bg-[#1a6ef0] px-3.5 py-2 text-xs font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                View unassigned ({counts.unassigned})
              </button>
            )}
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto mb-3.5 size-11 rounded-2xl bg-[#131d33] ring-1 ring-[#2d3b5e] flex items-center justify-center">
              <Search className="w-5 h-5 text-slate-400" aria-hidden="true" />
            </div>
            <p className="font-display text-sm font-semibold text-slate-100">
              No matching tickets
            </p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              No tickets match &ldquo;{search.trim()}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearch("")}
              className="mt-4 min-h-11 [@media(pointer:fine)]:min-h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#2d3b5e] bg-[#0f1729] hover:bg-[#131d33] px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              Clear search
            </button>
          </div>
        ) : (
          filteredTickets.map((t) => {
            const seenAt = seen[t.id];
            const unread =
              t.id !== selectedId &&
              t.status !== "closed" &&
              t.status !== "resolved" &&
              (!seenAt || seenAt < t.last_message_at);
            return (
              <TicketListItem
                key={t.id}
                ticket={t}
                user={users[t.user_id]}
                active={t.id === selectedId}
                unread={unread}
                onClick={() => onSelect(t.id)}
              />
            );
          })
        )}
      </div>
    </section>
  );
}

function matchesFilter(t: SupportTicket, filter: InboxFilter, meId: string): boolean {
  if (filter === "mine") return t.assignee_id === meId;
  if (filter === "unassigned") return t.assignee_id == null;
  return true;
}

function sortByLastMessage(rows: SupportTicket[]): SupportTicket[] {
  return rows.slice().sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
}
