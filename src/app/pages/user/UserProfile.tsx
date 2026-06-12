import { useRef, useState } from "react";
import {
  User,
  Calendar,
  Shield,
  LogOut,
  Bell,
  Lock,
  Smartphone,
  Save,
  TrendingUp,
  Briefcase,
  Users,
  Trophy,
  Star,
  Loader2,
  Upload,
  Trash2,
  Pencil,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { UserAvatar } from "../../components/UserAvatar";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Progress } from "../../components/ui/progress";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListRow, ListSurface } from "../../components/ui/list-row";
import { useApp } from "../../contexts/AppContext";
import { formatMoney } from "@/lib/money";
import { CurrencyToggle } from "../../components/CurrencyToggle";
import { UploadProof } from "../../components/UploadProof";
import { toast } from "sonner";
import { useSupabaseRemoteData } from "@/lib/supabase/config";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import {
  removeAvatarRemote,
  requestKycReviewRemote,
  updateProfileRemote,
  uploadAvatarAndUpdateProfile,
  uploadImageToStorage,
} from "@/lib/api/mutationApi";
import { getLevelData } from "@/lib/levels";

/** Real, client-derived label for the current browser/OS (no fabricated values). */
function describeCurrentDevice(): string {
  if (typeof navigator === "undefined") return "This device";
  const ua = navigator.userAgent;
  const browser = /Edg/.test(ua)
    ? "Edge"
    : /OPR|Opera/.test(ua)
      ? "Opera"
      : /Chrome/.test(ua)
        ? "Chrome"
        : /Firefox/.test(ua)
          ? "Firefox"
          : /Safari/.test(ua)
            ? "Safari"
            : "Browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad|iPod/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "Unknown OS";
  return `${browser} on ${os}`;
}

