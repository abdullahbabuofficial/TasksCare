import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Inbox, Loader2, RefreshCcw, Search } from "lucide-react";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useAuth } from "@/auth/AuthProvider";
import { listTickets } from "@/api/tickets";
import { getProfilesByIds } from "@/api/profiles";
import { getSupabase } from "@/lib/supabase";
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
}: {
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { profile } = useAuth();
  const meId = profile?.id ?? "";
  const [filter, setFilter] = useState<InboxFilter>("mine");
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [users, setUsers] = useState<Record<string, ProfileLite>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [seen, setSeen] = useState<Record<string, string>>(() => loadSeen());
  const [search, setSearch] = useState("");
  const channelRef = useRef<RealtimeChannel | null>(null);

  const loadUsersFor = useCallback(
    async (rows: SupportTicket[]) => {
      const missing = rows.map((t) => t.user_id).filter((id) => !users[id]);
      if (missing.length === 0) return;
      try {
        const map = await getProfilesByIds(missing);
        setUsers((prev) => ({ ...prev, ...map }));
      } catch (err) {
        console.error("[inbox] profile fetch failed", err);
      }
    },
    [users],
  );

  const reload = useCallback(async () => {
    if (!meId) return;
    setRefreshing(true);
    try {
      const rows = await listTickets(filter, meId);
      setTickets(rows);
      await loadUsersFor(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load tickets");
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
          if (!matchesFilter(row, filter, meId)) return;
          setTickets((prev) =>
            sortByLastMessage([row, ...prev.filter((t) => t.id !== row.id)]),
          );
          if (row.user_id && !users[row.user_id]) {
            void loadUsersFor([row]);
          }
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "support_tickets" },
        (payload) => {
          const row = payload.new as SupportTicket;
          setTickets((prev) => {
            const exists = prev.some((t) => t.id === row.id);
            const matches = matchesFilter(row, filter, meId);
            if (!exists && !matches) return prev;
            if (!exists && matches) {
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
  }, [meId, filter, users, loadUsersFor]);

  // Refresh on window focus — backstop in case Realtime missed events.
  useEffect(() => {
    function onFocus() {
      void reload();
    }
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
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

  const counts = useMemo<Record<InboxFilter, number>>(() => {
    const mine = tickets.filter((t) => t.assignee_id === meId).length;
    const unassigned = tickets.filter((t) => t.assignee_id == null).length;
    return { mine, unassigned, all: tickets.length };
  }, [tickets, meId]);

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
    <section className="w-[380px] shrink-0 border-r border-slate-800 bg-slate-950 flex flex-col">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-200">
          <Inbox className="w-4 h-4 text-indigo-300" />
          <span className="text-sm font-medium">Inbox</span>
          {unreadCount > 0 && (
            <span className="ml-1 inline-flex items-center justify-center min-w-[18px] h-[18px] text-[10px] font-semibold rounded-full bg-rose-500/20 ring-1 ring-rose-400/40 text-rose-200 px-1.5">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </div>
        <button
          onClick={() => void reload()}
          disabled={refreshing}
          className="text-slate-400 hover:text-slate-200 disabled:opacity-50"
          title="Refresh"
        >
          {refreshing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCcw className="w-4 h-4" />
          )}
        </button>
      </div>

      <InboxFilterTabs value={filter} counts={counts} onChange={setFilter} />

      <div className="px-3 py-2 border-b border-slate-800">
        <label className="relative block">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-500 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search subject, user, ticket ID…"
            autoComplete="off"
            className="w-full rounded-md bg-slate-900 border border-slate-800 hover:border-slate-700 focus:border-indigo-500 pl-8 pr-2 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-1 focus:ring-indigo-500/40"
          />
        </label>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center text-slate-500 text-sm py-10">
            <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading…
          </div>
        ) : tickets.length === 0 ? (
          <div className="text-center text-slate-500 text-sm py-12 px-6">
            No tickets in this view.
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="text-center text-slate-500 text-sm py-12 px-6">
            No tickets match &ldquo;{search.trim()}&rdquo;.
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
