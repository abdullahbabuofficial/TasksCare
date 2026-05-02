import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Inbox, Loader2, RefreshCcw } from "lucide-react";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useAuth } from "@/auth/AuthProvider";
import { listTickets } from "@/api/tickets";
import { getProfilesByIds } from "@/api/profiles";
import { getSupabase } from "@/lib/supabase";
import type { InboxFilter, ProfileLite, SupportTicket } from "@/types/support";
import { InboxFilterTabs } from "@/components/InboxFilterTabs";
import { TicketListItem } from "@/components/TicketListItem";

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
  const channelRef = useRef<RealtimeChannel | null>(null);

  const loadUsersFor = useCallback(async (rows: SupportTicket[]) => {
    const ids = rows.map((t) => t.user_id);
    if (ids.length === 0) return;
    try {
      const map = await getProfilesByIds(ids);
      setUsers((prev) => ({ ...prev, ...map }));
    } catch (err) {
      console.error("[inbox] profile fetch failed", err);
    }
  }, []);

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

  // Realtime subscription on tickets changes (insert / update of any).
  useEffect(() => {
    const sb = getSupabase();
    const ch = sb
      .channel("inbox-tickets")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "support_tickets" },
        () => {
          void reload();
        },
      )
      .subscribe();
    channelRef.current = ch;
    return () => {
      void sb.removeChannel(ch);
      channelRef.current = null;
    };
  }, [reload]);

  const counts = useMemo<Record<InboxFilter, number>>(() => {
    const mine = tickets.filter((t) => t.assignee_id === meId).length;
    const unassigned = tickets.filter((t) => t.assignee_id == null).length;
    return { mine, unassigned, all: tickets.length };
  }, [tickets, meId]);

  return (
    <section className="w-[380px] shrink-0 border-r border-slate-800 bg-slate-950 flex flex-col">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2 text-slate-200">
          <Inbox className="w-4 h-4 text-indigo-300" />
          <span className="text-sm font-medium">Inbox</span>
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

      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center text-slate-500 text-sm py-10">
            <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading…
          </div>
        ) : tickets.length === 0 ? (
          <div className="text-center text-slate-500 text-sm py-12 px-6">
            No tickets in this view.
          </div>
        ) : (
          tickets.map((t) => (
            <TicketListItem
              key={t.id}
              ticket={t}
              user={users[t.user_id]}
              active={t.id === selectedId}
              onClick={() => onSelect(t.id)}
            />
          ))
        )}
      </div>
    </section>
  );
}
