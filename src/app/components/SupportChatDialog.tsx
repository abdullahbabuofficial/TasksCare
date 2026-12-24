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
 *
 * Enterprise behaviors:
 *   - Optimistic message rendering: outgoing messages appear immediately
 *     and are reconciled with the server row when it arrives.
 *   - In-place state patches from realtime payloads (no whole-table
 *     refetch on every event).
 *   - Sticky-bottom scroll only when the user is already near the
 *     bottom; reading older messages is never interrupted.
 *   - Date separators (Today / Yesterday / explicit date).
 *   - Unread dot per ticket in the conversations list.
 *   - System messages are rendered as quiet activity entries.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Paperclip,
  Plus,
  Send,
  ShieldCheck,
  X,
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
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import { Icon3D } from "./ui/icon-3d";
import { EmptyState } from "./EmptyState";
import { cn } from "@/lib/utils";
import { useApp } from "../contexts/AppContext";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import {
  createSupportTicket,
  listMyTickets,
  listSupportMessages,
  postUserMessage,
  removeSupportMessageAttachment,
  resolveMyTicket,
  uploadSupportAttachment,
  SUPPORT_ATTACHMENT_ALLOWED_MIME,
  SUPPORT_ATTACHMENT_MAX_BYTES,
  type SupportMessage,
  type SupportTicket,
} from "@/lib/api/supportApi";
import { SupportAttachmentBlock } from "./SupportAttachmentBlock";
import {
  dayLabel,
  groupByDay,
  makeOptimisticId,
  mergeMessage,
} from "@/lib/support/chat";
import { markTicketSeen } from "@/lib/support/useSupportUnread";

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
  open: "border-primary/30 bg-primary/10 text-primary",
  pending_user: "border-warning/30 bg-warning/15 text-warning-text",
  pending_staff: "border-accent/30 bg-accent/15 text-accent-text",
  resolved: "border-success/30 bg-success/10 text-success-text",
  closed: "border-border/70 bg-muted text-muted-foreground",
};

interface ThreadHeaderState {
  subject: string;
  status: string;
  closed: boolean;
  onResolve: () => void;
}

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

function timeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

