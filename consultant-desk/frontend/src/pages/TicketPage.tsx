import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  FileQuestion,
  Loader2,
  MessageSquare,
  PanelRight,
  RefreshCcw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useAuth } from "@/auth/AuthProvider";
import { getTicket } from "@/api/tickets";
import {
  deleteSupportAttachment,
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
  onBack: () => void;
}

export function TicketPage({ ticketId, onBack }: Props) {
  const { profile } = useAuth();
  const meId = profile?.id ?? "";

  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [user, setUser] = useState<ProfileLite | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [removingAttachmentId, setRemovingAttachmentId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const requestSeqRef = useRef(0);
  const detailsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeDrawerRef = useRef<HTMLButtonElement | null>(null);
  const { ref: scrollRef, stick } = useStickyScroll<HTMLDivElement>();

  const reloadTicketOnly = useCallback(async () => {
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
      toast.error(err instanceof Error ? err.message : "Failed to refresh ticket");
    }
  }, [ticketId]);

  const loadAll = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setLoadError(null);
    try {
      const [t, rows] = await Promise.all([getTicket(ticketId), listMessages(ticketId)]);
      if (seq !== requestSeqRef.current) return;
      setTicket(t);
      setMessages(rows);
      if (t?.user_id) {
        try {
          const p = await getProfile(t.user_id);
          if (seq === requestSeqRef.current) setUser(p);
        } catch (err) {
          console.error("[ticket] failed to load customer profile", err);
          if (seq === requestSeqRef.current) setUser(null);
        }
      } else {
        setUser(null);
      }
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      const msg = err instanceof Error ? err.message : "Failed to load ticket";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    setTicket(null);
    setUser(null);
    setMessages([]);
    setLoadError(null);
    setDetailsOpen(false);
    void loadAll();
    return () => {
      requestSeqRef.current += 1;
    };
  }, [loadAll]);

  // Close mobile/tablet details drawer on Escape and manage focus.
  useEffect(() => {
    if (!detailsOpen) return;
    queueMicrotask(() => closeDrawerRef.current?.focus());
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDetailsOpen(false);
        queueMicrotask(() => detailsTriggerRef.current?.focus());
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [detailsOpen]);

  const closeDetailsDrawer = useCallback(() => {
    setDetailsOpen(false);
    queueMicrotask(() => detailsTriggerRef.current?.focus());
  }, []);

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
      let uploadedPath: string | null = null;
      try {
        let attachment = null;
        if (file) {
          attachment = await uploadSupportAttachment({ ticketId, file });
          uploadedPath = attachment.path;
        }
        const real = await postMessage({
          ticketId,
          authorId: meId,
          body,
          internal,
          attachment,
        });
        uploadedPath = null;
        setMessages((prev) => mergeMessage(prev, real));
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
        if (uploadedPath) {
          void deleteSupportAttachment(uploadedPath).catch((cleanupErr) => {
            console.warn("[support] failed to delete orphaned attachment", cleanupErr);
          });
        }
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

  if (loading) {
    return (
      <div className="flex-1 min-w-0 flex flex-col bg-slate-950">
        <div className="lg:hidden px-4 py-2 border-b border-slate-800">
          <button
            type="button"
            onClick={onBack}
            className="min-h-11 inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to inbox
          </button>
        </div>
        <div
          role="status"
          aria-live="polite"
          className="flex-1 flex items-center justify-center text-slate-400 text-sm px-4"
        >
          <Loader2 className="w-4 h-4 animate-spin mr-2" aria-hidden="true" /> Loading ticket…
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex-1 min-w-0 flex items-center justify-center bg-slate-950 px-4 py-8">
        <div
          role="alert"
          className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center"
        >
          <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-rose-500/15 ring-1 ring-rose-400/40 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-rose-300" aria-hidden="true" />
          </div>
          <h1 className="text-base font-semibold text-slate-100">
            Couldn&rsquo;t load ticket
          </h1>
          <p className="text-sm text-slate-400 mt-1.5">{loadError}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="min-h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 px-4 py-2 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
            >
              <RefreshCcw className="w-4 h-4" aria-hidden="true" /> Retry
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-slate-800 hover:bg-slate-700 px-4 py-2 text-sm font-medium text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to inbox
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="flex-1 min-w-0 flex items-center justify-center bg-slate-950 px-4 py-8">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
          <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-slate-800 ring-1 ring-slate-700 flex items-center justify-center">
            <FileQuestion className="w-6 h-6 text-slate-300" aria-hidden="true" />
          </div>
          <h1 className="text-base font-semibold text-slate-100">Ticket not found</h1>
          <p className="text-sm text-slate-400 mt-1.5">
            This ticket may have been removed, or you may not have access to it.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-5 min-h-11 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 px-4 py-2 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to inbox
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-0 flex min-h-0">
      <div className="flex-1 min-w-0 flex flex-col min-h-0">
        <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-800 bg-slate-950">
          <div className="flex items-center justify-between gap-2 mb-2 xl:hidden">
            <button
              type="button"
              onClick={onBack}
              className="lg:hidden min-h-11 inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" /> Back to inbox
            </button>
            <div className="hidden lg:flex items-center gap-2 text-[11px] text-slate-400">
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" /> Ticket
            </div>
            <button
              ref={detailsTriggerRef}
              type="button"
              onClick={() => setDetailsOpen(true)}
              aria-expanded={detailsOpen}
              aria-controls="ticket-details-drawer"
              className="min-h-11 sm:min-h-9 inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-800 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <PanelRight className="w-4 h-4 shrink-0" aria-hidden="true" /> Details
            </button>
          </div>

          <div className="min-w-0">
            <div className="hidden xl:flex items-center gap-2 text-[11px] text-slate-400 mb-1">
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" /> Ticket
            </div>
            <h1 className="text-base font-semibold text-slate-100 break-words sm:truncate">
              {ticket.subject}
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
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

        <div
          ref={scrollRef}
          className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 bg-slate-950"
        >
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

      {/* Inline sidebar on >= xl */}
      <TicketSidebar
        ticket={ticket}
        user={user}
        meId={meId}
        onChanged={() => void reloadTicketOnly()}
      />

      {/* Slide-over Details Drawer on < xl */}
      {detailsOpen && (
        <div className="xl:hidden fixed inset-0 z-50 flex justify-end">
          <div
            aria-hidden="true"
            onClick={closeDetailsDrawer}
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
          />
          <div
            id="ticket-details-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Ticket details"
            className="relative z-10 w-full max-w-sm h-full bg-slate-950 border-l border-slate-800 shadow-2xl flex flex-col"
          >
            <div className="shrink-0 h-14 px-4 border-b border-slate-800 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-100">Ticket details</h2>
              <button
                ref={closeDrawerRef}
                type="button"
                aria-label="Close ticket details"
                onClick={closeDetailsDrawer}
                className="inline-flex items-center justify-center min-w-11 min-h-11 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <TicketSidebar
              ticket={ticket}
              user={user}
              meId={meId}
              onChanged={() => void reloadTicketOnly()}
              embedded
            />
          </div>
        </div>
      )}
    </div>
  );
}
