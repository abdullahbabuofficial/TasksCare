/**
 * SupportChatDialog
 * -----------------
 * The user-facing live-chat UI. Opens from `UserHelp` when the user clicks
 * the "Live Chat" row. Hits the same `support_tickets` / `support_messages`
 * tables that the standalone Consultant Desk reads, with RLS keeping each
 * user scoped to their own tickets.
 *
 * Three views:
 *   1. List   — the user's existing tickets, plus a "Start new conversation"
 *               action when the list is empty or by tapping "New".
 *   2. New    — subject + first message form; calls the
 *               `create_support_ticket` RPC for atomic ticket+message insert.
 *   3. Thread — the chat conversation for a chosen ticket, with a Realtime
 *               subscription that streams in consultant replies. Internal
 *               notes are hidden by RLS so users never see them.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  ShieldCheck,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { cn } from "@/lib/utils";
import { useApp } from "../contexts/AppContext";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import {
  createSupportTicket,
  listMyTickets,
  listSupportMessages,
  postUserMessage,
  resolveMyTicket,
  type SupportMessage,
  type SupportTicket,
} from "@/lib/api/supportApi";

interface SupportChatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type View = { kind: "list" } | { kind: "new" } | { kind: "thread"; ticketId: string };

const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  pending_user: "Awaiting your reply",
  pending_staff: "With our team",
  resolved: "Resolved",
  closed: "Closed",
};

const STATUS_TONE: Record<string, string> = {
  open: "bg-primary/10 text-primary",
  pending_user: "bg-warning/15 text-warning",
  pending_staff: "bg-accent/15 text-accent-foreground",
  resolved: "bg-success/10 text-success",
  closed: "bg-muted text-muted-foreground",
};

function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const now = Date.now();
  const diffMs = now - d.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diffMs < minute) return "just now";
  if (diffMs < hour) return `${Math.floor(diffMs / minute)}m ago`;
  if (diffMs < day) return `${Math.floor(diffMs / hour)}h ago`;
  if (diffMs < 7 * day) return `${Math.floor(diffMs / day)}d ago`;
  return d.toLocaleDateString();
}

export function SupportChatDialog({ open, onOpenChange }: SupportChatDialogProps) {
  const { user } = useApp();
  const userId = user?.id ?? "";
  const [view, setView] = useState<View>({ kind: "list" });

  // Reset view when dialog closes/reopens.
  useEffect(() => {
    if (open) setView({ kind: "list" });
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "sm:max-w-lg p-0 gap-0 overflow-hidden",
          "h-[85vh] sm:h-[640px] max-h-[640px]",
          "flex flex-col",
        )}
      >
        <DialogHeader className="px-4 py-3 border-b flex flex-row items-center gap-2 space-y-0">
          {view.kind !== "list" && (
            <button
              onClick={() => setView({ kind: "list" })}
              className="-ml-1 inline-flex size-8 items-center justify-center rounded-md hover:bg-muted/60"
              aria-label="Back"
              type="button"
            >
              <ArrowLeft className="size-4" />
            </button>
          )}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
              <MessageCircle className="size-4" strokeWidth={2.25} />
            </span>
            <div className="min-w-0">
              <DialogTitle className="text-sm font-semibold leading-tight">
                {view.kind === "thread"
                  ? "Conversation"
                  : view.kind === "new"
                    ? "New conversation"
                    : "Live Chat Support"}
              </DialogTitle>
              <DialogDescription className="text-[11px] text-muted-foreground leading-tight">
                {view.kind === "thread"
                  ? "Replies arrive here automatically."
                  : "We typically reply within a few hours."}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 flex flex-col">
          {!userId ? (
            <NotSignedIn />
          ) : view.kind === "list" ? (
            <TicketsList
              userId={userId}
              onOpenTicket={(id) => setView({ kind: "thread", ticketId: id })}
              onNew={() => setView({ kind: "new" })}
            />
          ) : view.kind === "new" ? (
            <NewTicketForm
              onCreated={(id) => setView({ kind: "thread", ticketId: id })}
              onCancel={() => setView({ kind: "list" })}
            />
          ) : (
            <ChatThread
              ticketId={view.ticketId}
              userId={userId}
              onResolved={() => setView({ kind: "list" })}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function NotSignedIn() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-center p-8">
      <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-muted">
        <ShieldCheck className="size-5 text-muted-foreground" />
      </div>
      <p className="text-sm font-medium">Sign in to start a chat</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Live support is available to signed-in users only.
      </p>
    </div>
  );
}

function TicketsList({
  userId,
  onOpenTicket,
  onNew,
}: {
  userId: string;
  onOpenTicket: (id: string) => void;
  onNew: () => void;
}) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const rows = await listMyTickets();
      setTickets(rows);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load tickets");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Realtime: refresh list when any of this user's tickets change.
  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    const ch = sb
      .channel(`support-mine-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "support_tickets",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void reload();
        },
      )
      .subscribe();
    return () => {
      void sb.removeChannel(ch);
    };
  }, [userId, reload]);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">
          {tickets.length === 0 ? "No conversations yet" : "Your conversations"}
        </p>
        <Button size="sm" onClick={onNew} className="h-7 text-xs">
          <Plus className="size-3.5" /> New
        </Button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center text-muted-foreground text-sm py-12">
            <Loader2 className="size-4 animate-spin mr-2" /> Loading…
          </div>
        ) : tickets.length === 0 ? (
          <EmptyTicketsCTA onNew={onNew} />
        ) : (
          <ul className="divide-y">
            {tickets.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => onOpenTicket(t.id)}
                  className="w-full text-left px-4 py-3 hover:bg-muted/40 transition-colors"
                  type="button"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium line-clamp-1">{t.subject}</p>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {shortDate(t.last_message_at)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span
                      className={cn(
                        "inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium",
                        STATUS_TONE[t.status] ?? "bg-muted text-muted-foreground",
                      )}
                    >
                      {STATUS_LABEL[t.status] ?? t.status}
                    </span>
                    {t.assignee_id && (
                      <span className="text-[10px] text-muted-foreground">
                        Consultant assigned
                      </span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function EmptyTicketsCTA({ onNew }: { onNew: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center text-center px-8 py-10">
      <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-primary/10">
        <MessageCircle className="size-5 text-primary" />
      </div>
      <p className="text-sm font-medium">Need a hand?</p>
      <p className="mt-1 text-xs text-muted-foreground max-w-xs">
        Start a conversation with our consultants. Replies come straight here in real time.
      </p>
      <Button onClick={onNew} className="mt-4">
        <Plus className="size-4" /> Start a conversation
      </Button>
    </div>
  );
}

function NewTicketForm({
  onCreated,
  onCancel,
}: {
  onCreated: (ticketId: string) => void;
  onCancel: () => void;
}) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    const s = subject.trim();
    const b = body.trim();
    if (!s) {
      toast.error("Add a short subject");
      return;
    }
    if (!b) {
      toast.error("Tell us what's going on");
      return;
    }
    setSubmitting(true);
    try {
      const id = await createSupportTicket({ subject: s, body: b });
      toast.success("Conversation started");
      onCreated(id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start conversation");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Subject</label>
          <Input
            placeholder="e.g. Withdrawal not credited"
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={submitting}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Message</label>
          <textarea
            rows={6}
            maxLength={10_000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            disabled={submitting}
            placeholder="Share details — task ID, transaction ID, screenshots described in words, etc."
            className={cn(
              "w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-sm",
              "placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "disabled:cursor-not-allowed disabled:opacity-50",
            )}
          />
          <p className="text-[11px] text-muted-foreground text-right">
            {body.length}/10000
          </p>
        </div>
      </div>
      <div className="border-t px-4 py-3 flex items-center justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button onClick={() => void submit()} disabled={submitting}>
          {submitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          Send
        </Button>
      </div>
    </div>
  );
}

function ChatThread({
  ticketId,
  userId,
  onResolved,
}: {
  ticketId: string;
  userId: string;
  onResolved: () => void;
}) {
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const reload = useCallback(async () => {
    try {
      const sb = getSupabaseBrowserClient();
      const [{ data: tRow, error: tErr }, msgs] = await Promise.all([
        sb
          .from("support_tickets")
          .select(
            "id,user_id,subject,category,priority,status,source,assignee_id,created_at,updated_at,last_message_at",
          )
          .eq("id", ticketId)
          .maybeSingle(),
        listSupportMessages(ticketId),
      ]);
      if (tErr) throw tErr;
      setTicket((tRow as SupportTicket | null) ?? null);
      setMessages(msgs);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load conversation");
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    const ch = sb
      .channel(`support-thread-${ticketId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "support_messages",
          filter: `ticket_id=eq.${ticketId}`,
        },
        () => {
          void reload();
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
          void reload();
        },
      )
      .subscribe();
    channelRef.current = ch;
    return () => {
      void sb.removeChannel(ch);
      channelRef.current = null;
    };
  }, [ticketId, reload]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const closed = useMemo(
    () => ticket?.status === "resolved" || ticket?.status === "closed",
    [ticket?.status],
  );

  async function send() {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await postUserMessage({ ticketId, authorId: userId, body });
      setDraft("");
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  }

  async function markResolved() {
    try {
      await resolveMyTicket(ticketId);
      toast.success("Marked as resolved");
      onResolved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update status");
    }
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
        <Loader2 className="size-4 animate-spin mr-2" /> Loading conversation…
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm px-6 text-center">
        Conversation not found.
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="px-4 py-2.5 border-b bg-muted/30 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{ticket.subject}</p>
          <span
            className={cn(
              "mt-0.5 inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium",
              STATUS_TONE[ticket.status] ?? "bg-muted text-muted-foreground",
            )}
          >
            {STATUS_LABEL[ticket.status] ?? ticket.status}
          </span>
        </div>
        {!closed && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void markResolved()}
            className="h-7 text-xs"
          >
            <CheckCircle2 className="size-3.5" /> Resolve
          </Button>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-2">
        {messages.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-8">No messages yet.</div>
        ) : (
          messages.map((m) => <Bubble key={m.id} message={m} mine={m.author_id === userId} />)
        )}
      </div>

      <div className="border-t bg-background p-2.5 flex items-end gap-2">
        <textarea
          rows={2}
          maxLength={10_000}
          disabled={sending || closed}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder={closed ? "This conversation is closed." : "Type a message…"}
          className={cn(
            "flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm",
            "placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        />
        <Button
          size="icon"
          onClick={() => void send()}
          disabled={sending || closed || !draft.trim()}
          aria-label="Send message"
        >
          {sending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </div>
    </div>
  );
}

function Bubble({ message, mine }: { message: SupportMessage; mine: boolean }) {
  if (message.author_role === "system") {
    return (
      <div className="text-center text-[11px] text-muted-foreground py-1">
        {message.body} · {shortDate(message.created_at)}
      </div>
    );
  }
  return (
    <div className={cn("flex w-full", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap break-words shadow-sm",
          mine
            ? "bg-primary text-primary-foreground rounded-br-md"
            : "bg-muted text-foreground rounded-bl-md",
        )}
      >
        {!mine && (
          <div className="text-[10px] uppercase tracking-wider font-semibold mb-0.5 opacity-70">
            Consultant
          </div>
        )}
        <div className="leading-relaxed">{message.body}</div>
        <div
          className={cn(
            "mt-1 text-[10px] text-right",
            mine ? "text-primary-foreground/70" : "text-muted-foreground",
          )}
        >
          {shortDate(message.created_at)}
        </div>
      </div>
    </div>
  );
}