export function SupportChatDialog({ open, onOpenChange }: SupportChatDialogProps) {
  const { user } = useApp();
  const userId = user?.id ?? "";
  const [view, setView] = useState<View>({ kind: "list" });
  const [threadHeader, setThreadHeader] = useState<ThreadHeaderState | null>(null);

  const handleThreadResolved = useCallback(() => {
    setView({ kind: "list" });
  }, []);

  // Reset view when dialog reopens.
  useEffect(() => {
    if (open) {
      setView({ kind: "list" });
      setThreadHeader(null);
    }
  }, [open]);

  useEffect(() => {
    if (view.kind !== "thread") {
      setThreadHeader(null);
    }
  }, [view.kind]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "inset-0 top-0 left-0 translate-x-0 translate-y-0 h-dvh max-h-dvh w-screen max-w-none rounded-none border-0 p-0 gap-0 overflow-hidden pt-[env(safe-area-inset-top,0px)] [&>button:last-child]:top-[calc(0.75rem+env(safe-area-inset-top,0px))]",
          "sm:inset-auto sm:top-[50%] sm:left-[50%] sm:translate-x-[-50%] sm:translate-y-[-50%] sm:h-[min(640px,calc(100dvh-2rem))] sm:max-h-[min(640px,calc(100dvh-2rem))] sm:w-full sm:max-w-lg sm:rounded-2xl sm:border sm:pt-0 sm:[&>button:last-child]:top-3",
          "flex flex-col",
        )}
      >
        <DialogHeader className="px-4 py-3 pr-14 sm:pr-12 border-b flex flex-row items-center gap-2 space-y-0 text-left">
          {view.kind !== "list" && (
            <button
              onClick={() => setView({ kind: "list" })}
              className="-ml-1.5 inline-flex size-11 [@media(pointer:fine)]:size-9 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-lg hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Back"
              type="button"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </button>
          )}
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            {view.kind !== "thread" && (
              <Icon3D icon={MessageCircle} variant="primary" size="sm" />
            )}
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-sm font-semibold leading-tight">
                {view.kind === "thread"
                  ? threadHeader?.subject || "Conversation"
                  : view.kind === "new"
                    ? "New conversation"
                    : "Live Chat Support"}
              </DialogTitle>
              {view.kind === "thread" && threadHeader ? (
                <>
                  <DialogDescription className="sr-only">
                    Live support conversation. Replies arrive automatically.
                  </DialogDescription>
                  <div className="mt-1 flex items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        "py-0 text-[11px] font-medium",
                        STATUS_TONE[threadHeader.status] ?? "border-border/70 bg-muted text-muted-foreground",
                      )}
                    >
                      {STATUS_LABEL[threadHeader.status] ?? threadHeader.status}
                    </Badge>
                  </div>
                </>
              ) : (
                <DialogDescription className="truncate text-[11px] text-muted-foreground leading-tight">
                  {view.kind === "thread"
                    ? "Replies arrive here automatically."
                    : "We typically reply within a few hours."}
                </DialogDescription>
              )}
            </div>
          </div>
          {view.kind === "thread" && threadHeader && !threadHeader.closed && (
            <Button
              variant="ghost"
              size="sm"
              onClick={threadHeader.onResolve}
              className="shrink-0 gap-1 text-xs"
            >
              <CheckCircle2 className="size-3.5" aria-hidden="true" /> Resolve
            </Button>
          )}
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
              onResolved={handleThreadResolved}
              onHeaderChange={setThreadHeader}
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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [seen, setSeen] = useState<Record<string, string>>(() =>
    typeof localStorage !== "undefined"
      ? (JSON.parse(localStorage.getItem("taskscare.support.lastSeen") ?? "{}") as Record<string, string>)
      : {},
  );

  // Pull fresh "seen" state when the dialog reopens or another tab updates it.
  useEffect(() => {
    function refresh() {
      try {
        setSeen(JSON.parse(localStorage.getItem("taskscare.support.lastSeen") ?? "{}"));
      } catch {
        setSeen({});
      }
    }
    window.addEventListener("taskscare:support-seen-changed", refresh);
    return () => window.removeEventListener("taskscare:support-seen-changed", refresh);
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const rows = await listMyTickets();
      setTickets(rows);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load tickets";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  // In-place patches from realtime; no full refetch on every event.
  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    const ch: RealtimeChannel = sb
      .channel(`support-mine-${userId}`)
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
            sortByLastMessage([row, ...prev.filter((t) => t.id !== row.id)]),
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
            sortByLastMessage(prev.map((t) => (t.id === row.id ? row : t))),
          );
        },
      )
      .subscribe();
    return () => {
      void sb.removeChannel(ch);
    };
  }, [userId]);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">
          {tickets.length === 0 ? "No conversations yet" : "Your conversations"}
        </p>
        <Button size="sm" onClick={onNew} className="min-h-10 text-xs md:min-h-8">
          <Plus className="size-3.5" aria-hidden="true" /> New
        </Button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <div role="status" aria-live="polite" className="flex items-center justify-center text-muted-foreground text-sm py-12">
            <Loader2 className="size-4 animate-spin mr-2" aria-hidden="true" /> Loading…
          </div>
        ) : loadError ? (
          <div role="alert" className="flex flex-col items-center justify-center text-center px-6 py-10 gap-3">
            <p className="text-sm font-medium text-destructive-text">{loadError}</p>
            <Button size="sm" variant="outline" onClick={() => void reload()}>
              Retry
            </Button>
          </div>
        ) : tickets.length === 0 ? (
          <EmptyTicketsCTA onNew={onNew} />
        ) : (
          <ul className="divide-y">
            {tickets.map((t) => {
              const seenAt = seen[t.id];
              const unread =
                t.status !== "closed" &&
                t.status !== "resolved" &&
                (!seenAt || seenAt < t.last_message_at);
              return (
                <li key={t.id}>
                  <button
                    onClick={() => onOpenTicket(t.id)}
                    className="w-full text-left px-4 py-3 hover:bg-muted/40 transition-colors"
                    type="button"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        {unread && (
                          <>
                            <span
                              aria-hidden="true"
                              className="size-2 shrink-0 rounded-full bg-primary"
                            />
                            <span className="sr-only">Unread</span>
                          </>
                        )}
                        <p
                          className={cn(
                            "text-sm line-clamp-1",
                            unread ? "font-semibold" : "font-medium",
                          )}
                        >
                          {t.subject}
                        </p>
                      </div>
                      <span className="text-[11px] text-muted-foreground shrink-0">
                        {shortDate(t.last_message_at)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className={cn(
                          "py-0 text-[11px] font-medium",
                          STATUS_TONE[t.status] ?? "border-border/70 bg-muted text-muted-foreground",
                        )}
                      >
                        {STATUS_LABEL[t.status] ?? t.status}
                      </Badge>
                      {t.assignee_id && (
                        <span className="text-[11px] text-muted-foreground">
                          Consultant assigned
                        </span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function EmptyTicketsCTA({ onNew }: { onNew: () => void }) {
  return (
    <EmptyState
      compact
      icon={MessageCircle}
      title="Need a hand?"
      description="Start a conversation with our consultants. Replies come straight here in real time."
      actionLabel="Start a conversation"
      onAction={onNew}
      className="h-full"
    />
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
          <Label htmlFor="support-ticket-subject" className="text-xs font-medium text-muted-foreground">
            Subject
          </Label>
          <Input
            id="support-ticket-subject"
            placeholder="e.g. Withdrawal not credited"
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={submitting}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="support-ticket-message" className="text-xs font-medium text-muted-foreground">
            Message
          </Label>
          <Textarea
            id="support-ticket-message"
            rows={6}
            maxLength={10_000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            disabled={submitting}
            placeholder="Share details — task ID, transaction ID, screenshots described in words, etc."
            className="resize-none field-sizing-fixed"
          />
          <p className="text-[11px] text-muted-foreground text-right">
            {body.length}/10000
          </p>
        </div>
      </div>
      <div className="border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] flex items-center justify-end gap-2">
        <Button variant="outline" onClick={onCancel} disabled={submitting}>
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
  onHeaderChange,
}: {
  ticketId: string;
  userId: string;
  onResolved: () => void;
  onHeaderChange: (header: ThreadHeaderState | null) => void;
}) {
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [removingAttachmentId, setRemovingAttachmentId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wasAtBottom = useRef(true);

  function chooseFile(f: File | null) {
    setFileError(null);
    if (!f) {
      setPendingFile(null);
      return;
    }
    if (f.size > SUPPORT_ATTACHMENT_MAX_BYTES) {
      setFileError("File too large (max 5 MB).");
      return;
    }
    if (!SUPPORT_ATTACHMENT_ALLOWED_MIME.includes(f.type)) {
      setFileError("Unsupported file type. PNG, JPG, GIF, WEBP, or PDF only.");
      return;
    }
    setPendingFile(f);
  }

  // Mark this conversation seen as soon as it opens / messages arrive.
  useEffect(() => {
    if (!ticket) return;
    markTicketSeen(ticket.id, ticket.last_message_at);
  }, [ticket]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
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
      const message = err instanceof Error ? err.message : "Could not load conversation";
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    const ch: RealtimeChannel = sb
      .channel(`support-thread-${ticketId}`)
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
          if (row.internal) return; // RLS already hides these, but be defensive.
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
          if (row.internal) return;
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
    return () => {
      void sb.removeChannel(ch);
    };
  }, [ticketId]);

  // Sticky bottom only when the user is already near the bottom.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    function onScroll() {
      const node = scrollRef.current;
      if (!node) return;
      wasAtBottom.current =
        node.scrollHeight - (node.scrollTop + node.clientHeight) <= 64;
    }
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (wasAtBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const closed = useMemo(
    () => ticket?.status === "resolved" || ticket?.status === "closed",
    [ticket?.status],
  );

  async function send() {
    const body = draft.trim();
    if ((!body && !pendingFile) || sending) return;
    setSending(true);
    const fileForUpload = pendingFile;
    const optimistic: SupportMessage = {
      id: makeOptimisticId(),
      ticket_id: ticketId,
      author_id: userId,
      author_role: "user",
      body: body || (fileForUpload ? "(attachment)" : ""),
      internal: false,
      created_at: new Date().toISOString(),
      attachment_path: null,
      attachment_name: fileForUpload?.name ?? null,
      attachment_mime: fileForUpload?.type ?? null,
      attachment_size: fileForUpload?.size ?? null,
    };
    setMessages((prev) => mergeMessage(prev, optimistic));
    setDraft("");
    setPendingFile(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    wasAtBottom.current = true;
    try {
      let attachment = null;
      if (fileForUpload) {
        attachment = await uploadSupportAttachment({ ticketId, file: fileForUpload });
      }
      const real = await postUserMessage({
        ticketId,
        authorId: userId,
        body,
        attachment,
      });
      setMessages((prev) => mergeMessage(prev, real));
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      toast.error(err instanceof Error ? err.message : "Could not send message");
    } finally {
      setSending(false);
    }
  }

  const removeAttachment = useCallback(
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

  const markResolved = useCallback(async () => {
    try {
      await resolveMyTicket(ticketId);
      toast.success("Marked as resolved");
      onResolved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update status");
    }
  }, [onResolved, ticketId]);

  useEffect(() => {
    if (!ticket) {
      onHeaderChange(null);
      return;
    }
    onHeaderChange({
      subject: ticket.subject,
      status: ticket.status,
      closed,
      onResolve: () => void markResolved(),
    });
  }, [ticket, closed, markResolved, onHeaderChange]);

  if (loading) {
    return (
      <div role="status" aria-live="polite" className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
        <Loader2 className="size-4 animate-spin mr-2" aria-hidden="true" /> Loading conversation…
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className="flex-1 flex flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm font-medium text-destructive-text">{loadError}</p>
        <Button size="sm" variant="outline" onClick={() => void loadAll()}>
          Retry
        </Button>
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

  const groups = groupByDay(messages);

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-3">
        {groups.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-8">No messages yet.</div>
        ) : (
          <div className="space-y-3">
            {groups.map((g) => (
              <div key={g.dayKey} className="space-y-2">
                <div className="flex items-center justify-center my-2">
                  <div className="h-px flex-1 bg-border" />
                  <span className="px-2 text-[11px] uppercase tracking-widest text-muted-foreground">
                    {dayLabel(g.dayKey)}
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                {g.messages.map((m) => (
                  <Bubble
                    key={m.id}
                    message={m}
                    mine={m.author_id === userId}
                    onRemoveAttachment={removeAttachment}
                    removingAttachmentId={removingAttachmentId}
                  />
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t bg-background p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] flex flex-col gap-2">
        {(pendingFile || fileError) && (
          <div
            role={fileError ? "alert" : undefined}
            className={cn(
              "text-xs rounded-md px-2.5 py-1.5 ring-1 flex items-center gap-2",
              fileError
                ? "bg-destructive/10 ring-destructive/40 text-destructive-text"
                : "bg-muted ring-border text-foreground",
            )}
          >
            <Paperclip className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
            <span className="truncate flex-1">
              {fileError ?? `${pendingFile!.name} · ${(pendingFile!.size / 1024).toFixed(0)} KB`}
            </span>
            {!fileError && (
              <button
                type="button"
                aria-label="Remove file"
                onClick={() => {
                  setPendingFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="-my-1.5 -mr-1.5 inline-flex size-11 [@media(pointer:fine)]:size-7 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
        <div className="flex items-end gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept={SUPPORT_ATTACHMENT_ALLOWED_MIME.join(",")}
            className="hidden"
            onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending || closed}
            aria-label="Attach file"
            title="Attach a file (PNG, JPG, GIF, WEBP, or PDF — max 5 MB)"
            className="size-11 [@media(pointer:fine)]:size-9 shrink-0"
          >
            <Paperclip className="size-4 text-muted-foreground" aria-hidden="true" />
          </Button>
          <Textarea
            rows={1}
            maxLength={10_000}
            aria-label="Message reply"
            disabled={sending || closed}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.nativeEvent.isComposing &&
                !e.shiftKey &&
                !e.altKey &&
                !e.metaKey &&
                !e.ctrlKey &&
                typeof window !== "undefined" &&
                window.matchMedia("(pointer: fine)").matches
              ) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder={closed ? "This conversation is closed." : "Type a message…"}
            className="flex-1 min-w-0 w-auto resize-none min-h-11 [@media(pointer:fine)]:min-h-9 max-h-28 text-base sm:text-sm"
          />
          <Button
            size="icon"
            className="size-11 [@media(pointer:fine)]:size-9 shrink-0"
            onClick={() => void send()}
            disabled={sending || closed || (!draft.trim() && !pendingFile)}
            aria-label="Send message"
          >
            {sending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Bubble({
  message,
  mine,
  onRemoveAttachment,
  removingAttachmentId,
}: {
  message: SupportMessage;
  mine: boolean;
  onRemoveAttachment?: (messageId: string) => void;
  removingAttachmentId?: string | null;
}) {
  if (message.author_role === "system") {
    return (
      <div className="text-center text-[11px] text-muted-foreground py-1 italic">
        {message.body}
      </div>
    );
  }
  const hideBodyAsRedundant =
    message.body === "(attachment)" && !!message.attachment_path;
  const hasBody = !!message.body && !hideBodyAsRedundant;
  const hasAttachment = !!message.attachment_path;
  const canRemove =
    mine && hasAttachment && message.author_id != null && onRemoveAttachment != null;
  return (
    <div className={cn("flex w-full", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] min-w-0 rounded-2xl px-3.5 py-2 text-sm shadow-sm",
          mine
            ? "bg-primary text-primary-foreground rounded-br-md"
            : "bg-muted text-foreground rounded-bl-md",
        )}
      >
        {!mine && (
          <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider opacity-70">
            Consultant
          </div>
        )}
        {hasBody && (
          <div className="leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.body}</div>
        )}
        {hasAttachment && (
          <SupportAttachmentBlock
            path={message.attachment_path!}
            name={message.attachment_name ?? "attachment"}
            mime={message.attachment_mime ?? null}
            size={message.attachment_size}
            side={mine ? "mine" : "theirs"}
            onRemove={canRemove ? () => onRemoveAttachment!(message.id) : undefined}
            removing={removingAttachmentId === message.id}
          />
        )}
        <div
          className={cn(
            "mt-1 text-[11px] text-right tabular-nums",
            mine ? "text-primary-foreground/80" : "text-muted-foreground",
          )}
        >
          {timeOnly(message.created_at)}
        </div>
      </div>
    </div>
  );
}

function sortByLastMessage(rows: SupportTicket[]): SupportTicket[] {
  return rows.slice().sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
}
