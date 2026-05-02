import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useAuth } from "@/auth/AuthProvider";
import { getTicket } from "@/api/tickets";
import { listMessages, postMessage } from "@/api/messages";
import { getProfile } from "@/api/profiles";
import { getSupabase } from "@/lib/supabase";
import type { ProfileLite, SupportMessage, SupportTicket } from "@/types/support";
import { ChatBubble } from "@/components/ChatBubble";
import { ChatComposer } from "@/components/ChatComposer";
import { TicketSidebar } from "@/components/TicketSidebar";
import { StatusBadge } from "@/components/StatusBadge";
import { PriorityBadge } from "@/components/PriorityBadge";

interface Props {
  ticketId: string;
}

export function TicketPage({ ticketId }: Props) {
  const { profile } = useAuth();
  const meId = profile?.id ?? "";

  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [user, setUser] = useState<ProfileLite | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const reloadTicket = useCallback(async () => {
    try {
      const t = await getTicket(ticketId);
      setTicket(t);
      if (t?.user_id) {
        const p = await getProfile(t.user_id);
        setUser(p);
      } else {
        setUser(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load ticket");
    }
  }, [ticketId]);

  const reloadMessages = useCallback(async () => {
    try {
      const rows = await listMessages(ticketId);
      setMessages(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load messages");
    }
  }, [ticketId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void Promise.all([reloadTicket(), reloadMessages()]).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [reloadTicket, reloadMessages]);

  // Realtime: subscribe to messages for this specific ticket.
  useEffect(() => {
    const sb = getSupabase();
    const ch = sb
      .channel(`ticket-${ticketId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "support_messages",
          filter: `ticket_id=eq.${ticketId}`,
        },
        () => {
          void reloadMessages();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "support_tickets",
          filter: `id=eq.${ticketId}`,
        },
        () => {
          void reloadTicket();
        },
      )
      .subscribe();
    channelRef.current = ch;
    return () => {
      void sb.removeChannel(ch);
      channelRef.current = null;
    };
  }, [ticketId, reloadMessages, reloadTicket]);

  // Auto-scroll to bottom when new messages arrive.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const handleSend = useCallback(
    async (body: string, internal: boolean) => {
      if (!meId) {
        toast.error("Not signed in");
        return;
      }
      try {
        await postMessage({ ticketId, authorId: meId, body, internal });
        await reloadMessages();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to send message");
      }
    },
    [ticketId, meId, reloadMessages],
  );

  if (loading || !ticket) {
    return (
      <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
        <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading ticket…
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-0 flex">
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="px-5 py-3 border-b border-slate-800 bg-slate-950 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1">
              <MessageSquare className="w-3.5 h-3.5" /> Ticket
            </div>
            <h1 className="text-base font-semibold text-slate-100 truncate">{ticket.subject}</h1>
            <div className="flex items-center gap-1.5 mt-1.5">
              <StatusBadge status={ticket.status} />
              <PriorityBadge priority={ticket.priority} />
              {ticket.category && (
                <span className="text-[10px] uppercase tracking-wider text-slate-400">
                  {ticket.category}
                </span>
              )}
            </div>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3 bg-slate-950"
        >
          {messages.length === 0 ? (
            <div className="text-center text-slate-500 text-sm py-10">No messages yet.</div>
          ) : (
            messages.map((m) => (
              <ChatBubble
                key={m.id}
                message={m}
                authorName={
                  m.author_role === "consultant"
                    ? m.author_id === meId
                      ? "You"
                      : "Consultant"
                    : (user?.full_name ?? user?.email ?? "User")
                }
              />
            ))
          )}
        </div>

        <ChatComposer onSubmit={handleSend} />
      </div>
      <TicketSidebar ticket={ticket} user={user} meId={meId} onChanged={() => void reloadTicket()} />
    </div>
  );
}
