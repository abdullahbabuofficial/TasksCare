import { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  ArrowLeft,
  FileQuestion,
  Loader2,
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
import { cn } from "@/lib/cn";
import { useStickyScroll } from "@/lib/useStickyScroll";
import type { ProfileLite, SupportMessage, SupportTicket } from "@/types/support";
import { ChatComposer } from "@/components/ChatComposer";
import { TicketSidebar } from "@/components/TicketSidebar";
import { StatusBadge } from "@/components/StatusBadge";
import { PriorityBadge } from "@/components/PriorityBadge";
import { MessageList } from "@/components/MessageList";

const STATUS_DOT: Record<string, { cls: string; label: string }> = {
  open: { cls: "bg-blue-400", label: "Open" },
  pending_user: { cls: "bg-amber-400", label: "Awaiting user" },
  pending_staff: { cls: "bg-violet-400", label: "Awaiting staff" },
  resolved: { cls: "bg-emerald-400", label: "Resolved" },
  closed: { cls: "bg-slate-400", label: "Closed" },
};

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

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 1280px)");
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) setDetailsOpen(false);
    };
    if (mq.matches) setDetailsOpen(false);
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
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
      <div className="flex-1 min-w-0 flex flex-col bg-[#0a0e1a]">
        <div className="lg:hidden py-1.5 pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] border-b border-[#1c2541] bg-[#0f1729]/95 flex items-center">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to inbox"
            className="min-w-11 min-h-11 [@media(pointer:fine)]:min-w-8 [@media(pointer:fine)]:min-h-8 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-200 bg-[#131d33] hover:bg-[#1a2440] border border-[#2d3b5e] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Back to inbox</span>
          </button>
        </div>
        <div
          role="status"
          aria-live="polite"
          className="flex-1 flex items-center justify-center text-slate-400 text-sm px-4"
        >
          <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#3d8bff]" aria-hidden="true" /> Loading ticket…
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex-1 min-w-0 flex items-center justify-center bg-[#0a0e1a] px-4 py-8">
        <div
          role="alert"
          className="max-w-md w-full rounded-2xl border border-[#1c2541] bg-[#0f1729] p-6 shadow-2xl text-center"
        >
          <div className="mx-auto mb-3.5 size-12 rounded-2xl bg-rose-500/15 ring-1 ring-rose-400/35 flex items-center justify-center">
            <AlertTriangle className="w-6 h-6 text-rose-300" aria-hidden="true" />
          </div>
          <h1 className="font-display text-base font-semibold text-slate-100">
            Couldn&rsquo;t load ticket
          </h1>
          <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">{loadError}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="min-h-11 [@media(pointer:fine)]:min-h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0057d9] hover:bg-[#1a6ef0] px-4 py-2 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <RefreshCcw className="w-4 h-4" aria-hidden="true" /> Retry
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-11 [@media(pointer:fine)]:min-h-9 inline-flex items-center justify-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] px-4 py-2 text-sm font-medium text-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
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
      <div className="flex-1 min-w-0 flex items-center justify-center bg-[#0a0e1a] px-4 py-8">
        <div className="max-w-md w-full rounded-2xl border border-[#1c2541] bg-[#0f1729] p-6 shadow-2xl text-center">
          <div className="mx-auto mb-3.5 size-12 rounded-2xl bg-[#131d33] ring-1 ring-[#2d3b5e] flex items-center justify-center">
            <FileQuestion className="w-6 h-6 text-slate-300" aria-hidden="true" />
          </div>
          <h1 className="font-display text-base font-semibold text-slate-100">Ticket not found</h1>
          <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
            This ticket may have been removed, or you may not have access to it.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-5 min-h-11 [@media(pointer:fine)]:min-h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-[#0057d9] hover:bg-[#1a6ef0] px-4 py-2 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to inbox
          </button>
        </div>
      </div>
    );
  }

  const statusMeta = STATUS_DOT[ticket.status] ?? {
    cls: "bg-slate-400",
    label: ticket.status,
  };

  return (
    <Dialog.Root open={detailsOpen} onOpenChange={setDetailsOpen}>
      <div className="flex-1 min-w-0 flex min-h-0">
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          <div className="shrink-0 py-2 lg:py-3 pl-[max(0.5rem,env(safe-area-inset-left,0px))] pr-[max(0.5rem,env(safe-area-inset-right,0px))] lg:px-5 border-b border-[#1c2541] bg-[#0f1729]/95 backdrop-blur flex items-center lg:items-start justify-between gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to inbox"
              title="Back to inbox"
              className="lg:hidden shrink-0 min-w-11 min-h-11 [@media(pointer:fine)]:min-w-8 [@media(pointer:fine)]:min-h-8 inline-flex items-center justify-center rounded-lg text-slate-200 bg-[#131d33] hover:bg-[#1a2440] border border-[#2d3b5e] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  title={statusMeta.label}
                  className={cn("lg:hidden w-2.5 h-2.5 rounded-full shrink-0", statusMeta.cls)}
                />
                <span className="sr-only lg:hidden">Status: {statusMeta.label}.</span>
                <h1
                  className="font-display min-w-0 text-sm lg:text-base font-semibold tracking-tight text-slate-100 truncate"
                  title={ticket.subject}
                >
                  {ticket.subject}
                </h1>
              </div>
              <div className="hidden lg:flex flex-wrap items-center gap-1.5 mt-1.5">
                <StatusBadge status={ticket.status} />
                <PriorityBadge priority={ticket.priority} />
                {ticket.category && (
                  <span className="inline-flex items-center h-5 px-2 rounded-full text-[11px] leading-none uppercase tracking-wider text-slate-300 bg-[#131d33] ring-1 ring-[#2d3b5e]">
                    {ticket.category}
                  </span>
                )}
              </div>
            </div>

            <Dialog.Trigger asChild>
              <button
                type="button"
                aria-label="Ticket details"
                title="Ticket details"
                className="xl:hidden shrink-0 min-w-11 min-h-11 [@media(pointer:fine)]:min-w-9 [@media(pointer:fine)]:min-h-9 inline-flex items-center justify-center gap-1.5 rounded-lg lg:px-3 text-xs font-medium text-slate-200 bg-[#131d33] hover:bg-[#1a2440] border border-[#2d3b5e] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                <PanelRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">Details</span>
              </button>
            </Dialog.Trigger>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-4 pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] sm:pl-[max(1.25rem,env(safe-area-inset-left,0px))] sm:pr-[max(1.25rem,env(safe-area-inset-right,0px))] bg-[#0a0e1a]"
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

        {/* Slide-over Details Dialog on < xl */}
        <Dialog.Portal>
          <Dialog.Overlay className="xl:hidden fixed inset-0 z-50 bg-[#0a0e1a]/75 backdrop-blur-xs" />
          <Dialog.Content
            className="xl:hidden fixed inset-y-0 right-0 z-50 w-[min(24rem,calc(100vw-2.5rem))] h-dvh bg-[#0f1729]/95 backdrop-blur border-l border-[#1c2541] shadow-2xl flex flex-col overscroll-contain pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pr-[env(safe-area-inset-right,0px)] focus:outline-none"
          >
            <div className="shrink-0 min-h-14 px-4 py-1.5 border-b border-[#1c2541] flex items-center justify-between gap-2">
              <Dialog.Title className="font-display text-sm font-semibold text-slate-100">
                Ticket details
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                Customer profile, ticket status, assignment, and ticket metadata.
              </Dialog.Description>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close ticket details"
                  className="inline-flex items-center justify-center min-w-11 min-h-11 [@media(pointer:fine)]:min-w-8 [@media(pointer:fine)]:min-h-8 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-[#1a2440] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>
            <TicketSidebar
              ticket={ticket}
              user={user}
              meId={meId}
              onChanged={() => void reloadTicketOnly()}
              embedded
            />
          </Dialog.Content>
        </Dialog.Portal>
      </div>
    </Dialog.Root>
  );
}
