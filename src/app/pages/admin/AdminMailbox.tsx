import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Inbox,
  Loader2,
  Mail,
  MailOpen,
  Paperclip,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { Skeleton } from "../../components/ui/skeleton";
import { Textarea } from "../../components/ui/textarea";
import { StatCard } from "../../components/StatCard";
import {
  getMailboxObjectSignedUrl,
  listMailboxMessagesRemote,
  updateMailboxMessageRemote,
  type MailboxMessage,
  type MailboxSource,
  type MailboxStatus,
} from "@/lib/api/mailboxApi";
import { cn } from "@/lib/utils";

const RECIPIENTS = ["contacts@taskscare.com", "info@taskscare.com"] as const;

const STATUS_OPTIONS: Array<{ value: MailboxStatus | "all"; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "new", label: "New" },
  { value: "read", label: "Read" },
  { value: "responded", label: "Responded" },
  { value: "archived", label: "Archived" },
  { value: "spam", label: "Spam" },
];

const SOURCE_OPTIONS: Array<{ value: MailboxSource | "all"; label: string }> = [
  { value: "all", label: "All sources" },
  { value: "email", label: "Email" },
  { value: "contact_form", label: "Contact form" },
  { value: "blog_subscription", label: "Blog news" },
  { value: "application", label: "Applications" },
];

const STATUS_TONE: Record<MailboxStatus, string> = {
  new: "border-primary/30 bg-primary/10 text-primary",
  read: "border-info/30 bg-info/10 text-info",
  responded: "border-success/30 bg-success/10 text-success-text",
  archived: "border-muted-foreground/30 bg-muted text-muted-foreground",
  spam: "border-destructive/30 bg-destructive/10 text-destructive-text",
};