export function UserProfile() {
  const { user, currency, toggleCurrency, handleLogout, transactions, referrals, userStreak, refreshProfile } = useApp();
  const [activeDialog, setActiveDialog] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    address: user.address ?? "",
    website: user.website ?? "",
    description: user.description ?? "",
  });
  const [passwordForm, setPasswordForm] = useState({ current: "", new: "", confirm: "" });
  const [notificationSettings, setNotificationSettings] = useState({
    taskAlerts: user.notificationPrefs?.tasks ?? true,
    earningUpdates: user.notificationPrefs?.earnings ?? true,
    withdrawalNotifications: user.notificationPrefs?.withdrawals ?? true,
    referralAlerts: user.notificationPrefs?.referrals ?? true,
    emailNotifications: user.notificationPrefs?.email ?? false,
  });
  const [saveBusy, setSaveBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // KYC re-submit state
  const [kycResubmit, setKycResubmit] = useState<{
    nidDataUrl?: string;
    selfieDataUrl?: string;
    submitting: boolean;
  }>({ submitting: false });

  const handleResubmitKyc = async () => {
    if (!kycResubmit.nidDataUrl || !kycResubmit.selfieDataUrl) {
      toast.error("Please attach both NID/document and selfie photos");
      return;
    }
    if (!useSupabaseRemoteData) {
      toast.info("Connect to Supabase to submit KYC");
      return;
    }
    setKycResubmit((s) => ({ ...s, submitting: true }));
    try {
      const sb = getSupabaseBrowserClient();
      const { data: session } = await sb.auth.getSession();
      const uid = session.session?.user?.id;
      if (!uid) throw new Error("Not authenticated");

      const stamp = Date.now();
      const nidUrl = await uploadImageToStorage("kyc-documents", `${uid}/nid-${stamp}.jpg`, kycResubmit.nidDataUrl);
      const selfieUrl = await uploadImageToStorage("kyc-documents", `${uid}/selfie-${stamp}.jpg`, kycResubmit.selfieDataUrl);
      await requestKycReviewRemote(nidUrl, selfieUrl);
      await refreshProfile();
      toast.success("KYC documents submitted — review usually takes 24–48h.");
      setKycResubmit({ submitting: false });
      setActiveDialog(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not submit KYC";
      // Translate the well-known server error code into something readable.
      toast.error(/kyc_already_pending/i.test(message)
        ? "Your KYC is already in review."
        : message);
      setKycResubmit((s) => ({ ...s, submitting: false }));
    }
  };

  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

  const userTransactions = transactions.filter((t) => t.userId === user.id);
  const totalEarnedUSD = userTransactions
    .filter((t) => (t.type === "earning" || t.type === "commission") && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const totalWithdrawnUSD = userTransactions
    .filter((t) => t.type === "withdrawal" && (t.status === "approved" || t.status === "completed"))
    .reduce((s, t) => s + t.amountUSD, 0);
  const totalCommissionsUSD = userTransactions
    .filter((t) => t.type === "commission" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const l1Referrals = referrals.filter((r) => r.referrerId === user.id && r.level === 1).length;
  const completedTaskCount = userTransactions.filter((t) => t.type === "earning" && t.status === "approved").length;

  const ct = user.completedTasks ?? 0;
  const { current: curLvl, next: nextLvl, progress: levelProgress } = getLevelData(ct);

  const handleEdit = () => {
    setEditForm({
      name: user.name,
      email: user.email,
      phone: user.phone ?? "",
      address: user.address ?? "",
      website: user.website ?? "",
      description: user.description ?? "",
    });
    setActiveDialog("edit");
  };

  const handleSaveProfile = async () => {
    if (!editForm.name?.trim() || !editForm.email?.trim()) {
      toast.error("Name and email are required");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.email.trim())) {
      toast.error("Please enter a valid email address.");
      return;
    }
    const phoneTrim = editForm.phone.trim();
    if (phoneTrim && !/^[+\d][\d\s()-]{5,}$/.test(phoneTrim)) {
      toast.error("Please enter a valid phone number.");
      return;
    }
    setSaveBusy(true);
    try {
      if (useSupabaseRemoteData) {
        await updateProfileRemote({
          full_name: editForm.name.trim(),
          phone: editForm.phone.trim() || undefined,
          address: editForm.address.trim() || undefined,
          website: editForm.website.trim() || undefined,
          description: editForm.description.trim() || undefined,
        });
        const emailTrim = editForm.email.trim();
        if (emailTrim !== user.email) {
          const { error } = await getSupabaseBrowserClient().auth.updateUser({ email: emailTrim });
          if (error) throw error;
        }
        await refreshProfile();
      }
      toast.success("Profile updated successfully");
      setActiveDialog(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setSaveBusy(false);
    }
  };

  const handlePickAvatar = () => avatarInputRef.current?.click();

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image is too large — please use one under 5 MB.");
      return;
    }
    if (!useSupabaseRemoteData) {
      toast.info("Sign in with Supabase data enabled to upload a photo.");
      return;
    }
    setAvatarBusy(true);
    try {
      await uploadAvatarAndUpdateProfile(file);
      await refreshProfile();
      toast.success("Profile photo updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!useSupabaseRemoteData) return;
    setAvatarBusy(true);
    try {
      await removeAvatarRemote();
      await refreshProfile();
      toast.success("Profile photo removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove photo");
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleSavePassword = async () => {
    if (!passwordForm.current || !passwordForm.new || !passwordForm.confirm) { toast.error("Please fill all fields"); return; }
    if (passwordForm.new !== passwordForm.confirm) { toast.error("New passwords don't match"); return; }
    if (passwordForm.new.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    try {
      const sb = getSupabaseBrowserClient();
      const { error } = await sb.auth.updateUser({ password: passwordForm.new });
      if (error) throw new Error(error.message);
      toast.success("Password changed successfully");
      setPasswordForm({ current: "", new: "", confirm: "" });
      setActiveDialog(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to change password";
      toast.error(message);
    }
  };

  const handleSaveNotifications = async () => {
    try {
      await updateProfileRemote({
        platform_settings: {
          notif_tasks: notificationSettings.taskAlerts,
          notif_earnings: notificationSettings.earningUpdates,
          notif_withdrawals: notificationSettings.withdrawalNotifications,
          notif_referrals: notificationSettings.referralAlerts,
          notif_email: notificationSettings.emailNotifications,
        },
      });
      await refreshProfile();
      toast.success("Notification settings saved");
      setActiveDialog(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save notification settings";
      toast.error(message);
    }
  };

  const fmt = (usd: number) => formatMoney(usd, currency);

  const balanceFmt = formatMoney(user.walletUSD, currency);

  return (
    <PageContainer variant="dashboard">
      {/* Profile hero card is the visual top */}
      <Card className="overflow-hidden rounded-2xl border-border/60 p-0">
        <div className="relative overflow-hidden bg-gradient-to-br from-primary/[0.08] via-card to-secondary/[0.06] p-5 sm:p-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_70%_100%_at_50%_-30%,hsl(var(--primary)/0.1),transparent)]" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <UserAvatar
                  name={user.name}
                  avatarUrl={user.avatar}
                  className="size-20 ring-4 ring-card sm:size-24"
                  fallbackClassName="bg-gradient-to-br from-primary to-primary-dark text-2xl"
                />
                <div className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-warning text-[11px] font-bold text-warning-foreground shadow-md ring-2 ring-card">
                  {curLvl.level}
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
                    {user.name}
                  </h2>
                  {curLvl.level >= 5 && <Star className="size-4 shrink-0 fill-warning text-warning" />}
                </div>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">{user.email}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge variant="outline" className="bg-success/10 text-[11px] capitalize text-success">
                    {user.status}
                  </Badge>
                  <Badge variant="outline" className="text-[11px] capitalize">
                    {user.role}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={`text-[11px] capitalize ${
                      user.kycStatus === "approved"
                        ? "bg-primary/10 text-primary"
                        : user.kycStatus === "pending"
                          ? "bg-warning/10 text-warning"
                          : "bg-destructive/10 text-destructive"
                    }`}
                  >
                    KYC: {user.kycStatus}
                  </Badge>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 self-start sm:self-auto">
              <Button variant="outline" size="sm" className="gap-1.5" onClick={handleEdit}>
                <Pencil className="size-3.5" />
                Edit
              </Button>
            </div>
          </div>

          {/* Level progress strip */}
          <div className="relative mt-5 flex items-center gap-3 rounded-xl border border-border/60 bg-card/80 px-4 py-3 backdrop-blur">
            <Trophy className="size-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium">
                  Lv {curLvl.level} · {curLvl.label}
                </span>
                <span className="font-semibold text-primary tabular-nums">{levelProgress}%</span>
              </div>
              <Progress value={levelProgress} className="h-1.5" />
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {nextLvl
                  ? `${Math.max(0, nextLvl.minTasks - ct)} tasks to Lv ${nextLvl.level}`
                  : "Max level reached"}
              </p>
            </div>
            <div className="shrink-0 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-[11px] font-semibold text-warning tabular-nums">
              {userStreak ?? 0}d streak
            </div>
          </div>
        </div>
      </Card>

      {/* ── KPI strip ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <KpiCard label="Earned" value={fmt(totalEarnedUSD)} icon={TrendingUp} accent="success" />
        <KpiCard label="Tasks" value={completedTaskCount.toString()} icon={Briefcase} accent="primary" />
        <KpiCard label="Referrals" value={l1Referrals.toString()} icon={Users} accent="warning" />
        <KpiCard label="Commission" value={fmt(totalCommissionsUSD)} icon={Trophy} accent="accent" />
      </div>

      {/* ── 2-column desktop layout ───────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        {/* Left column — Account + Wallet */}
        <div className="space-y-4 md:space-y-6 lg:col-span-2">
          <ListSurface>
            <ListRow
              icon={User}
              accent="primary"
              title="Personal Info"
              meta="Edit"
              showChevron
              onClick={handleEdit}
            />
            <ListRow
              icon={Shield}
              accent={user.kycStatus === "approved" ? "success" : user.kycStatus === "pending" ? "warning" : "destructive"}
              title="KYC"
              meta={<span className="capitalize">{user.kycStatus}</span>}
              showChevron
              onClick={() => setActiveDialog("kyc")}
            />
            <ListRow
              icon={Lock}
              accent="muted"
              title="Security"
              showChevron
              onClick={() => setActiveDialog("security")}
            />
            <ListRow
              icon={Smartphone}
              accent="info"
              title="Devices"
              meta={<span className="text-xs text-muted-foreground">This device</span>}
              showChevron
              onClick={() => setActiveDialog("devices")}
            />
          </ListSurface>

          <Card className="rounded-xl border-border/60 p-4 sm:p-5">
              <div className="grid grid-cols-3 gap-2 sm:gap-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Earned
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold tabular-nums text-success sm:text-lg">
                    {fmt(totalEarnedUSD)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Withdrawn
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold tabular-nums text-warning sm:text-lg">
                    {fmt(totalWithdrawnUSD)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Balance
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold tabular-nums text-primary sm:text-lg">
                    {balanceFmt}
                  </p>
                </div>
              </div>
            </Card>
        </div>

        {/* Right column — Achievements + Preferences + Footer */}
        <div className="space-y-4 md:space-y-6 lg:col-span-1">
          <Card className="rounded-xl border-border/60 p-4">
            <div className="grid grid-cols-3 gap-2">
              {[
                { emoji: "🎯", label: "First", unlocked: completedTaskCount >= 1 },
                { emoji: "⭐", label: "5 Tasks", unlocked: completedTaskCount >= 5 },
                { emoji: "🔥", label: "7-Day", unlocked: (userStreak ?? 0) >= 7 },
                { emoji: "👥", label: "Refer", unlocked: l1Referrals >= 1 },
                { emoji: "💰", label: "$10+", unlocked: totalEarnedUSD >= 10 },
                { emoji: "💎", label: "Elite", unlocked: curLvl.level >= 6 },
              ].map((badge) => (
                <div
                  key={badge.label}
                  className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-center transition-colors ${
                    badge.unlocked ? "border-success/30 bg-success/5" : "border-border/60 opacity-40"
                  }`}
                  title={badge.unlocked ? "Unlocked" : "Locked"}
                >
                  <span className="text-xl">{badge.emoji}</span>
                  <p className="text-[10px] font-medium leading-tight">{badge.label}</p>
                </div>
              ))}
            </div>
          </Card>

          <ListSurface>
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent-foreground">
                <span className="text-sm font-semibold">{currency === "USD" ? "$" : "৳"}</span>
              </span>
              <p className="min-w-0 flex-1 text-sm font-medium">Currency</p>
              <CurrencyToggle currency={currency} onToggle={toggleCurrency} />
            </div>
            <ListRow
              icon={Bell}
              accent="primary"
              title="Notifications"
              meta="On"
              showChevron
              onClick={() => setActiveDialog("notifications")}
            />
          </ListSurface>

          <Card className="flex items-center gap-2 rounded-xl border-border/60 px-4 py-3 text-xs text-muted-foreground">
            <Calendar className="size-3.5 shrink-0" />
            <span>Member since {user.joinedDate}</span>
          </Card>

          <Button variant="destructive" className="w-full gap-2" onClick={handleLogout}>
            <LogOut className="size-4" />
            Sign Out
          </Button>
        </div>
      </div>

      {/* ── Edit Profile Dialog ── */}
      <Dialog open={activeDialog === "edit"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Profile</DialogTitle>
            <DialogDescription>Update your name, email, and public profile photo</DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            <div className="flex flex-col items-center gap-3 rounded-xl border bg-muted/30 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
                <UserAvatar name={user.name} avatarUrl={user.avatar} className="size-20 ring-2 ring-background" />
                <div className="text-center sm:text-left">
                  <p className="text-sm font-medium">Public photo</p>
                  <p className="text-xs text-muted-foreground">Shown on your profile and in the header</p>
                </div>
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                className="hidden"
                accept="image/jpeg,image/png,image/gif,image/webp"
                onChange={handleAvatarFileChange}
              />
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="gap-2"
                  disabled={avatarBusy || !useSupabaseRemoteData}
                  onClick={handlePickAvatar}
                >
                  {avatarBusy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                  Upload
                </Button>
                {user.avatar && useSupabaseRemoteData && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-2 text-destructive hover:bg-destructive/10"
                    disabled={avatarBusy}
                    onClick={() => void handleRemoveAvatar()}
                  >
                    <Trash2 className="size-4" />
                    Remove
                  </Button>
                )}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="mt-2"
                  autoComplete="name"
                />
              </div>
              <div>
                <Label htmlFor="phone">Phone</Label>
                <Input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  placeholder="01XXXXXXXXX"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="mt-2"
                  autoComplete="tel"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                className="mt-2"
                autoComplete="email"
              />
              {useSupabaseRemoteData && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Changing email may require confirmation from your inbox.
                </p>
              )}
            </div>
            <div>
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                placeholder="Street, City, Country"
                value={editForm.address}
                onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                className="mt-2"
                autoComplete="street-address"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="website">Website (optional)</Label>
                <Input
                  id="website"
                  type="url"
                  placeholder="https://"
                  value={editForm.website}
                  onChange={(e) => setEditForm({ ...editForm, website: e.target.value })}
                  className="mt-2"
                  autoComplete="url"
                />
              </div>
              <div>
                <Label htmlFor="description">About (optional)</Label>
                <Input
                  id="description"
                  placeholder="A short bio"
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="mt-2"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)} disabled={saveBusy}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveProfile()} disabled={saveBusy}>
              {saveBusy ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Save className="mr-1 size-3.5" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── KYC Status Dialog ── */}
      <Dialog open={activeDialog === "kyc"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>KYC Verification Status</DialogTitle>
            <DialogDescription>Your identity verification details</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div>
                <p className="font-medium">Verification Status</p>
                <p className="text-sm text-muted-foreground">Current KYC status</p>
              </div>
              <Badge
                variant="outline"
                className={`capitalize ${
                  user.kycStatus === "approved"
                    ? "bg-success/10 text-success"
                    : user.kycStatus === "pending"
                      ? "bg-warning/10 text-warning"
                      : "bg-destructive/10 text-destructive"
                }`}
              >
                {user.kycStatus}
              </Badge>
            </div>
            {user.kycStatus === "approved" && (
              <div className="rounded-lg bg-success/10 p-4 text-sm text-success">Your account is fully verified. You can withdraw funds and access all features.</div>
            )}
            {user.kycStatus === "pending" && (
              <div className="rounded-lg bg-warning/10 p-4 text-sm text-warning">Your KYC documents are under review. This usually takes 24-48 hours.</div>
            )}
            {user.kycStatus === "rejected" && (
              <div className="space-y-3">
                <div className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">
                  Your KYC verification was rejected.
                  {user.kycRejectionReason ? ` Reason: ${user.kycRejectionReason}` : ""}
                </div>
                <Button
                  className="w-full"
                  onClick={() => {
                    setKycResubmit({ submitting: false });
                    setActiveDialog("kyc-resubmit");
                  }}
                >
                  Resubmit KYC documents
                </Button>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── KYC Resubmit Dialog ── */}
      <Dialog
        open={activeDialog === "kyc-resubmit"}
        onOpenChange={(o) => {
          if (!o) {
            if (kycResubmit.submitting) return;
            setActiveDialog(null);
            setKycResubmit({ submitting: false });
          }
        }}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Resubmit KYC documents</DialogTitle>
            <DialogDescription>
              Upload a clear photo of your government-issued ID (NID/passport) and a selfie. Our
              team will review within 24–48 hours.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {user.kycRejectionReason && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                Previous rejection reason: {user.kycRejectionReason}
              </div>
            )}
            <div>
              <Label className="text-xs font-medium text-muted-foreground">NID / Document photo</Label>
              <div className="mt-2">
                <UploadProof
                  preview={kycResubmit.nidDataUrl}
                  onUpload={async (file) => {
                    try {
                      const dataUrl = await fileToDataUrl(file);
                      setKycResubmit((s) => ({ ...s, nidDataUrl: dataUrl }));
                    } catch {
                      toast.error("Could not read file");
                    }
                  }}
                  onRemove={() => setKycResubmit((s) => ({ ...s, nidDataUrl: undefined }))}
                />
              </div>
            </div>
            <div>
              <Label className="text-xs font-medium text-muted-foreground">Selfie photo</Label>
              <div className="mt-2">
                <UploadProof
                  preview={kycResubmit.selfieDataUrl}
                  onUpload={async (file) => {
                    try {
                      const dataUrl = await fileToDataUrl(file);
                      setKycResubmit((s) => ({ ...s, selfieDataUrl: dataUrl }));
                    } catch {
                      toast.error("Could not read file");
                    }
                  }}
                  onRemove={() => setKycResubmit((s) => ({ ...s, selfieDataUrl: undefined }))}
                />
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Once submitted, your KYC status switches to <span className="font-medium">pending</span> until
              an admin reviews. You won&apos;t be able to edit again until the review is complete.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setActiveDialog(null);
                setKycResubmit({ submitting: false });
              }}
              disabled={kycResubmit.submitting}
            >
              Cancel
            </Button>
            <Button
              onClick={() => void handleResubmitKyc()}
              disabled={
                kycResubmit.submitting || !kycResubmit.nidDataUrl || !kycResubmit.selfieDataUrl
              }
            >
              {kycResubmit.submitting ? (
                <Loader2 className="mr-1 size-3.5 animate-spin" />
              ) : (
                <Save className="mr-1 size-3.5" />
              )}
              Submit for review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Notifications Dialog ── */}
      <Dialog open={activeDialog === "notifications"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Notification Settings</DialogTitle>
            <DialogDescription>Manage your notification preferences</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {[
              { key: "taskAlerts", label: "Task Alerts", desc: "New task notifications" },
              { key: "earningUpdates", label: "Earning Updates", desc: "Payment approvals" },
              { key: "withdrawalNotifications", label: "Withdrawal Notifications", desc: "Withdrawal status updates" },
              { key: "referralAlerts", label: "Referral Alerts", desc: "New referral notifications" },
              { key: "emailNotifications", label: "Email Notifications", desc: "Receive updates via email" },
            ].map((item) => (
              <div key={item.key} className="flex items-center justify-between">
                <div>
                  <p className="font-medium">{item.label}</p>
                  <p className="text-sm text-muted-foreground">{item.desc}</p>
                </div>
                <Switch
                  aria-label={item.label}
                  checked={notificationSettings[item.key as keyof typeof notificationSettings]}
                  onCheckedChange={(checked) => setNotificationSettings({ ...notificationSettings, [item.key]: checked })}
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>Cancel</Button>
            <Button onClick={handleSaveNotifications}><Save className="mr-1 size-3.5" />Save Settings</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Security Dialog ── */}
      <Dialog open={activeDialog === "security"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Security Settings</DialogTitle>
            <DialogDescription>Change your password</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {[
              { id: "current", label: "Current Password", field: "current" as const },
              { id: "new", label: "New Password", field: "new" as const },
              { id: "confirm", label: "Confirm New Password", field: "confirm" as const },
            ].map((item) => (
              <div key={item.id}>
                <Label htmlFor={item.id}>{item.label}</Label>
                <Input
                  id={item.id}
                  type="password"
                  value={passwordForm[item.field]}
                  onChange={(e) => setPasswordForm({ ...passwordForm, [item.field]: e.target.value })}
                  className="mt-2"
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>Cancel</Button>
            <Button onClick={handleSavePassword}><Save className="mr-1 size-3.5" />Change Password</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Devices Dialog ── */}
      <Dialog open={activeDialog === "devices"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manage Devices</DialogTitle>
            <DialogDescription>Devices with access to your account</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex items-start justify-between rounded-lg border p-4">
              <div>
                <div className="flex items-center gap-2">
                  <Smartphone className="size-4 text-primary" />
                  <p className="font-medium">Current Device</p>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{describeCurrentDevice()}</p>
                <p className="text-xs text-muted-foreground">You're signed in on this device now</p>
              </div>
              <Badge variant="outline" className="bg-success/10 text-success">Active</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              To review every active session and sign out other devices, open Settings → Security → Active sessions.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
