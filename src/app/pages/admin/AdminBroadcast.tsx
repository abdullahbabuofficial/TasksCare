import { useState } from "react";
import {
  Send, Megaphone, Users, Shield, Globe, Bell, MessageSquare,
  Smartphone, Mail, Clock, CheckCircle, Eye, Trash2, Plus,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Switch } from "../../components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { StatCard } from "../../components/StatCard";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogFooter,
} from "../../components/ui/dialog";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import { sendAdminBroadcastRemote } from "@/lib/api/mutationApi";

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
  opened: number;
  status: "sent" | "scheduled" | "failed";
  scheduledAt?: string;
}

const channelConfig: Record<BroadcastChannel, { icon: LucideIcon; label: string; color: string }> = {
  push: { icon: Bell, label: "Push Notification", color: "text-primary bg-primary/10" },
  email: { icon: Mail, label: "Email", color: "text-info bg-info/10" },
  sms: { icon: Smartphone, label: "SMS", color: "text-success bg-success/10" },
  "in-app": { icon: MessageSquare, label: "In-App Banner", color: "text-accent-foreground bg-accent/10" },
};

const initialBroadcasts: BroadcastRecord[] = [
  {
    id: "b1", title: "🎉 Weekend Bonus Tasks!", message: "Earn up to $5 per task this weekend only!",
    channel: ["push", "in-app"], target: "users",
    sentAt: "2026-04-26 10:00 AM", totalSent: 10, delivered: 9, opened: 7, status: "sent",
  },
  {
    id: "b2", title: "⚡ Double Commission Weekend", message: "Earn 2x referral commissions Apr 27-28!",
    channel: ["push", "email", "in-app"], target: "all",
    sentAt: "2026-04-24 09:00 AM", totalSent: 13, delivered: 13, opened: 11, status: "sent",
  },
  {
    id: "b3", title: "📋 Agent Guidelines Update", message: "New task creation rules are now in effect.",
    channel: ["email", "in-app"], target: "agents",
    sentAt: "2026-04-22 02:00 PM", totalSent: 3, delivered: 3, opened: 3, status: "sent",
  },
  {
    id: "b4", title: "🔔 Platform Maintenance Tonight", message: "Service pause 2AM-4AM BDT on May 1.",
    channel: ["push", "sms", "email"], target: "all",
    sentAt: "", totalSent: 0, delivered: 0, opened: 0, status: "scheduled",
    scheduledAt: "2026-04-30 08:00 PM",
  },
];

const templateMessages = [
  { label: "Bonus Task Alert", title: "🎉 New Bonus Tasks!", message: "High-reward tasks have been added. Earn up to $5 per task today!" },
  { label: "Double Commission", title: "⚡ Double Commission Active!", message: "Earn 2x referral commissions today only! Share your link now." },
  { label: "Maintenance Notice", title: "⚠️ Scheduled Maintenance", message: "Platform maintenance scheduled. Please complete pending tasks beforehand." },
  { label: "Welcome Promo", title: "🚀 Welcome Offer!", message: "Complete your first 3 tasks and get a $1 bonus reward!" },
  { label: "KYC Reminder", title: "📋 Complete Your KYC", message: "Verify your account to unlock withdrawals and higher earning limits." },
];