const SOURCE_LABEL: Record<MailboxSource, string> = {
  email: "Email",
  contact_form: "Contact form",
  blog_subscription: "Blog news",
  application: "Application",
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function compactBody(message: MailboxMessage): string {
  if (message.text_body?.trim()) return message.text_body.trim();
  if (message.html_body?.trim()) {
    return message.html_body
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }
  return message.preview ?? "";
}

function matchesSearch(message: MailboxMessage, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [
    message.subject,
    message.preview,
    message.sender_email,
    message.sender_name,
    message.recipient_email,
    message.text_body,
  ].some((value) => (value ?? "").toLowerCase().includes(q));
}

export function AdminMailbox() {
  const [messages, setMessages] = useState<MailboxMessage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [statusFilter, setStatusFilter] = useState<MailboxStatus | "all">("all");
  const [sourceFilter, setSourceFilter] = useState<MailboxSource | "all">("all");
  const [recipientFilter, setRecipientFilter] = useState<string | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [downloadingPath, setDownloadingPath] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  const reload = useCallback(async () => {
    setRefreshing(true);
    setLoadError(null);
    try {
      const rows = await listMailboxMessagesRemote({
        status: statusFilter,
        source: sourceFilter,
        recipient: recipientFilter,
        limit: 250,
      });
      setMessages(rows);
      setSelectedId((prev) => {
        if (prev && rows.some((message) => message.id === prev)) return prev;
        return rows[0]?.id ?? null;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load mailbox";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [recipientFilter, sourceFilter, statusFilter]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  const filteredMessages = useMemo(
    () => messages.filter((message) => matchesSearch(message, searchQuery)),
    [messages, searchQuery],
  );

  const selectedMessage = useMemo(
    () => filteredMessages.find((message) => message.id === selectedId) ?? filteredMessages[0] ?? null,
    [filteredMessages, selectedId],
  );
  const rawDownloadActive = Boolean(
    selectedMessage?.raw_storage_path && downloadingPath === selectedMessage.raw_storage_path,
  );

  useEffect(() => {
    setNoteDraft(selectedMessage?.admin_note ?? "");
  }, [selectedMessage?.admin_note, selectedMessage?.id]);

  const counts = useMemo(() => {
    return {
      total: filteredMessages.length,
      new: filteredMessages.filter((message) => message.status === "new").length,
      email: filteredMessages.filter((message) => message.source === "email" || message.source === "application").length,
      subscribers: filteredMessages.filter((message) => message.source === "blog_subscription").length,
    };
  }, [filteredMessages]);

  const applyStatus = async (status: MailboxStatus) => {
    if (!selectedMessage || saving) return;
    setSaving(true);
    try {
      await updateMailboxMessageRemote({
        id: selectedMessage.id,
        status,
        adminNote: noteDraft.trim() || null,
      });
      setMessages((prev) =>
        prev.map((message) =>
          message.id === selectedMessage.id
            ? { ...message, status, admin_note: noteDraft.trim() || null, updated_at: new Date().toISOString() }
            : message,
        ),
      );
      toast.success("Mailbox status updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update message");
    } finally {
      setSaving(false);
    }
  };

  const saveNote = async () => {
    if (!selectedMessage || saving) return;
    setSaving(true);
    try {
      await updateMailboxMessageRemote({
        id: selectedMessage.id,
        status: selectedMessage.status,
        adminNote: noteDraft.trim() || null,
      });
      setMessages((prev) =>
        prev.map((message) =>
          message.id === selectedMessage.id
            ? { ...message, admin_note: noteDraft.trim() || null, updated_at: new Date().toISOString() }
            : message,
        ),
      );
      toast.success("Internal note saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save note");
    } finally {
      setSaving(false);
    }
  };

  const openStoredObject = async (storagePath: string, fileName?: string) => {
    setDownloadingPath(storagePath);
    try {
      const url = await getMailboxObjectSignedUrl(storagePath, 300, fileName);
      if (!url) {
        toast.error("Could not create download link");
        return;
      }
      window.open(url, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingPath(null);
    }
  };

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        title="Mailbox"
        description="Inbound company messages, contact form submissions, blog subscriptions, and applications."
      />

      {loadError && !loading && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Failed to load mailbox</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button size="sm" variant="outline" onClick={() => void reload()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard icon={Inbox} label="Visible" value={loading ? "..." : counts.total} presentation="kpi" />
        <StatCard
          icon={Mail}
          label="New"
          value={loading ? "..." : counts.new}
          presentation="kpi"
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={UserRound}
          label="Inbound"
          value={loading ? "..." : counts.email}
          presentation="kpi"
          iconColor="text-info"
          iconBgColor="bg-info/10"
        />
        <StatCard
          icon={CheckCircle2}
          label="Blog news"
          value={loading ? "..." : counts.subscribers}
          presentation="kpi"
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
      </div>

      <Card className="p-3">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_170px_170px_220px_auto]">
          <div className="relative sm:col-span-2 xl:col-span-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search mailbox"
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={(value) => setStatusFilter(value as MailboxStatus | "all")}>
            <SelectTrigger aria-label="Filter messages by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sourceFilter} onValueChange={(value) => setSourceFilter(value as MailboxSource | "all")}>
            <SelectTrigger aria-label="Filter messages by source">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOURCE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={recipientFilter} onValueChange={(value) => setRecipientFilter(value)}>
            <SelectTrigger aria-label="Filter messages by mailbox recipient">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All mailboxes</SelectItem>
              {RECIPIENTS.map((recipient) => (
                <SelectItem key={recipient} value={recipient}>
                  {recipient}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => void reload()} disabled={refreshing}>
            <RefreshCw className={cn("mr-2 size-4", refreshing && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card className={cn("overflow-hidden", mobileShowDetail && selectedMessage && "hidden lg:block")}>
          <div className="border-b px-4 py-3">
            <h2 className="text-sm font-semibold">Messages</h2>
          </div>
          <div className="lg:max-h-[680px] lg:overflow-y-auto">
            {loading ? (
              <div className="space-y-3 p-4">
                {[1, 2, 3, 4].map((item) => (
                  <Skeleton key={item} className="h-24 w-full" />
                ))}
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="px-4 py-16 text-center">
                <Inbox className="mx-auto mb-3 size-10 text-muted-foreground/40" />
                <p className="text-sm font-medium">No mailbox messages</p>
                <p className="mt-1 text-xs text-muted-foreground">Try another filter or refresh the inbox.</p>
              </div>
            ) : (
              <div className="divide-y">
                {filteredMessages.map((message) => {
                  const selected = selectedMessage?.id === message.id;
                  const attachments = message.mailbox_attachments ?? [];
                  return (
                    <button
                      key={message.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(message.id);
                        setMobileShowDetail(true);
                      }}
                      className={cn(
                        "flex w-full flex-col gap-2 p-4 text-left transition-colors hover:bg-muted/40 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        selected && "bg-primary/5",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{message.subject || "(no subject)"}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {message.sender_name || message.sender_email || "Unknown sender"}
                          </p>
                        </div>
                        <Badge variant="outline" className={cn("shrink-0 text-[11px]", STATUS_TONE[message.status])}>
                          {message.status}
                        </Badge>
                      </div>
                      <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {message.preview || compactBody(message) || "No message preview available."}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        <Badge variant="secondary" className="text-[11px]">
                          {SOURCE_LABEL[message.source]}
                        </Badge>
                        <span className="break-all">{message.recipient_email}</span>
                        <span>{formatDate(message.received_at)}</span>
                        {attachments.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="size-3" />
                            {attachments.length}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        <Card className={cn("min-h-[420px] overflow-hidden lg:min-h-[520px]", (!mobileShowDetail || !selectedMessage) && "hidden lg:block")}>
          {selectedMessage ? (
            <div className="flex h-full flex-col">
              <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b bg-card/95 px-3 py-2 backdrop-blur-xs lg:hidden">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 gap-1.5 px-2"
                  onClick={() => setMobileShowDetail(false)}
                >
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Back to Inbox
                </Button>
                <Badge variant="outline" className={cn("text-[11px]", STATUS_TONE[selectedMessage.status])}>
                  {selectedMessage.status}
                </Badge>
              </div>
              <div className="border-b p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className={cn("text-[11px]", STATUS_TONE[selectedMessage.status])}>
                        {selectedMessage.status}
                      </Badge>
                      <Badge variant="secondary" className="text-[11px]">
                        {SOURCE_LABEL[selectedMessage.source]}
                      </Badge>
                    </div>
                    <h2 className="break-words text-lg font-semibold leading-snug">
                      {selectedMessage.subject || "(no subject)"}
                    </h2>
                    <p className="mt-1 break-all text-xs text-muted-foreground">
                      {selectedMessage.sender_name ? `${selectedMessage.sender_name} <${selectedMessage.sender_email ?? "unknown"}>` : selectedMessage.sender_email ?? "Unknown sender"}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => selectedMessage.raw_storage_path && void openStoredObject(selectedMessage.raw_storage_path)}
                    disabled={!selectedMessage.raw_storage_path || rawDownloadActive}
                  >
                    {rawDownloadActive ? (
                      <Loader2 className="mr-2 size-3.5 animate-spin" />
                    ) : (
                      <FileText className="mr-2 size-3.5" />
                    )}
                    Raw
                  </Button>
                </div>
                <div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                  <p className="break-all">
                    <span className="font-medium text-foreground">To:</span> {selectedMessage.recipient_email}
                  </p>
                  <p>
                    <span className="font-medium text-foreground">Received:</span> {formatDate(selectedMessage.received_at)}
                  </p>
                  {selectedMessage.provider_message_id && (
                    <p className="break-all sm:col-span-2">
                      <span className="font-medium text-foreground">Message ID:</span> {selectedMessage.provider_message_id}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                <div className="rounded-lg border bg-muted/20 p-4">
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                    {compactBody(selectedMessage) || "No readable body was stored for this message."}
                  </p>
                </div>

                {(selectedMessage.mailbox_attachments?.length ?? 0) > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Attachments
                    </p>
                    <div className="space-y-2">
                      {(selectedMessage.mailbox_attachments ?? []).map((attachment) => (
                        <div
                          key={attachment.id}
                          className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{attachment.file_name}</p>
                            <p className="text-xs text-muted-foreground">
                              {attachment.content_type || "Unknown type"} - {formatBytes(attachment.byte_size)}
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void openStoredObject(attachment.storage_path, attachment.file_name)}
                            disabled={downloadingPath === attachment.storage_path}
                          >
                            {downloadingPath === attachment.storage_path ? (
                              <Loader2 className="mr-2 size-3.5 animate-spin" />
                            ) : (
                              <Download className="mr-2 size-3.5" />
                            )}
                            Download
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Internal note
                  </p>
                  <Textarea
                    value={noteDraft}
                    onChange={(event) => setNoteDraft(event.target.value)}
                    rows={4}
                    placeholder="Add a private admin note"
                  />
                  <Button size="sm" onClick={() => void saveNote()} disabled={saving}>
                    {saving && <Loader2 className="mr-2 size-3.5 animate-spin" />}
                    Save note
                  </Button>
                </div>
              </div>

              <div className="border-t p-4">
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" className="min-w-[6.5rem] flex-1 sm:min-w-0" onClick={() => void applyStatus("new")} disabled={saving}>
                    <RotateCcw className="mr-1.5 size-3.5" />
                    New
                  </Button>
                  <Button variant="outline" size="sm" className="min-w-[6.5rem] flex-1 sm:min-w-0" onClick={() => void applyStatus("read")} disabled={saving}>
                    <MailOpen className="mr-1.5 size-3.5" />
                    Read
                  </Button>
                  <Button variant="outline" size="sm" className="min-w-[6.5rem] flex-1 sm:min-w-0" onClick={() => void applyStatus("responded")} disabled={saving}>
                    <CheckCircle2 className="mr-1.5 size-3.5" />
                    Responded
                  </Button>
                  <Button variant="outline" size="sm" className="min-w-[6.5rem] flex-1 sm:min-w-0" onClick={() => void applyStatus("archived")} disabled={saving}>
                    <Archive className="mr-1.5 size-3.5" />
                    Archive
                  </Button>
                  <Button variant="outline" size="sm" className="min-w-[6.5rem] flex-1 sm:min-w-0" onClick={() => void applyStatus("spam")} disabled={saving}>
                    <ShieldAlert className="mr-1.5 size-3.5" />
                    Spam
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[520px] flex-col items-center justify-center p-8 text-center">
              <Mail className="mb-3 size-10 text-muted-foreground/40" />
              <p className="text-sm font-medium">Select a message</p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                New company emails and public form activity will appear here after the backend is deployed.
              </p>
            </div>
          )}
        </Card>
      </div>
    </PageContainer>
  );
}
