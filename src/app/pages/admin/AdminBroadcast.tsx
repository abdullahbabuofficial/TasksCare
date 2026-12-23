import { useCallback, useEffect, useState } from "react";
import {
  Send,
  Megaphone,
  Users,
  Shield,
  Globe,
  Bell,
  MessageSquare,
  Smartphone,
  Mail,
  Clock,
  CheckCircle,
  Eye,
  Trash2,
  Plus,
  AlertTriangle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { IconActionButton } from "../../components/ui/icon-action-button";
import { PageContainer } from "../../components/ui/page-container";
import { StatCard } from "../../components/StatCard";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "../../components/ui/dialog";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import {
  fetchBroadcastHistoryRemote,
  sendAdminBroadcastRemote,
  type BroadcastHistoryRecord,
} from "@/lib/api/mutationApi";

type BroadcastChannel = "push" | "email" | "sms" | "in-app";
type TargetAudience = "all" | "users" | "agents" | "active" | "kyc-pending";

interface BroadcastRecord {
  id: string;
  title: string;
  message: string;
  channel: BroadcastChannel[];
  target: TargetAudience;
  sentAt: string;
  totalSent: number;
  delivered: number;
  status: "sent" | "failed";
}

const channelConfig: Record<BroadcastChannel, { icon: LucideIcon; label: string; color: string }> = {
  push: { icon: Bell, label: "Push Notification", color: "text-primary bg-primary/10" },
  email: { icon: Mail, label: "Email", color: "text-info bg-info/10" },
  sms: { icon: Smartphone, label: "SMS", color: "text-success-text bg-success/10" },
  "in-app": { icon: MessageSquare, label: "In-App Banner", color: "text-accent-text bg-accent/10" },
};

function mapBroadcastHistoryRecord(row: BroadcastHistoryRecord): BroadcastRecord {
  const ch = row.deliveredChannels.length > 0 ? row.deliveredChannels : row.requestedChannels;
  return {
    id: row.id,
    title: row.title,
    message: row.message,
    channel: ch.length > 0 ? ch : ["in-app"],
    target: row.target,
    sentAt: row.createdAt ? new Date(row.createdAt).toLocaleString() : "",
    totalSent: row.recipientCount,
    delivered: row.inAppSent + row.emailDelivered,
    status: "sent",
  };
}

const templateMessages = [
  {
    label: "Bonus Task Alert",
    title: "New Bonus Tasks",
    message: "High-reward tasks have been added. Earn up to $5 per task today!",
  },
  {
    label: "Double Commission",
    title: "Double Commission Active",
    message: "Earn 2x referral commissions today only! Share your link now.",
  },
  {
    label: "Maintenance Notice",
    title: "Scheduled Maintenance",
    message: "Platform maintenance scheduled. Please complete pending tasks beforehand.",
  },
  {
    label: "Welcome Promo",
    title: "Welcome Offer",
    message: "Complete your first 3 tasks and get a $1 bonus reward!",
  },
  {
    label: "KYC Reminder",
    title: "Complete Your KYC",
    message: "Verify your account to unlock withdrawals and higher earning limits.",
  },
];

export function AdminBroadcast() {
  const { profiles } = useApp();
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [channels, setChannels] = useState<BroadcastChannel[]>(["in-app", "email"]);
  const [target, setTarget] = useState<TargetAudience>("all");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const rows = await fetchBroadcastHistoryRemote();
      setBroadcasts(rows.map(mapBroadcastHistoryRecord));
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Failed to load broadcast history");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const unsupportedChannels = channels.filter((channel) => channel === "push" || channel === "sms");
  const deliverableChannels = channels.filter((channel) => channel === "in-app" || channel === "email");

  const totalSent = broadcasts.filter((b) => b.status === "sent").reduce((s, b) => s + b.totalSent, 0);
  const totalDelivered = broadcasts.filter((b) => b.status === "sent").reduce((s, b) => s + b.delivered, 0);

  const audienceConfig: Record<TargetAudience, { label: string; icon: LucideIcon; count: number }> = {
    all: { label: "Everyone", icon: Globe, count: profiles.filter((profile) => profile.status === "active").length },
    users: { label: "Users Only", icon: Users, count: profiles.filter((profile) => profile.role === "user").length },
    agents: { label: "Agents Only", icon: Shield, count: profiles.filter((profile) => profile.role === "agent").length },
    active: {
      label: "Active Users",
      icon: CheckCircle,
      count: profiles.filter((profile) => profile.status === "active" && profile.role === "user").length,
    },
    "kyc-pending": {
      label: "KYC Pending",
      icon: Clock,
      count: profiles.filter((profile) => profile.kycStatus === "pending").length,
    },
  };

  const toggleChannel = (ch: BroadcastChannel) => {
    setChannels((prev) => (prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]));
  };

  const handleSend = () => {
    if (!title.trim() || !message.trim()) {
      toast.error("Title and message are required");
      return;
    }
    if (channels.length === 0) {
      toast.error("Select at least one channel");
      return;
    }
    if (deliverableChannels.length === 0) {
      toast.error("Select Email or In-App before sending. Push and SMS need provider setup.");
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmSend = async () => {
    if (isSending) return;
    const aud = audienceConfig[target];
    setIsSending(true);
    try {
      const result = await sendAdminBroadcastRemote({
        title,
        message,
        channels,
        target,
        nType: "announcement",
      });

      const deliveryParts = [
        result.inAppSent > 0 ? `${result.inAppSent} in-app` : "",
        result.emailDelivered > 0 ? `${result.emailDelivered} email` : "",
      ].filter(Boolean);

      toast.success(
        deliveryParts.length > 0
          ? `Broadcast delivered: ${deliveryParts.join(", ")}`
          : `Broadcast processed for ${result.recipientCount} ${aud.label.toLowerCase()}`,
      );

      if (result.emailFailed > 0) {
        toast.error(`${result.emailFailed} email delivery attempt${result.emailFailed === 1 ? "" : "s"} failed`);
      }
      if (unsupportedChannels.length > 0) {
        toast.info("Push and SMS need provider integrations and were not sent");
      }

      const newBroadcast: BroadcastRecord = {
        id: `b${Date.now()}`,
        title,
        message,
        channel: deliverableChannels as BroadcastChannel[],
        target,
        sentAt: new Date().toLocaleString(),
        totalSent: result.recipientCount,
        delivered: result.inAppSent + result.emailDelivered,
        status: "sent",
      };
      setBroadcasts((prev) => [newBroadcast, ...prev]);

      setTitle("");
      setMessage("");
      setChannels(["in-app", "email"]);
      setTarget("all");
      setConfirmOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Broadcast failed");
    } finally {
      setIsSending(false);
    }
  };

  const handleDeleteBroadcast = () => {
    if (deleteTarget) {
      setBroadcasts((prev) => prev.filter((b) => b.id !== deleteTarget));
      toast.success("Broadcast removed from history");
      setDeleteTarget(null);
    }
  };

  const applyTemplate = (tmpl: (typeof templateMessages)[0]) => {
    setTitle(tmpl.title);
    setMessage(tmpl.message);
    toast.info(`Template "${tmpl.label}" applied`);
  };

  return (
    <PageContainer variant="dashboard">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary via-primary to-primary-dark p-5 text-primary-foreground dark:from-[#1d4ed8] dark:via-[#1e40af] dark:to-[#172554] dark:text-white">
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              <Megaphone className="size-6" />
            </div>
            <div>
              <h1 className="text-xl font-semibold">Broadcast Center</h1>
              <p className="text-sm opacity-90">Send multi-channel messages to your platform audience</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white/15 p-3 backdrop-blur-sm sm:gap-3">
            <div className="text-center">
              <p className="text-lg font-semibold tabular-nums">{broadcasts.filter((b) => b.status === "sent").length}</p>
              <p className="text-xs opacity-80">Sent</p>
            </div>
            <div className="text-center border-x border-white/20">
              <p className="text-lg font-semibold tabular-nums">{totalSent}</p>
              <p className="text-xs opacity-80">Recipients</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold tabular-nums">{totalDelivered}</p>
              <p className="text-xs opacity-80">Delivered</p>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <StatCard
          icon={Send}
          label="Total Broadcasts"
          value={broadcasts.filter((b) => b.status === "sent").length.toString()}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={CheckCircle}
          label="Delivery Rate"
          value={`${totalSent > 0 ? Math.round((totalDelivered / totalSent) * 100) : 0}%`}
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
        <div className="col-span-2 sm:col-span-1">
          <StatCard
            icon={Clock}
            label="Provider-Gated"
            value="Push + SMS"
            iconColor="text-warning-text"
            iconBgColor="bg-warning/10"
          />
        </div>
      </div>

      <Tabs defaultValue="compose">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="compose">Compose Broadcast</TabsTrigger>
          <TabsTrigger value="history">History ({broadcasts.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="compose" className="mt-4 space-y-5">
          <Card className="p-4">
            <h3 className="mb-3 text-sm font-medium">Quick Templates</h3>
            <div className="flex flex-wrap gap-2">
              {templateMessages.map((tmpl) => (
                <Button key={tmpl.label} size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => applyTemplate(tmpl)}>
                  <Plus className="size-3" />
                  {tmpl.label}
                </Button>
              ))}
            </div>
          </Card>

          <Card className="space-y-5 p-4 sm:p-5">
            <div>
              <Label>Target Audience</Label>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                {(Object.entries(audienceConfig) as [TargetAudience, (typeof audienceConfig)[TargetAudience]][]).map(
                  ([key, cfg]) => {
                    const Icon = cfg.icon;
                    const isActive = target === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setTarget(key)}
                        className={`flex min-h-12 items-center gap-2.5 rounded-lg border p-3 text-left text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 ${isActive ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
                      >
                        <Icon className={`size-4 shrink-0 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                        <div className="min-w-0 flex-1">
                          <p className={`truncate text-sm ${isActive ? "font-medium text-primary" : ""}`}>{cfg.label}</p>
                          <p className="text-xs tabular-nums text-muted-foreground">{cfg.count} recipients</p>
                        </div>
                      </button>
                    );
                  },
                )}
              </div>
            </div>

            <div>
              <Label>Delivery Channels</Label>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(Object.entries(channelConfig) as [BroadcastChannel, (typeof channelConfig)[BroadcastChannel]][]).map(
                  ([ch, cfg]) => {
                    const Icon = cfg.icon;
                    const active = channels.includes(ch);
                    const unsupported = ch === "push" || ch === "sms";
                    return (
                      <button
                        key={ch}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleChannel(ch)}
                        className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 ${active ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
                      >
                        <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${active ? cfg.color : "bg-muted"}`}>
                          <Icon className="size-4" />
                        </div>
                        <span className={`text-sm ${active ? "font-medium" : "text-muted-foreground"}`}>
                          {cfg.label}
                          {unsupported && <span className="ml-1 text-xs text-muted-foreground">(provider)</span>}
                        </span>
                        {active && <CheckCircle className="ml-auto size-4 text-primary" />}
                      </button>
                    );
                  },
                )}
              </div>
              {unsupportedChannels.length > 0 && (
                <p className="mt-2 text-xs text-warning-text">
                  Push and SMS are provider-gated. Email and in-app delivery are connected.
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="bc-title">
                Broadcast Title <span className="text-destructive-text">*</span>
              </Label>
              <Input
                id="bc-title"
                placeholder="e.g., Weekend Bonus Alert"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-2"
              />
              <p className="mt-1 text-xs text-muted-foreground">{title.length}/80 chars</p>
            </div>

            <div>
              <Label htmlFor="bc-message">
                Message <span className="text-destructive-text">*</span>
              </Label>
              <Textarea
                id="bc-message"
                placeholder="Write your broadcast message..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="mt-2"
                rows={4}
              />
              <p className="mt-1 text-xs text-muted-foreground">{message.length} characters</p>
            </div>

            <div className="rounded-lg border border-warning/40 bg-warning/10 p-4">
              <p className="text-sm font-medium text-warning-text">Scheduling is not enabled yet</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Broadcasts are sent immediately. Use History for delivery visibility.
              </p>
            </div>

            {(title || message) && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                <p className="mb-2 text-xs font-medium text-muted-foreground">Preview</p>
                <div className="flex items-start gap-2">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <Megaphone className="size-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{title || "Broadcast Title"}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{message || "Your message..."}</p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:gap-3">
              <Button variant="outline" className="w-full gap-2 sm:flex-1" onClick={() => setPreviewOpen(true)}>
                <Eye className="size-4" />
                Preview
              </Button>
              <Button className="w-full gap-2 sm:flex-1" onClick={handleSend}>
                <Send className="size-4" />
                Send Now
              </Button>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="history" className="mt-4 space-y-3">
          <p className="text-xs text-muted-foreground">
            Persistent audit history of broadcasts sent from this platform.
          </p>
          {historyLoading && (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading broadcast history…</p>
          )}
          {!historyLoading && historyError && (
            <Alert variant="destructive">
              <AlertTriangle className="size-4" />
              <AlertTitle>Could not load broadcast history</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>{historyError}</span>
                <Button size="sm" variant="outline" onClick={() => void loadHistory()}>
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          )}
          {!historyLoading && !historyError && broadcasts.length === 0 && (
            <p className="py-8 text-center text-sm text-muted-foreground">No broadcasts sent yet.</p>
          )}
          {!historyLoading && !historyError && broadcasts.map((b) => {
            const deliveryRate = b.totalSent > 0 ? Math.round((b.delivered / b.totalSent) * 100) : 0;
            return (
              <Card key={b.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium">{b.title}</p>
                      <Badge
                        variant="outline"
                        className={`capitalize text-xs ${b.status === "sent" ? "border-success/30 text-success-text" : "border-destructive/30 text-destructive-text"}`}
                      >
                        {b.status}
                      </Badge>
                    </div>
                    <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">{b.message}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      {b.channel.map((ch) => {
                        const Icon = channelConfig[ch].icon;
                        return (
                          <div key={ch} className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${channelConfig[ch].color}`}>
                            <Icon className="size-3" />
                            {channelConfig[ch].label}
                          </div>
                        );
                      })}
                      <Badge variant="outline" className="text-xs capitalize">
                        {audienceConfig[b.target].label}
                      </Badge>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                      <div className="rounded-lg border p-2">
                        <p className="text-sm font-semibold tabular-nums">{b.totalSent}</p>
                        <p className="text-xs text-muted-foreground">Sent</p>
                      </div>
                      <div className="rounded-lg border p-2">
                        <p className="text-sm font-semibold tabular-nums text-success-text">{deliveryRate}%</p>
                        <p className="text-xs text-muted-foreground">Delivered</p>
                      </div>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">Sent: {b.sentAt}</p>
                  </div>
                  <IconActionButton
                    label="Remove broadcast from history"
                    tone="destructive"
                    size="icon-sm"
                    className="shrink-0"
                    onClick={() => setDeleteTarget(b.id)}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </IconActionButton>
                </div>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Send Broadcast Now?"
        description={`"${title}" will be sent immediately to ${audienceConfig[target].count} ${audienceConfig[target].label.toLowerCase()} via ${deliverableChannels.map((channel) => channelConfig[channel].label).join(", ")}. Push/SMS selections require providers and will not be sent.`}
        confirmLabel="Send Now"
        onConfirm={handleConfirmSend}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => {
          if (!o) setDeleteTarget(null);
        }}
        title="Remove Broadcast?"
        description="This will remove the broadcast from history. This does not unsend the message."
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={handleDeleteBroadcast}
      />

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Broadcast Preview</DialogTitle>
            <DialogDescription>How your message appears across channels</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {channels.map((ch) => {
              const cfg = channelConfig[ch];
              const Icon = cfg.icon;
              return (
                <div key={ch} className="rounded-xl border p-4">
                  <div className={`mb-3 flex w-fit items-center gap-2 rounded-lg px-2 py-1 ${cfg.color}`}>
                    <Icon className="size-3.5" />
                    <span className="text-xs font-medium">{cfg.label}</span>
                  </div>
                  <div className="space-y-1">
                    <p className="font-medium">{title || "Broadcast Title"}</p>
                    <p className="text-sm text-muted-foreground">{message || "Message content..."}</p>
                  </div>
                </div>
              );
            })}
            <div className="rounded-lg border p-3 text-sm text-muted-foreground">
              Audience: <span className="font-medium">{audienceConfig[target].label}</span> ({audienceConfig[target].count} recipients)
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>
              Close
            </Button>
            <Button
              className="gap-2"
              onClick={() => {
                setPreviewOpen(false);
                handleSend();
              }}
            >
              <Send className="size-4" />
              Proceed to Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
