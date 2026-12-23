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
  Target,
  Flame,
  DollarSign,
  Crown,
  Loader2,
  Upload,
  Trash2,
  Pencil,
  Mail,
  Phone,
  MapPin,
  Globe,
  Info,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { UserAvatar } from "../../components/UserAvatar";
import { Badge } from "../../components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Textarea } from "../../components/ui/textarea";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Progress } from "../../components/ui/progress";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListRow, ListSurface } from "../../components/ui/list-row";
import { Icon3D, type Icon3DVariant } from "../../components/ui/icon-3d";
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
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"name" | "email" | "phone", string>>>({});
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const phoneInputRef = useRef<HTMLInputElement>(null);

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
  const pendingEarningsUSD = userTransactions
    .filter((t) => (t.type === "earning" || t.type === "commission") && t.status === "pending")
    .reduce((s, t) => s + t.amountUSD, 0);
  const totalCommissionsUSD = userTransactions
    .filter((t) => t.type === "commission" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const l1Referrals = referrals.filter((r) => r.referrerId === user.id && r.level === 1).length;
  const completedTaskCount = userTransactions.filter((t) => t.type === "earning" && t.status === "approved").length;

  const ct = user.completedTasks ?? 0;
  const { current: curLvl, next: nextLvl, progress: levelProgress } = getLevelData(ct);

  const achievements: Array<{
    icon: typeof Target;
    variant: Icon3DVariant;
    label: string;
    unlocked: boolean;
  }> = [
    { icon: Target, variant: "primary", label: "First", unlocked: completedTaskCount >= 1 },
    { icon: Star, variant: "violet", label: "5 Tasks", unlocked: completedTaskCount >= 5 },
    { icon: Flame, variant: "warning", label: "7-Day", unlocked: (userStreak ?? 0) >= 7 },
    { icon: Users, variant: "info", label: "Refer", unlocked: l1Referrals >= 1 },
    { icon: DollarSign, variant: "success", label: "$10+", unlocked: totalEarnedUSD >= 10 },
    { icon: Crown, variant: "accent", label: "Elite", unlocked: curLvl.level >= 6 },
  ];
  const unlockedAchievements = achievements.filter((a) => a.unlocked).length;

  const handleEdit = () => {
    setEditForm({
      name: user.name,
      email: user.email,
      phone: user.phone ?? "",
      address: user.address ?? "",
      website: user.website ?? "",
      description: user.description ?? "",
    });
    setFieldErrors({});
    setActiveDialog("edit");
  };

  const handleSaveProfile = async () => {
    const errors: Partial<Record<"name" | "email" | "phone", string>> = {};
    const nameTrim = editForm.name?.trim() ?? "";
    const emailTrim = editForm.email?.trim() ?? "";
    const phoneTrim = editForm.phone.trim();

    if (!nameTrim) {
      errors.name = "Please enter your full name.";
    }
    if (!emailTrim) {
      errors.email = "Please enter your email address.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      errors.email = "Please enter a valid email address.";
    }
    if (phoneTrim && !/^[+\d][\d\s()-]{5,}$/.test(phoneTrim)) {
      errors.phone = "Please enter a valid phone number.";
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.name) nameInputRef.current?.focus();
      else if (errors.phone) phoneInputRef.current?.focus();
      else if (errors.email) emailInputRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSaveBusy(true);
    try {
      if (useSupabaseRemoteData) {
        await updateProfileRemote({
          full_name: nameTrim,
          phone: phoneTrim || undefined,
          address: editForm.address.trim() || undefined,
          website: editForm.website.trim() || undefined,
          description: editForm.description.trim() || undefined,
        });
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
      <Card className="gap-0 overflow-hidden rounded-2xl border-border/60 p-0">
        <div className="relative overflow-hidden bg-gradient-to-br from-primary/[0.08] via-card to-secondary/[0.06] p-4 sm:p-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_70%_100%_at_50%_-30%,color-mix(in_srgb,var(--primary)_10%,transparent),transparent)]" />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4">
              <div className="relative shrink-0">
                <UserAvatar
                  name={user.name}
                  avatarUrl={user.avatar}
                  className="size-20 ring-4 ring-card sm:size-24"
                  fallbackClassName="bg-gradient-to-br from-primary to-primary-dark text-2xl"
                />
                <div className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-accent-foreground shadow-md ring-2 ring-card">
                  {curLvl.level}
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">
                    {user.name}
                  </h1>
                  {curLvl.level >= 5 && <Star className="size-4 shrink-0 fill-warning text-warning" />}
                </div>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">{user.email}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge variant="outline" className="bg-success/10 text-[11px] capitalize text-success-text">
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
                          ? "bg-warning/10 text-warning-text"
                          : "bg-destructive/10 text-destructive-text"
                    }`}
                  >
                    KYC: {user.kycStatus}
                  </Badge>
                </div>
              </div>
            </div>
            <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto sm:self-auto">
              <Button variant="outline" size="sm" className="h-9 w-full gap-1.5 sm:h-8 sm:w-auto" onClick={handleEdit}>
                <Pencil className="size-3.5" aria-hidden="true" />
                Edit Profile
              </Button>
            </div>
          </div>

          {/* Level progress strip */}
          <div className="relative mt-5 flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-card/80 px-3.5 py-3 backdrop-blur sm:flex-nowrap sm:gap-3 sm:px-4">
            <Trophy className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium">
                  Lv {curLvl.level} · {curLvl.label}
                </span>
                <span className="shrink-0 font-semibold text-primary tabular-nums">{levelProgress}%</span>
              </div>
              <Progress value={levelProgress} className="h-1.5" />
              <p className="mt-1.5 truncate text-[11px] text-muted-foreground">
                {nextLvl
                  ? `${Math.max(0, nextLvl.minTasks - ct)} tasks to Lv ${nextLvl.level}`
                  : "Max level reached"}
              </p>
            </div>
            <div className="shrink-0 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-[11px] font-semibold text-warning-text tabular-nums">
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

          <Card className="gap-3 rounded-xl border-border/70 p-4 sm:p-5 dark:border-white/[0.09]">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Wallet snapshot
            </h2>
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium uppercase tracking-normal text-muted-foreground sm:tracking-wider">
                  Balance
                </p>
                <p className="mt-1 truncate text-sm font-semibold tabular-nums text-primary sm:text-lg">
                  {balanceFmt}
                </p>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium uppercase tracking-normal text-muted-foreground sm:tracking-wider">
                  Withdrawn
                </p>
                <p className="mt-1 truncate text-sm font-semibold tabular-nums text-warning-text sm:text-lg">
                  {fmt(totalWithdrawnUSD)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium uppercase tracking-normal text-muted-foreground sm:tracking-wider">
                  Pending
                </p>
                <p className="mt-1 truncate text-sm font-semibold tabular-nums text-success-text sm:text-lg">
                  {fmt(pendingEarningsUSD)}
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Right column — Achievements + Preferences + Footer */}
        <div className="space-y-4 md:space-y-6 lg:col-span-1">
          <Card className="gap-3 rounded-xl border-border/70 p-4 sm:p-5 dark:border-white/[0.09]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Achievements
              </h2>
              <Badge
                variant="outline"
                className="rounded-full border-border/70 px-2 py-0 text-[11px] font-semibold tabular-nums text-muted-foreground"
              >
                {unlockedAchievements} / {achievements.length}
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {achievements.map((badge) => (
                <div
                  key={badge.label}
                  className={`flex flex-col items-center gap-1.5 rounded-lg border px-2 py-2.5 text-center transition-colors ${
                    badge.unlocked
                      ? "border-success/30 bg-success/5 text-foreground"
                      : "border-border/60 bg-muted/30 text-muted-foreground"
                  }`}
                  title={badge.unlocked ? "Unlocked" : "Locked"}
                >
                  <Icon3D
                    icon={badge.icon}
                    variant={badge.unlocked ? badge.variant : "muted"}
                    size="sm"
                  />
                  <p className="max-w-full truncate text-[11px] font-medium leading-tight">
                    {badge.label}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <ListSurface>
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="icon-3d icon-3d-accent flex size-9 shrink-0 items-center justify-center rounded-xl">
                <span className="text-sm font-bold">{currency === "USD" ? "$" : "৳"}</span>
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

          <Card className="flex-row items-center gap-2 rounded-xl border-border/60 px-4 py-3 text-xs text-muted-foreground">
            <Calendar className="size-3.5 shrink-0" />
            <span>Member since {user.joinedDate}</span>
          </Card>

          <Button variant="destructive-outline" className="w-full gap-2" onClick={handleLogout}>
            <LogOut className="size-4" />
            Sign Out
          </Button>
        </div>
      </div>

      {/* ── Edit Profile Dialog ── */}
      <Dialog
        open={activeDialog === "edit"}
        onOpenChange={(open) => {
          if (!open) {
            setFieldErrors({});
            setActiveDialog(null);
          }
        }}
      >
        <DialogContent className="flex max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col gap-0 overflow-hidden p-0 sm:max-w-[520px]">
          <DialogHeader className="shrink-0 border-b border-border/70 px-5 pt-5 pr-14 pb-4 text-left sm:px-6">
            <DialogTitle className="text-base font-semibold tracking-tight sm:text-lg">
              Edit Profile
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              Update your personal details and public photo
            </DialogDescription>
          </DialogHeader>
          <form
            noValidate
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveProfile();
            }}
          >
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
              {/* Public photo strip */}
              <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-muted/35 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-white/[0.08] dark:bg-white/[0.03]">
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar
                    name={user.name}
                    avatarUrl={user.avatar}
                    className="size-13 shrink-0 ring-2 ring-background shadow-sm sm:size-14"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-tight text-foreground">Public photo</p>
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                      JPG, PNG, or WebP · max 5 MB
                    </p>
                  </div>
                </div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  className="hidden"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={handleAvatarFileChange}
                />
                <div
                  className={
                    user.avatar && useSupabaseRemoteData
                      ? "grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:items-center"
                      : "grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto sm:shrink-0 sm:items-center"
                  }
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5 bg-card dark:bg-white/[0.05]"
                    loading={avatarBusy}
                    disabled={avatarBusy || !useSupabaseRemoteData}
                    onClick={handlePickAvatar}
                  >
                    {!avatarBusy && <Upload className="size-3.5" aria-hidden="true" />}
                    Upload
                  </Button>
                  {user.avatar && useSupabaseRemoteData && (
                    <Button
                      type="button"
                      variant="destructive-ghost"
                      size="sm"
                      className="gap-1.5"
                      disabled={avatarBusy}
                      onClick={() => void handleRemoveAvatar()}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  )}
                </div>
              </div>

              {/* Personal info */}
              <fieldset className="min-w-0 space-y-3.5">
                <legend className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Personal info
                </legend>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="name" className="text-xs font-medium text-foreground/90">
                      Full name <span className="text-destructive-text" aria-hidden="true">*</span>
                    </Label>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                      <Input
                        ref={nameInputRef}
                        id="name"
                        name="fullName"
                        value={editForm.name}
                        onChange={(e) => {
                          setEditForm({ ...editForm, name: e.target.value });
                          if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                        }}
                        className="pl-9"
                        autoComplete="name"
                        enterKeyHint="next"
                        required
                        aria-invalid={Boolean(fieldErrors.name)}
                        aria-describedby={fieldErrors.name ? "name-error" : undefined}
                      />
                    </div>
                    {fieldErrors.name && (
                      <p id="name-error" role="alert" className="text-xs text-destructive-text">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="phone" className="text-xs font-medium text-foreground/90">
                      Phone
                    </Label>
                    <div className="relative">
                      <Phone
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                      <Input
                        ref={phoneInputRef}
                        id="phone"
                        name="phone"
                        type="tel"
                        inputMode="tel"
                        placeholder="01XXXXXXXXX"
                        value={editForm.phone}
                        onChange={(e) => {
                          setEditForm({ ...editForm, phone: e.target.value });
                          if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: undefined }));
                        }}
                        className="pl-9 tabular-nums"
                        autoComplete="tel"
                        enterKeyHint="next"
                        aria-invalid={Boolean(fieldErrors.phone)}
                        aria-describedby={fieldErrors.phone ? "phone-error" : undefined}
                      />
                    </div>
                    {fieldErrors.phone && (
                      <p id="phone-error" role="alert" className="text-xs text-destructive-text">
                        {fieldErrors.phone}
                      </p>
                    )}
                  </div>
                </div>
              </fieldset>

              {/* Contact & address */}
              <div className="border-t border-border/60 pt-4">
                <fieldset className="min-w-0 space-y-3.5">
                  <legend className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Contact &amp; address
                  </legend>
                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs font-medium text-foreground/90">
                      Email address <span className="text-destructive-text" aria-hidden="true">*</span>
                    </Label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                      <Input
                        ref={emailInputRef}
                        id="email"
                        name="email"
                        type="email"
                        value={editForm.email}
                        onChange={(e) => {
                          setEditForm({ ...editForm, email: e.target.value });
                          if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                        }}
                        className="pl-9"
                        autoComplete="email"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="next"
                        required
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={
                          [fieldErrors.email ? "email-error" : null, useSupabaseRemoteData ? "email-hint" : null]
                            .filter(Boolean)
                            .join(" ") || undefined
                        }
                      />
                    </div>
                    {fieldErrors.email && (
                      <p id="email-error" role="alert" className="text-xs text-destructive-text">
                        {fieldErrors.email}
                      </p>
                    )}
                    {useSupabaseRemoteData && (
                      <p id="email-hint" className="flex items-start gap-1.5 pt-0.5 text-xs leading-snug text-muted-foreground">
                        <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/70" aria-hidden="true" />
                        <span>Changing your email requires confirmation from your inbox.</span>
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="address" className="text-xs font-medium text-foreground/90">
                      Address
                    </Label>
                    <div className="relative">
                      <MapPin
                        className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                      <Textarea
                        id="address"
                        name="address"
                        rows={2}
                        placeholder="Street, city, country"
                        value={editForm.address}
                        onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                        className="min-h-[68px] pl-9"
                        autoComplete="street-address"
                      />
                    </div>
                  </div>
                </fieldset>
              </div>

              {/* Profile & links */}
              <div className="border-t border-border/60 pt-4">
                <fieldset className="min-w-0 space-y-3.5">
                  <legend className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Profile &amp; links
                  </legend>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="website" className="text-xs font-medium text-foreground/90">
                        Website
                      </Label>
                      <span className="text-[11px] text-muted-foreground">Optional</span>
                    </div>
                    <div className="relative">
                      <Globe
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground/70"
                        aria-hidden="true"
                      />
                      <Input
                        id="website"
                        name="website"
                        type="url"
                        placeholder="https://example.com"
                        value={editForm.website}
                        onChange={(e) => setEditForm({ ...editForm, website: e.target.value })}
                        className="pl-9"
                        autoComplete="url"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        enterKeyHint="next"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="description" className="text-xs font-medium text-foreground/90">
                        About
                      </Label>
                      <span className="text-[11px] text-muted-foreground">Optional</span>
                    </div>
                    <Textarea
                      id="description"
                      name="description"
                      rows={2}
                      placeholder="Write a short bio about yourself"
                      value={editForm.description}
                      onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                      className="min-h-[68px]"
                    />
                  </div>
                </fieldset>
              </div>
            </div>

            <DialogFooter className="shrink-0 flex-row items-center gap-2.5 border-t border-border/70 bg-muted/25 px-5 py-3.5 sm:justify-end sm:px-6 dark:border-white/[0.08] dark:bg-white/[0.02]">
              <Button
                type="button"
                variant="outline"
                className="shrink-0 px-4"
                onClick={() => {
                  setFieldErrors({});
                  setActiveDialog(null);
                }}
                disabled={saveBusy}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                loading={saveBusy}
                className="flex-1 sm:min-w-[144px] sm:flex-none"
              >
                {!saveBusy && <Save className="size-4" aria-hidden="true" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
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
                    ? "bg-success/10 text-success-text"
                    : user.kycStatus === "pending"
                      ? "bg-warning/10 text-warning-text"
                      : "bg-destructive/10 text-destructive-text"
                }`}
              >
                {user.kycStatus}
              </Badge>
            </div>
            {user.kycStatus === "approved" && (
              <div className="rounded-lg bg-success/10 p-4 text-sm text-success-text">Your account is fully verified. You can withdraw funds and access all features.</div>
            )}
            {user.kycStatus === "pending" && (
              <div className="rounded-lg bg-warning/10 p-4 text-sm text-warning-text">Your KYC documents are under review. This usually takes 24-48 hours.</div>
            )}
            {user.kycStatus === "rejected" && (
              <div className="space-y-3">
                <div className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive-text">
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
        <DialogContent className="flex max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border/70 px-5 pt-5 pr-14 pb-4 text-left sm:px-6">
            <DialogTitle>Resubmit KYC documents</DialogTitle>
            <DialogDescription>
              Upload a clear photo of your government-issued ID (NID/passport) and a selfie. Our
              team will review within 24–48 hours.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            {user.kycRejectionReason && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive-text">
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
            <p className="text-xs leading-relaxed text-muted-foreground">
              Once submitted, your KYC status switches to <span className="font-medium">pending</span> until
              an admin reviews. You won&apos;t be able to edit again until the review is complete.
            </p>
          </div>
          <DialogFooter className="shrink-0 flex-row items-center gap-2.5 border-t border-border/70 bg-muted/25 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] sm:justify-end sm:px-6 dark:border-white/[0.08] dark:bg-white/[0.02]">
            <Button
              variant="outline"
              className="flex-1 sm:flex-none"
              onClick={() => {
                setActiveDialog(null);
                setKycResubmit({ submitting: false });
              }}
              disabled={kycResubmit.submitting}
            >
              Cancel
            </Button>
            <Button
              className="flex-1 sm:flex-none"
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
              <div key={item.key} className="flex items-center justify-between gap-3">
                <div className="min-w-0">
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
              { id: "current", label: "Current Password", field: "current" as const, autoComplete: "current-password" },
              { id: "new", label: "New Password", field: "new" as const, autoComplete: "new-password" },
              { id: "confirm", label: "Confirm New Password", field: "confirm" as const, autoComplete: "new-password" },
            ].map((item) => (
              <div key={item.id}>
                <Label htmlFor={item.id}>{item.label}</Label>
                <Input
                  id={item.id}
                  type="password"
                  autoComplete={item.autoComplete}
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
              <Badge variant="outline" className="bg-success/10 text-success-text">Active</Badge>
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
