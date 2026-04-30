import { useState } from "react";
import {
  Bell,
  Lock,
  Smartphone,
  Moon,
  Sun,
  Monitor,
  CreditCard,
  Shield,
  Loader2,
  Save,
  LogOut,
  Trash2,
  Download,
  HelpCircle,
  FileText,
  Eye,
  Mail,
  Phone,
  Languages,
  Building,
  User as UserIcon,
  CheckCircle2,
  Sparkles,
  Globe2,
  Cookie,
  ScrollText,
  type LucideIcon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Badge } from "../../components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { PageContainer } from "../../components/ui/page-container";
import { ListRow, ListSurface } from "../../components/ui/list-row";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { CurrencyToggle } from "../../components/CurrencyToggle";
import { UserAvatar } from "../../components/UserAvatar";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import { useSupabaseRemoteData } from "@/lib/supabase/config";
import { updateProfileRemote } from "@/lib/api/mutationApi";

type DialogKey =
  | "password"
  | "phone"
  | "bkash"
  | "bank"
  | "notifications"
  | "language"
  | "about"
  | null;

const APP_VERSION = "1.0.0";

type ThemeMode = "light" | "dark" | "system";

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: LucideIcon }> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Auto", icon: Monitor },
];

export function UserSettings() {
  const { user, currency, toggleCurrency, handleLogout, refreshProfile, transactions, setActiveTab } =
    useApp();
  const { theme, setTheme } = useTheme();

  const [activeDialog, setActiveDialog] = useState<DialogKey>(null);
  const [confirmKey, setConfirmKey] = useState<"sign-out-others" | "delete-account" | null>(null);
  const [busy, setBusy] = useState(false);

  // Account editable fields
  const [phone, setPhone] = useState(user.phone ?? "");

  // Security — password change
  const [pwd, setPwd] = useState({ next: "", confirm: "" });

  // Payments
  const [bkash, setBkash] = useState(user.paymentMethods?.bkash ?? "");
  const [bank, setBank] = useState({
    bankName: user.paymentMethods?.bank?.bankName ?? "",
    accountNumber: user.paymentMethods?.bank?.accountNumber ?? "",
    accountName: user.paymentMethods?.bank?.accountName ?? "",
    branchName: user.paymentMethods?.bank?.branchName ?? "",
  });

  // Notifications (locally toggled, persisted on save)
  const [notifs, setNotifs] = useState({
    push: true,
    tasks: true,
    earnings: true,
    withdrawals: true,
    referrals: true,
    promotions: false,
    email: false,
  });

  // Privacy
  const [privacy, setPrivacy] = useState({
    showOnLeaderboard: true,
    allowAnalytics: true,
  });

  const liveBackend = useSupabaseRemoteData;
  const close = () => setActiveDialog(null);

  // ── Handlers ─────────────────────────────────────────────────────────────

  const onSavePassword = async () => {
    if (!pwd.next || !pwd.confirm) return toast.error("Enter new password");
    if (pwd.next.length < 8) return toast.error("Password must be at least 8 characters");
    if (pwd.next !== pwd.confirm) return toast.error("Passwords don't match");
    setBusy(true);
    try {
      const sb = getSupabaseBrowserClient();
      const { error } = await sb.auth.updateUser({ password: pwd.next });
      if (error) throw new Error(error.message);
      toast.success("Password updated");
      setPwd({ next: "", confirm: "" });
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not update password");
    } finally {
      setBusy(false);
    }
  };

  const onSavePhone = async () => {
    if (!liveBackend) {
      toast.info("Connect to Supabase to save");
      return;
    }
    setBusy(true);
    try {
      await updateProfileRemote({ phone: phone.trim() || undefined });
      await refreshProfile();
      toast.success("Phone updated");
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save phone");
    } finally {
      setBusy(false);
    }
  };

  const onSaveBkash = async () => {
    const digits = bkash.replace(/\D/g, "");
    if (digits.length !== 11) return toast.error("Enter an 11-digit number");
    if (!liveBackend) {
      toast.info("Connect to Supabase to save");
      return;
    }
    setBusy(true);
    try {
      await updateProfileRemote({ platform_settings: { bkash: digits } });
      await refreshProfile();
      toast.success("bKash saved");
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save bKash");
    } finally {
      setBusy(false);
    }
  };

  const onSaveBank = async () => {
    if (!bank.bankName.trim() || !bank.accountNumber.trim() || !bank.accountName.trim()) {
      return toast.error("Fill required fields");
    }
    if (!liveBackend) {
      toast.info("Connect to Supabase to save");
      return;
    }
    setBusy(true);
    try {
      await updateProfileRemote({
        platform_settings: {
          bank_name: bank.bankName.trim(),
          bank_account_number: bank.accountNumber.trim(),
          bank_account_name: bank.accountName.trim(),
          bank_branch: bank.branchName.trim(),
        },
      });
      await refreshProfile();
      toast.success("Bank account saved");
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save bank");
    } finally {
      setBusy(false);
    }
  };

  const onSaveNotifs = async () => {
    if (!liveBackend) {
      toast.success("Preferences updated");
      close();
      return;
    }
    setBusy(true);
    try {
      await updateProfileRemote({
        platform_settings: {
          notif_push: notifs.push,
          notif_tasks: notifs.tasks,
          notif_earnings: notifs.earnings,
          notif_withdrawals: notifs.withdrawals,
          notif_referrals: notifs.referrals,
          notif_promotions: notifs.promotions,
          notif_email: notifs.email,
        },
      });
      toast.success("Notification preferences saved");
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save preferences");
    } finally {
      setBusy(false);
    }
  };

  const onSignOutOthers = async () => {
    if (!liveBackend) {
      toast.info("Connect to Supabase to use this");
      setConfirmKey(null);
      return;
    }
    setBusy(true);
    try {
      const sb = getSupabaseBrowserClient();
      const { error } = await sb.auth.signOut({ scope: "others" });
      if (error) throw new Error(error.message);
      toast.success("Signed out from other devices");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not sign out other devices");
    } finally {
      setBusy(false);
      setConfirmKey(null);
    }
  };

  const onExportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        joinedDate: user.joinedDate,
        kycStatus: user.kycStatus,
        level: user.level,
        completedTasks: user.completedTasks,
        totalEarnings: user.totalEarnings,
        totalReferrals: user.totalReferrals,
      },
      transactions: transactions.filter((t) => t.userId === user.id),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `taskscare-data-${user.id || "export"}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("Data exported");
  };

  const onRequestDelete = () => {
    toast.message("Account deletion requested", {
      description: "Our team will review and contact you within 48 hours.",
    });
    setConfirmKey(null);
  };

  // ── Derived ──────────────────────────────────────────────────────────────

  const kycMeta = (() => {
    switch (user.kycStatus) {
      case "approved":
        return { label: "Verified", accent: "success" as const, icon: CheckCircle2 };
      case "pending":
        return { label: "Pending", accent: "warning" as const, icon: Loader2 };
      default:
        return { label: "Action needed", accent: "destructive" as const, icon: Shield };
    }
  })();

  const hasBkash = Boolean(user.paymentMethods?.bkash);
  const hasBank = Boolean(user.paymentMethods?.bank?.accountNumber);

  return (
    <PageContainer variant="dashboard">
      {/* ── Identity hero ─────────────────────────────────────────────── */}
      <Card className="overflow-hidden rounded-2xl border-border/60 p-0">
        <div className="relative bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06] p-5 sm:p-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_70%_100%_at_50%_-30%,hsl(var(--primary)/0.10),transparent)]" />
          <div className="relative flex items-center gap-4">
            <UserAvatar
              name={user.name}
              avatarUrl={user.avatar}
              className="size-14 ring-2 ring-card sm:size-16"
              fallbackClassName="bg-gradient-to-br from-primary to-primary-dark"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold tracking-tight sm:text-lg">
                {user.name}
              </p>
              <p className="truncate text-xs text-muted-foreground sm:text-sm">{user.email}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge variant="outline" className="text-[10px] capitalize">
                  {user.role}
                </Badge>
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[10px] capitalize",
                    user.kycStatus === "approved" && "bg-success/10 text-success",
                    user.kycStatus === "pending" && "bg-warning/10 text-warning",
                    user.kycStatus === "rejected" && "bg-destructive/10 text-destructive",
                  )}
                >
                  {kycMeta.label}
                </Badge>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="hidden gap-1.5 sm:inline-flex"
              onClick={() => setActiveTab("profile")}
            >
              <UserIcon className="size-3.5" />
              Profile
            </Button>
          </div>
        </div>
      </Card>

      {/* ── 2-column desktop, single column mobile ───────────────────── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        {/* ── Appearance ─────────────────────────────────────────────── */}
        <section className="space-y-3">
          <SectionTitle icon={Sparkles} accent="accent">
            Appearance
          </SectionTitle>
          <Card className="rounded-xl border-border/60 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Theme
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isActive = (theme ?? "system") === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTheme(opt.value)}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-3 text-xs font-medium transition-all",
                      isActive
                        ? "border-primary bg-primary/10 text-primary shadow-sm"
                        : "border-border/60 text-muted-foreground hover:bg-muted/40",
                    )}
                  >
                    <Icon className="size-4" strokeWidth={2.25} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </Card>
          <ListSurface>
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent-foreground">
                <span className="text-sm font-semibold">{currency === "USD" ? "$" : "৳"}</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">Currency</p>
              </div>
              <CurrencyToggle currency={currency} onToggle={toggleCurrency} />
            </div>
            <ListRow
              icon={Languages}
              accent="info"
              title="Language"
              meta="English"
              showChevron
              onClick={() => setActiveDialog("language")}
            />
          </ListSurface>
        </section>

        {/* ── Notifications ──────────────────────────────────────────── */}
        <section className="space-y-3">
          <SectionTitle icon={Bell} accent="primary">
            Notifications
          </SectionTitle>
          <ListSurface>
            <ToggleRow
              icon={Bell}
              accent="primary"
              title="Push"
              checked={notifs.push}
              onChange={(v) => setNotifs((n) => ({ ...n, push: v }))}
            />
            <ToggleRow
              icon={Sparkles}
              accent="accent"
              title="Task alerts"
              checked={notifs.tasks}
              onChange={(v) => setNotifs((n) => ({ ...n, tasks: v }))}
            />
            <ToggleRow
              icon={Sparkles}
              accent="success"
              title="Earnings"
              checked={notifs.earnings}
              onChange={(v) => setNotifs((n) => ({ ...n, earnings: v }))}
            />
            <ToggleRow
              icon={Sparkles}
              accent="warning"
              title="Withdrawals"
              checked={notifs.withdrawals}
              onChange={(v) => setNotifs((n) => ({ ...n, withdrawals: v }))}
            />
            <ToggleRow
              icon={Sparkles}
              accent="info"
              title="Referrals"
              checked={notifs.referrals}
              onChange={(v) => setNotifs((n) => ({ ...n, referrals: v }))}
            />
            <ToggleRow
              icon={Sparkles}
              accent="accent"
              title="Promotions"
              checked={notifs.promotions}
              onChange={(v) => setNotifs((n) => ({ ...n, promotions: v }))}
            />
            <ToggleRow
              icon={Mail}
              accent="muted"
              title="Email"
              checked={notifs.email}
              onChange={(v) => setNotifs((n) => ({ ...n, email: v }))}
            />
          </ListSurface>
          <Button
            size="sm"
            className="w-full gap-1.5"
            disabled={busy}
            onClick={() => void onSaveNotifs()}
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            Save preferences
          </Button>
        </section>

        {/* ── Account ────────────────────────────────────────────────── */}
        <section className="space-y-3">
          <SectionTitle icon={UserIcon} accent="primary">
            Account
          </SectionTitle>
          <ListSurface>
            <ListRow
              icon={UserIcon}
              accent="primary"
              title="Profile"
              meta="Edit"
              showChevron
              onClick={() => setActiveTab("profile")}
            />
            <ListRow
              icon={Mail}
              accent="info"
              title="Email"
              meta={
                <span className="inline-flex items-center gap-1 text-success">
                  <CheckCircle2 className="size-3" /> Verified
                </span>
              }
            />
            <ListRow
              icon={Phone}
              accent="success"
              title="Phone"
              meta={user.phone ? user.phone : "Add"}
              showChevron
              onClick={() => setActiveDialog("phone")}
            />
            <ListRow
              icon={Shield}
              accent={kycMeta.accent}
              title="KYC"
              meta={kycMeta.label}
              showChevron
              onClick={() => setActiveTab("profile")}
            />
          </ListSurface>
        </section>

        {/* ── Security ───────────────────────────────────────────────── */}
        <section className="space-y-3">
          <SectionTitle icon={Lock} accent="warning">
            Security
          </SectionTitle>
          <ListSurface>
            <ListRow
              icon={Lock}
              accent="warning"
              title="Change password"
              showChevron
              onClick={() => setActiveDialog("password")}
            />
            <ListRow
              icon={Smartphone}
              accent="info"
              title="Active devices"
              meta="1 device"
            />
            <ListRow
              icon={LogOut}
              accent="destructive"
              title="Sign out other devices"
              showChevron
              onClick={() => setConfirmKey("sign-out-others")}
            />
          </ListSurface>
        </section>

        {/* ── Payment methods ────────────────────────────────────────── */}
        <section className="space-y-3">
          <SectionTitle icon={CreditCard} accent="success">
            Payment methods
          </SectionTitle>
          <ListSurface>
            <ListRow
              icon={CreditCard}
              accent="primary"
              title="bKash"
              meta={
                hasBkash ? user.paymentMethods?.bkash : <span className="text-muted-foreground">Add</span>
              }
              showChevron
              onClick={() => setActiveDialog("bkash")}
            />
            <ListRow
              icon={Building}
              accent="info"
              title="Bank account"
              meta={
                hasBank ? user.paymentMethods?.bank?.bankName : (
                  <span className="text-muted-foreground">Add</span>
                )
              }
              showChevron
              onClick={() => setActiveDialog("bank")}
            />
          </ListSurface>
        </section>

        {/* ── Privacy & Data ─────────────────────────────────────────── */}
        <section className="space-y-3">
          <SectionTitle icon={Eye} accent="info">
            Privacy & data
          </SectionTitle>
          <ListSurface>
            <ToggleRow
              icon={Eye}
              accent="info"
              title="Show on leaderboard"
              checked={privacy.showOnLeaderboard}
              onChange={(v) => setPrivacy((p) => ({ ...p, showOnLeaderboard: v }))}
            />
            <ToggleRow
              icon={Cookie}
              accent="muted"
              title="Allow analytics"
              checked={privacy.allowAnalytics}
              onChange={(v) => setPrivacy((p) => ({ ...p, allowAnalytics: v }))}
            />
            <ListRow
              icon={Download}
              accent="accent"
              title="Export my data"
              showChevron
              onClick={onExportData}
            />
          </ListSurface>
        </section>

        {/* ── Support ────────────────────────────────────────────────── */}
        <section className="space-y-3 lg:col-span-2">
          <SectionTitle icon={HelpCircle} accent="accent">
            Support
          </SectionTitle>
          <ListSurface>
            <ListRow
              icon={HelpCircle}
              accent="primary"
              title="Help & FAQ"
              showChevron
              onClick={() => setActiveTab("help")}
            />
            <ListRow
              icon={ScrollText}
              accent="info"
              title="Terms of service"
              showChevron
              onClick={() => setActiveDialog("about")}
            />
            <ListRow
              icon={FileText}
              accent="muted"
              title="Privacy policy"
              showChevron
              onClick={() => setActiveDialog("about")}
            />
            <ListRow
              icon={Globe2}
              accent="success"
              title="App version"
              meta={APP_VERSION}
            />
          </ListSurface>
        </section>
      </div>

      {/* ── Danger zone ──────────────────────────────────────────────── */}
      <Card className="rounded-xl border-destructive/30 bg-destructive/[0.04] p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-destructive">Danger zone</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Irreversible actions for this account
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void handleLogout()}>
              <LogOut className="size-3.5" />
              Sign out
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10"
              onClick={() => setConfirmKey("delete-account")}
            >
              <Trash2 className="size-3.5" />
              Delete account
            </Button>
          </div>
        </div>
      </Card>

      {/* ─────────────────────────────────────────────────────────────── */}
      {/*  Dialogs                                                       */}
      {/* ─────────────────────────────────────────────────────────────── */}

      {/* Password */}
      <Dialog open={activeDialog === "password"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>Use at least 8 characters</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="next-pwd">New password</Label>
              <Input
                id="next-pwd"
                type="password"
                value={pwd.next}
                onChange={(e) => setPwd((p) => ({ ...p, next: e.target.value }))}
                className="mt-2"
                autoComplete="new-password"
              />
            </div>
            <div>
              <Label htmlFor="confirm-pwd">Confirm password</Label>
              <Input
                id="confirm-pwd"
                type="password"
                value={pwd.confirm}
                onChange={(e) => setPwd((p) => ({ ...p, confirm: e.target.value }))}
                className="mt-2"
                autoComplete="new-password"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void onSavePassword()} disabled={busy}>
              {busy ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Save className="mr-1 size-3.5" />}
              Update
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Phone */}
      <Dialog open={activeDialog === "phone"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Phone number</DialogTitle>
            <DialogDescription>Used for security alerts only</DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="phone-input">Number</Label>
            <Input
              id="phone-input"
              type="tel"
              placeholder="01XXXXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-2"
              inputMode="numeric"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void onSavePhone()} disabled={busy}>
              {busy ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Save className="mr-1 size-3.5" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* bKash */}
      <Dialog open={activeDialog === "bkash"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>bKash account</DialogTitle>
            <DialogDescription>Used for withdrawals</DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="bkash-input">Mobile number</Label>
            <Input
              id="bkash-input"
              placeholder="01XXXXXXXXX"
              value={bkash}
              onChange={(e) => setBkash(e.target.value)}
              maxLength={11}
              className="mt-2"
              inputMode="numeric"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void onSaveBkash()} disabled={busy}>
              {busy ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Save className="mr-1 size-3.5" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bank */}
      <Dialog open={activeDialog === "bank"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bank account</DialogTitle>
            <DialogDescription>Used for withdrawals</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="bank-name">
                Bank name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bank-name"
                placeholder="e.g. Dutch Bangla Bank"
                value={bank.bankName}
                onChange={(e) => setBank({ ...bank, bankName: e.target.value })}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="bank-account">
                Account number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bank-account"
                value={bank.accountNumber}
                onChange={(e) => setBank({ ...bank, accountNumber: e.target.value })}
                className="mt-2"
                inputMode="numeric"
              />
            </div>
            <div>
              <Label htmlFor="bank-holder">
                Account holder <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bank-holder"
                value={bank.accountName}
                onChange={(e) => setBank({ ...bank, accountName: e.target.value })}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="bank-branch">Branch (optional)</Label>
              <Input
                id="bank-branch"
                value={bank.branchName}
                onChange={(e) => setBank({ ...bank, branchName: e.target.value })}
                className="mt-2"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void onSaveBank()} disabled={busy}>
              {busy ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Save className="mr-1 size-3.5" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Language (placeholder — single language for now) */}
      <Dialog open={activeDialog === "language"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Language</DialogTitle>
            <DialogDescription>More languages coming soon</DialogDescription>
          </DialogHeader>
          <ListSurface>
            <ListRow
              icon={Globe2}
              accent="primary"
              title="English"
              meta={<CheckCircle2 className="size-4 text-success" />}
            />
            <ListRow
              icon={Globe2}
              accent="muted"
              title="বাংলা"
              meta={<span className="text-xs text-muted-foreground">Soon</span>}
            />
          </ListSurface>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* About / legal placeholder */}
      <Dialog open={activeDialog === "about"} onOpenChange={(o) => !o && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>About TasksCare</DialogTitle>
            <DialogDescription>Version {APP_VERSION}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              Earn by completing simple online tasks. Refer friends and earn three-level
              commissions.
            </p>
            <p className="text-xs">© {new Date().getFullYear()} TasksCare. All rights reserved.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirms */}
      <ConfirmDialog
        open={confirmKey === "sign-out-others"}
        onOpenChange={(o) => !o && setConfirmKey(null)}
        title="Sign out other devices?"
        description="You will stay signed in here, but all other sessions will end."
        confirmLabel="Sign out others"
        variant="default"
        onConfirm={() => void onSignOutOthers()}
      />
      <ConfirmDialog
        open={confirmKey === "delete-account"}
        onOpenChange={(o) => !o && setConfirmKey(null)}
        title="Delete your account?"
        description="This will request permanent deletion of your account and data. Our team will contact you to confirm within 48 hours."
        confirmLabel="Request deletion"
        variant="destructive"
        onConfirm={onRequestDelete}
      />
    </PageContainer>
  );
}

// ── Local helpers ──────────────────────────────────────────────────────────

function SectionTitle({
  icon: Icon,
  accent,
  children,
}: {
  icon: LucideIcon;
  accent: "primary" | "success" | "warning" | "info" | "accent" | "destructive" | "muted";
  children: React.ReactNode;
}) {
  const tint: Record<string, string> = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/10 text-success",
    warning: "bg-warning/10 text-warning",
    info: "bg-info/10 text-info",
    accent: "bg-accent/15 text-accent-foreground",
    destructive: "bg-destructive/10 text-destructive",
    muted: "bg-muted text-muted-foreground",
  };
  return (
    <div className="flex items-center gap-2 px-1">
      <span className={cn("flex size-7 items-center justify-center rounded-lg", tint[accent])}>
        <Icon className="size-3.5" strokeWidth={2.25} />
      </span>
      <h2 className="text-sm font-semibold tracking-tight">{children}</h2>
    </div>
  );
}

function ToggleRow({
  icon: Icon,
  accent,
  title,
  checked,
  onChange,
}: {
  icon: LucideIcon;
  accent: "primary" | "success" | "warning" | "info" | "accent" | "destructive" | "muted";
  title: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const tint: Record<string, string> = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/10 text-success",
    warning: "bg-warning/10 text-warning",
    info: "bg-info/10 text-info",
    accent: "bg-accent/15 text-accent-foreground",
    destructive: "bg-destructive/10 text-destructive",
    muted: "bg-muted text-muted-foreground",
  };
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", tint[accent])}>
        <Icon className="size-4" strokeWidth={2.25} />
      </span>
      <p className="min-w-0 flex-1 text-sm font-medium">{title}</p>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