export function AdminBroadcast() {
  const { profiles } = useApp();
  const [broadcasts, setBroadcasts] = useState<BroadcastRecord[]>(initialBroadcasts);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [channels, setChannels] = useState<BroadcastChannel[]>(["push", "in-app"]);
  const [target, setTarget] = useState<TargetAudience>("all");
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const unsupportedChannels = channels.filter((channel) => channel === "push" || channel === "sms");
  const deliverableChannels = channels.filter((channel) => channel === "in-app" || channel === "email");

  const totalSent = broadcasts.filter((b) => b.status === "sent").reduce((s, b) => s + b.totalSent, 0);
  const totalDelivered = broadcasts.filter((b) => b.status === "sent").reduce((s, b) => s + b.delivered, 0);
  const avgOpenRate = broadcasts.filter((b) => b.status === "sent" && b.totalSent > 0)
    .reduce((s, b) => s + (b.opened / b.totalSent) * 100, 0) / Math.max(1, broadcasts.filter((b) => b.status === "sent").length);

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
    setChannels((prev) => prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]);
  };

  const handleSend = () => {
    if (!title.trim() || !message.trim()) { toast.error("Title and message are required"); return; }
    if (channels.length === 0) { toast.error("Select at least one channel"); return; }
    if (deliverableChannels.length === 0) {
      toast.error("Select Email or In-App before sending. Push and SMS need provider setup.");
      return;
    }
    if (isScheduled && !scheduledAt) { toast.error("Please set a scheduled date/time"); return; }
    setConfirmOpen(true);
  };

  const handleConfirmSend = async () => {
    if (isSending) return;
    const aud = audienceConfig[target];

    if (!isScheduled) {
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
          title, message, channel: deliverableChannels as BroadcastChannel[], target,
          sentAt: new Date().toLocaleString(),
          totalSent: result.recipientCount,
          delivered: result.inAppSent + result.emailDelivered,
          opened: 0,
          status: "sent",
        };
        setBroadcasts((prev) => [newBroadcast, ...prev]);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Broadcast failed");
      } finally {
        setIsSending(false);
      }
    } else {
      const newBroadcast: BroadcastRecord = {
        id: `b${Date.now()}`,
        title, message, channel: channels, target,
        sentAt: "",
        scheduledAt,
        totalSent: 0, delivered: 0, opened: 0,
        status: "scheduled",
      };
      setBroadcasts((prev) => [newBroadcast, ...prev]);
      toast.success(`Broadcast scheduled for ${scheduledAt}`);
    }

    setTitle(""); setMessage(""); setChannels(["push", "in-app"]); setTarget("all");
    setIsScheduled(false); setScheduledAt(""); setConfirmOpen(false);
  };

  const handleDeleteBroadcast = () => {
    if (deleteTarget) {
      setBroadcasts((prev) => prev.filter((b) => b.id !== deleteTarget));
      toast.success("Broadcast removed from history");
      setDeleteTarget(null);
    }
  };

  const applyTemplate = (tmpl: typeof templateMessages[0]) => {
    setTitle(tmpl.title);
    setMessage(tmpl.message);
    toast.info(`Template "${tmpl.label}" applied`);
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-accent p-5 text-white">
          <div className="flex items-center gap-3">
            <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
              <Megaphone className="size-6" />
            </div>
            <div>
              <h2 className="font-semibold">Broadcast Center</h2>
              <p className="text-sm opacity-90">Send multi-channel messages to your platform audience</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm">
            <div className="text-center">
              <p className="text-lg font-semibold">{broadcasts.filter((b) => b.status === "sent").length}</p>
              <p className="text-xs opacity-80">Sent</p>
            </div>
            <div className="text-center border-x border-white/20">
              <p className="text-lg font-semibold">{totalSent}</p>
              <p className="text-xs opacity-80">Recipients</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold">{avgOpenRate.toFixed(0)}%</p>
              <p className="text-xs opacity-80">Avg Open Rate</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={Send} label="Total Broadcasts" value={broadcasts.filter((b) => b.status === "sent").length.toString()} iconColor="text-primary" iconBgColor="bg-primary/10" />
        <StatCard icon={CheckCircle} label="Delivery Rate" value={`${totalSent > 0 ? Math.round((totalDelivered / totalSent) * 100) : 0}%`} iconColor="text-success" iconBgColor="bg-success/10" />
        <StatCard icon={Clock} label="Scheduled" value={broadcasts.filter((b) => b.status === "scheduled").length.toString()} iconColor="text-warning" iconBgColor="bg-warning/10" />
      </div>

      <Tabs defaultValue="compose">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="compose">Compose Broadcast</TabsTrigger>
          <TabsTrigger value="history">History ({broadcasts.length})</TabsTrigger>
        </TabsList>

        {/* Compose Tab */}
        <TabsContent value="compose" className="mt-4 space-y-5">
          {/* Templates */}
          <Card className="p-4">
            <h3 className="mb-3 font-medium text-sm">Quick Templates</h3>
            <div className="flex flex-wrap gap-2">
              {templateMessages.map((tmpl) => (
                <Button key={tmpl.label} size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => applyTemplate(tmpl)}>
                  <Plus className="size-3" />{tmpl.label}
                </Button>
              ))}
            </div>
          </Card>

          {/* Compose Form */}
          <Card className="p-5 space-y-5">
            {/* Target Audience */}
            <div>
              <Label>Target Audience</Label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {(Object.entries(audienceConfig) as [TargetAudience, typeof audienceConfig[TargetAudience]][]).map(([key, cfg]) => {
                  const Icon = cfg.icon;
                  const isActive = target === key;
                  return (
                    <button
                      key={key}
                      onClick={() => setTarget(key)}
                      className={`flex items-center gap-2 rounded-lg border p-3 text-left transition-colors text-sm ${isActive ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
                    >
                      <Icon className={`size-4 shrink-0 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm truncate ${isActive ? "font-medium text-primary" : ""}`}>{cfg.label}</p>
                        <p className="text-xs text-muted-foreground">{cfg.count} recipients</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Channels */}
            <div>
              <Label>Delivery Channels</Label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {(Object.entries(channelConfig) as [BroadcastChannel, typeof channelConfig[BroadcastChannel]][]).map(([ch, cfg]) => {
                  const Icon = cfg.icon;
                  const active = channels.includes(ch);
                  const unsupported = ch === "push" || ch === "sms";
                  return (
                    <button
                      key={ch}
                      onClick={() => toggleChannel(ch)}
                      className={`flex items-center gap-3 rounded-lg border p-3 transition-colors ${active ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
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
                })}
              </div>
              {unsupportedChannels.length > 0 && (
                <p className="mt-2 text-xs text-warning">
                  Push and SMS are provider-gated. Email and in-app delivery are connected.
                </p>
              )}
            </div>

            {/* Title */}
            <div>
              <Label htmlFor="bc-title">Broadcast Title <span className="text-destructive">*</span></Label>
              <Input
                id="bc-title"
                placeholder="e.g., 🎉 Weekend Bonus Alert!"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-2"
              />
              <p className="mt-1 text-xs text-muted-foreground">{title.length}/80 chars</p>
            </div>

            {/* Message */}
            <div>
              <Label htmlFor="bc-message">Message <span className="text-destructive">*</span></Label>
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

            {/* Schedule Toggle */}
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div>
                <p className="font-medium">Schedule for Later</p>
                <p className="text-sm text-muted-foreground">Set a date and time to auto-send</p>
              </div>
              <Switch checked={isScheduled} onCheckedChange={setIsScheduled} />
            </div>

            {isScheduled && (
              <div>
                <Label htmlFor="schedule-dt">Schedule Date & Time</Label>
                <Input
                  id="schedule-dt"
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="mt-2"
                />
              </div>
            )}

            {/* Preview Box */}
            {(title || message) && (
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                <p className="text-xs font-medium text-muted-foreground mb-2">📱 Preview</p>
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

            <div className="flex gap-3">
              <Button variant="outline" className="flex-1 gap-2" onClick={() => setPreviewOpen(true)}>
                <Eye className="size-4" />Preview
              </Button>
              <Button className="flex-1 gap-2" onClick={handleSend}>
                {isScheduled ? <Clock className="size-4" /> : <Send className="size-4" />}
                {isScheduled ? "Schedule" : "Send Now"}
              </Button>
            </div>
          </Card>
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="mt-4 space-y-3">
          {broadcasts.map((b) => {
            const openRate = b.totalSent > 0 ? Math.round((b.opened / b.totalSent) * 100) : 0;
            const deliveryRate = b.totalSent > 0 ? Math.round((b.delivered / b.totalSent) * 100) : 0;
            return (
              <Card key={b.id} className={`p-4 ${b.status === "scheduled" ? "border-warning/30 bg-warning/5" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium truncate">{b.title}</p>
                      <Badge variant="outline" className={`capitalize text-xs ${b.status === "sent" ? "text-success border-success/30" : b.status === "scheduled" ? "text-warning border-warning/30" : "text-destructive border-destructive/30"}`}>
                        {b.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground line-clamp-1">{b.message}</p>
                    <div className="mt-2 flex items-center gap-3 flex-wrap">
                      {b.channel.map((ch) => {
                        const Icon = channelConfig[ch].icon;
                        return (
                          <div key={ch} className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${channelConfig[ch].color}`}>
                            <Icon className="size-3" />{channelConfig[ch].label}
                          </div>
                        );
                      })}
                      <Badge variant="outline" className="text-xs capitalize">{audienceConfig[b.target].label}</Badge>
                    </div>
                    {b.status === "sent" && (
                      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg border p-2">
                          <p className="text-sm font-semibold">{b.totalSent}</p>
                          <p className="text-xs text-muted-foreground">Sent</p>
                        </div>
                        <div className="rounded-lg border p-2">
                          <p className="text-sm font-semibold text-success">{deliveryRate}%</p>
                          <p className="text-xs text-muted-foreground">Delivered</p>
                        </div>
                        <div className="rounded-lg border p-2">
                          <p className="text-sm font-semibold text-primary">{openRate}%</p>
                          <p className="text-xs text-muted-foreground">Opened</p>
                        </div>
                      </div>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">
                      {b.status === "scheduled" ? `Scheduled: ${b.scheduledAt}` : `Sent: ${b.sentAt}`}
                    </p>
                  </div>
                  <Button size="sm" variant="ghost" className="shrink-0 text-destructive hover:text-destructive" onClick={() => setDeleteTarget(b.id)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>

      {/* Confirm Send Dialog */}
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={isScheduled ? "Schedule Broadcast?" : "Send Broadcast Now?"}
        description={`"${title}" will be ${isScheduled ? `scheduled for ${scheduledAt} and sent` : "sent immediately"} to ${audienceConfig[target].count} ${audienceConfig[target].label.toLowerCase()} via ${deliverableChannels.map((channel) => channelConfig[channel].label).join(", ")}. Push/SMS selections require providers and will not be sent.`}
        confirmLabel={isScheduled ? "Schedule" : "Send Now"}
        onConfirm={handleConfirmSend}
      />

      {/* Delete Confirm */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
        title="Remove Broadcast?"
        description="This will remove the broadcast from history. This does not unsend the message."
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={handleDeleteBroadcast}
      />

      {/* Preview Dialog */}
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
                  <div className={`mb-3 flex items-center gap-2 rounded-lg px-2 py-1 w-fit ${cfg.color}`}>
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
            <Button variant="outline" onClick={() => setPreviewOpen(false)}>Close</Button>
            <Button className="gap-2" onClick={() => { setPreviewOpen(false); handleSend(); }}>
              <Send className="size-4" />Proceed to Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
