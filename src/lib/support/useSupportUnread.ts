/**
 * useSupportUnread
 * ----------------
 * Tracks the unread support-message count for the signed-in user.
 *
 * "Unread" means: the ticket's `last_message_at` is newer than the
 * timestamp the user has marked as seen for that ticket
 * (`localStorage["taskscare.support.lastSeen"]`). Tickets in
 * `resolved` / `closed` states never count as unread.
 *
 * The hook keeps itself current via a Supabase Realtime subscription
 * filtered by `user_id`, plus a refresh on window focus as a backstop
 * for missed events.
 */

import { useCallback, useEffect, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import { listMyTickets, type SupportTicket } from "@/lib/api/supportApi";

const SEEN_KEY = "taskscare.support.lastSeen";

export type SeenMap = Record<string, string>;

export function loadSeenMap(): SeenMap {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? (JSON.parse(raw) as SeenMap) : {};
  } catch {
    return {};
  }
}

export function saveSeenMap(map: SeenMap) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(map));
    // Notify listeners in the same tab (storage event only fires in *other* tabs).
    window.dispatchEvent(new CustomEvent("taskscare:support-seen-changed"));
  } catch {
    // best-effort
  }
}

export function markTicketSeen(ticketId: string, lastMessageAt: string) {
  const map = loadSeenMap();
  if (map[ticketId] !== lastMessageAt) {
    map[ticketId] = lastMessageAt;
    saveSeenMap(map);
  }
}

function computeUnread(tickets: SupportTicket[], seen: SeenMap): number {
  let n = 0;
  for (const t of tickets) {
    if (t.status === "closed" || t.status === "resolved") continue;
    const seenAt = seen[t.id];
    if (!seenAt || seenAt < t.last_message_at) n++;
  }
  return n;
}

export function useSupportUnread(userId: string | null | undefined): number {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [seen, setSeen] = useState<SeenMap>(() => loadSeenMap());

  const reload = useCallback(async () => {
    if (!userId) return;
    try {
      const rows = await listMyTickets();
      setTickets(rows);
    } catch (err) {
      console.warn("[support-unread] reload failed", err);
    }
  }, [userId]);

  // Initial load.
  useEffect(() => {
    if (!userId) {
      setTickets([]);
      return;
    }
    void reload();
  }, [userId, reload]);

  // Realtime — incremental in-place patches; never refetch wholesale.
  useEffect(() => {
    if (!userId) return;
    const sb = getSupabaseBrowserClient();
    const ch: RealtimeChannel = sb
      .channel(`support-unread-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "support_tickets",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as SupportTicket;
          setTickets((prev) =>
            [row, ...prev.filter((t) => t.id !== row.id)].sort((a, b) =>
              b.last_message_at.localeCompare(a.last_message_at),
            ),
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "support_tickets",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as SupportTicket;
          setTickets((prev) =>
            prev
              .map((t) => (t.id === row.id ? row : t))
              .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at)),
          );
        },
      )
      .subscribe();
    return () => {
      void sb.removeChannel(ch);
    };
  }, [userId]);

  // Cross-tab + same-tab "seen" cache invalidation.
  useEffect(() => {
    function refreshSeen() {
      setSeen(loadSeenMap());
    }
    function onStorage(e: StorageEvent) {
      if (e.key === SEEN_KEY) refreshSeen();
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("taskscare:support-seen-changed", refreshSeen);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("taskscare:support-seen-changed", refreshSeen);
    };
  }, []);

  // Refresh on focus — backstop in case Realtime missed something.
  useEffect(() => {
    if (!userId) return;
    function onFocus() {
      void reload();
    }
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [userId, reload]);

  return computeUnread(tickets, seen);
}
