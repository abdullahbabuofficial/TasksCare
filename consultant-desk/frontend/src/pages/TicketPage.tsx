import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useAuth } from "@/auth/AuthProvider";
import { getTicket } from "@/api/tickets";
import {
  listMessages,
  postMessage,
  removeSupportMessageAttachment,
  uploadSupportAttachment,
} from "@/api/messages";
import { getProfile } from "@/api/profiles";
import { getSupabase } from "@/lib/supabase";
import { makeOptimisticId, mergeMessage } from "@/lib/chat";
import { useStickyScroll } from "@/lib/useStickyScroll";
import type { ProfileLite, SupportMessage, SupportTicket } from "@/types/support";
import { ChatComposer } from "@/components/ChatComposer";
import { TicketSidebar } from "@/components/TicketSidebar";
import { StatusBadge } from "@/components/StatusBadge";
import { PriorityBadge } from "@/components/PriorityBadge";
import { MessageList } from "@/components/MessageList";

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
  const [removingAttachmentId, setRemovingAttachmentId] = useState<string | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const { ref: scrollRef, stick } = useStickyScroll<HTMLDivElement>();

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

  useEffect(() => {
    const sb = getSupabase();
    const ch = sb
      .channel(`ticket-${ticketId}-${meId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "support_messages",
          filter: `ticket_id=eq.${ticketId}`,
        },
        (payload) => {
          const row = payload.new as SupportMessage;
          setMessages((prev) => mergeMessage(prev, row));
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "support_messages",
          filter: `ticket_id=eq.${ticketId}`,
        },
        (payload) => {
          const row = payload.new as SupportMessage;
          setMessages((prev) => mergeMessage(prev, row));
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
        (payload) => {
          const row = payload.new as SupportTicket;
          setTicket((prev) => (prev ? { ...prev, ...row } : row));
        },
      )
      .subscribe();
    channelRef.current = ch;
    return () => {
      void sb.removeChannel(ch);
      channelRef.current = null;
    };
  }, [ticketId, meId]);

  useEffect(() => {
    stick();
  }, [messages.length, stick]);

  const handleSend = useCallback(
    async (body: string, internal: boolean, file: File | null) => {
      if (!meId) {
        toast.error("Not signed in");
        return;
      }
      const optimistic: SupportMessage = {
        id: makeOptimisticId(),
        ticket_id: ticketId,
        author_id: meId,
        author_role: "consultant",
        body: body || (file ? "(attachment)" : ""),
        internal,
        created_at: new Date().toISOString(),
        attachment_path: null,
        attachment_name: file?.name ?? null,
        attachment_mime: file?.type ?? null,
        attachment_size: file?.size ?? null,
      };
      setMessages((prev) => mergeMessage(prev, optimistic));
      try {
        let attachment = null;
        if (file) {
          attachment = await uploadSupportAttachment({ ticketId, file });
        }
        const real = await postMessage({
          ticketId,
          authorId: meId,
          body,
          internal,
          attachment,
        });
        setMessages((prev) => mergeMessage(prev, real));
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
        toast.error(err instanceof Error ? err.message : "Failed to send message");
      }
    },
    [ticketId, meId],
  );

  const handleRemoveAttachment = useCallback(
    async (messageId: string) => {
      const prev = messages;
      setRemovingAttachmentId(messageId);
      setMessages((list) =>
        list.map((m) =>
          m.id === messageId
            ? {
                ...m,
                attachment_path: null,
                attachment_name: null,
                attachment_mime: null,
                attachment_size: null,
                body:
                  m.body.trim() === "(attachment)" ? "Attachment removed." : m.body,
              }
            : m,
        ),
      );
      try {
        await removeSupportMessageAttachment(messageId);
      } catch (err) {
        setMessages(prev);
        toast.error(err instanceof Error ? err.message : "Could not remove attachment");
      } finally {
        setRemovingAttachmentId(null);
      }
    },
    [messages],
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
                <span className="text-[11px] uppercase tracking-wider text-slate-400">
                  {ticket.category}
                </span>
              )}
            </div>
          </div>
        </div>

        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-5 py-4 bg-slate-950">
          <MessageList
            messages={messages}
            meId={meId}
            customerName={user?.full_name ?? user?.email}
            onRemoveAttachment={handleRemoveAttachment}
            removingAttachmentId={removingAttachmentId}
          />
        </div>

        <ChatComposer
          onSubmit={handleSend}
          customerName={user?.full_name ?? user?.email}
          ticketSubject={ticket.subject}
        />
      </div>
      <TicketSidebar
        ticket={ticket}
        user={user}
        meId={meId}
        onChanged={() => void reloadTicket()}
      />
    </div>
  );
}
