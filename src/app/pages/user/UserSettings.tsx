import { useEffect, useState } from "react";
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
import { PaymentMethodIcon } from "../../components/PaymentMethodIcon";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import { useSupabaseRemoteData } from "@/lib/supabase/config";
import {
  listMySessionsRemote,
  requestAccountDeletionRemote,
  revokeMySessionRemote,
  type SessionRow,
  updateProfileRemote,
} from "@/lib/api/mutationApi";
import {
  PAYMENT_METHODS,
  validateAccountForMethod,
  resolvePaymentMethod,
  type PaymentMethodId,
} from "@/lib/paymentMethods";

const APP_VERSION = "1.0.0";

type ThemeMode = "light" | "dark" | "system";

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string; icon: LucideIcon }> = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Auto", icon: Monitor },
];

type DialogKey =
  | "password"
  | "phone"
  | "language"
  | "about"
  | "sessions"
  | { kind: "method"; id: PaymentMethodId }
  | null;

/** Cheap user-agent classifier — good enough for "Chrome on Windows" labels. */
function describeUserAgent(ua: string | null | undefined): { device: string; browser: string } {
  if (!ua) return { device: "Unknown device", browser: "Unknown browser" };
  let device = "Computer";
  if (/iPhone/i.test(ua)) device = "iPhone";
  else if (/iPad/i.test(ua)) device = "iPad";
  else if (/Android/i.test(ua)) device = "Android";
  else if (/Mac OS X/i.test(ua) || /Macintosh/i.test(ua)) device = "Mac";
  else if (/Windows/i.test(ua)) device = "Windows";
  else if (/Linux/i.test(ua)) device = "Linux";
  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua)) browser = "Safari";
  return { device, browser };
}

/**
 * Decode the `session_id` claim from the user's current access JWT so we can
 * mark the matching row in list_my_sessions() as "this device".
 */
function decodeCurrentSessionId(accessToken: string | undefined | null): string | null {
  if (!accessToken) return null;
  try {
    const payload = accessToken.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    const data = JSON.parse(json) as { session_id?: string };
    return data.session_id ?? null;
  } catch {
    return null;
  }
}

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const diffSec = Math.max(0, (Date.now() - t) / 1000);
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.round(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.round(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 7) return `${Math.round(diffSec / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function UserSettings() {
  const { user, currency, toggleCurrency, handleLogout, refreshProfile, transactions, setActiveTab } =
    useApp();
  const { theme, setTheme } = useTheme();

  const [activeDialog, setActiveDialog] = useState<DialogKey>(null);
  const [confirmKey, setConfirmKey] = useState<"sign-out-others" | "delete-account" | null>(null);
  // Shared flag for the one-at-a-time dialog actions (password/phone/method/sessions).
  const [busy, setBusy] = useState(false);
  // The notifications and privacy "Save" buttons sit on the page together, so they
  // each get their own flag — saving one must not disable/spin the other.
  const [notifsBusy, setNotifsBusy] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);

  // Account editable fields
  const [phone, setPhone] = useState(user.phone ?? "");
  useEffect(() => setPhone(user.phone ?? ""), [user.phone]);

  // Security — password change
  const [pwd, setPwd] = useState({ next: "", confirm: "" });

  // ── Payment method dialog state ──
  // Single dialog drives all 7 methods. The active method id picks which
  // form fields to render and how to validate.
  const [methodForm, setMethodForm] = useState<{
    value: string; // for mobile-wallet / crypto: single field (phone or address)
    accountError: string;
    bankName: string;
    bankAccountNumber: string;
    bankAccountHolder: string;
    bankBranch: string;
  }>({
    value: "",
    accountError: "",
    bankName: "",
    bankAccountNumber: "",
    bankAccountHolder: "",
    bankBranch: "",
  });

  const openMethodDialog = (id: PaymentMethodId) => {
    const pm = user.paymentMethods;
    setMethodForm({
      value:
        id === "bkash"
          ? pm?.bkash ?? ""
          : id === "nagad"
            ? pm?.nagad ?? ""
            : id === "rocket"
              ? pm?.rocket ?? ""
              : id === "upay"
                ? pm?.upay ?? ""
                : id === "usdt_trc20"
                  ? pm?.usdt_trc20 ?? ""
                  : id === "usdt_erc20"
                    ? pm?.usdt_erc20 ?? ""
                    : "",
      accountError: "",
      bankName: pm?.bank?.bankName ?? "",
      bankAccountNumber: pm?.bank?.accountNumber ?? "",
      bankAccountHolder: pm?.bank?.accountName ?? "",
      bankBranch: pm?.bank?.branchName ?? "",
    });
    setActiveDialog({ kind: "method", id });
  };

  // ── Notification prefs (load from server, save back) ──
  const [notifs, setNotifs] = useState({
    push: user.notificationPrefs?.push ?? true,
    tasks: user.notificationPrefs?.tasks ?? true,
    earnings: user.notificationPrefs?.earnings ?? true,
    withdrawals: user.notificationPrefs?.withdrawals ?? true,
    referrals: user.notificationPrefs?.referrals ?? true,
    promotions: user.notificationPrefs?.promotions ?? false,
    email: user.notificationPrefs?.email ?? false,
  });
  useEffect(() => {
    if (!user.notificationPrefs) return;
    setNotifs({
      push: user.notificationPrefs.push ?? true,
      tasks: user.notificationPrefs.tasks ?? true,
      earnings: user.notificationPrefs.earnings ?? true,
      withdrawals: user.notificationPrefs.withdrawals ?? true,
      referrals: user.notificationPrefs.referrals ?? true,
      promotions: user.notificationPrefs.promotions ?? false,
      email: user.notificationPrefs.email ?? false,
    });
  }, [user.notificationPrefs]);

  // ── Privacy prefs (load from server, save back) ──
  const [privacy, setPrivacy] = useState({
    showOnLeaderboard: user.privacyPrefs?.showOnLeaderboard ?? true,
    allowAnalytics: user.privacyPrefs?.allowAnalytics ?? true,
  });
  useEffect(() => {
    if (!user.privacyPrefs) return;
    setPrivacy({
      showOnLeaderboard: user.privacyPrefs.showOnLeaderboard ?? true,
      allowAnalytics: user.privacyPrefs.allowAnalytics ?? true,
    });
  }, [user.privacyPrefs]);

  const liveBackend = useSupabaseRemoteData;
  const close = () => setActiveDialog(null);

  // ── Email verification (read from auth.user.email_confirmed_at) ──
  const [emailVerified, setEmailVerified] = useState<boolean | null>(null);
  useEffect(() => {
    if (!liveBackend) return;
    const sb = getSupabaseBrowserClient();
    void sb.auth.getUser().then(({ data }) => {
      const confirmed = Boolean(data.user?.email_confirmed_at || data.user?.confirmed_at);
      setEmailVerified(confirmed);
    });
  }, [liveBackend]);

  // ── Active sessions ──
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  const refreshSessions = async () => {
    if (!liveBackend) return;
    setSessionsLoading(true);
    try {
      const sb = getSupabaseBrowserClient();
      const { data: session } = await sb.auth.getSession();
      setCurrentSessionId(decodeCurrentSessionId(session.session?.access_token));
      const rows = await listMySessionsRemote();
      setSessions(rows);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not load sessions");
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    if (activeDialog === "sessions") void refreshSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDialog]);

  const onRevokeSession = async (id: string) => {
    if (!liveBackend) return;
    setBusy(true);
    try {
      await revokeMySessionRemote(id);
      toast.success("Session revoked");
      // If the user revoked their own current session, sign them out fully.
      if (id === currentSessionId) {
        const sb = getSupabaseBrowserClient();
        await sb.auth.signOut();
        return;
      }
      await refreshSessions();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not revoke session");
    } finally {
      setBusy(false);
    }
  };

  // ── Account deletion ──
  const [deletionReason, setDeletionReason] = useState("");
  const [deletionBusy, setDeletionBusy] = useState(false);

  const onConfirmDelete = async () => {
    if (!liveBackend) {
      toast.info("Connect to Supabase to use this");
      setConfirmKey(null);
      return;
    }
    setDeletionBusy(true);
    try {
      await requestAccountDeletionRemote(deletionReason);
      toast.success("Account deletion requested. You will be signed out now.", {
        description: "Our team will review your request within 48 hours.",
      });
      const sb = getSupabaseBrowserClient();
      await sb.auth.signOut();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not request deletion");
      setDeletionBusy(false);
    } finally {
      setConfirmKey(null);
    }
  };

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
    const phoneTrim = phone.trim();
    if (phoneTrim && !/^[+\d][\d\s()-]{5,}$/.test(phoneTrim)) {
      toast.error("Please enter a valid phone number.");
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

  const onSaveMethod = async (methodId: PaymentMethodId) => {
    if (!liveBackend) {
      toast.info("Connect to Supabase to save");
      return;
    }
    const meta = resolvePaymentMethod(methodId)!;

    setBusy(true);
    try {
      if (meta.kind === "bank") {
        if (!methodForm.bankName.trim() || !methodForm.bankAccountNumber.trim() || !methodForm.bankAccountHolder.trim()) {
          toast.error("Bank name, account number and holder are required");
          setBusy(false);
          return;
        }
        await updateProfileRemote({
          platform_settings: {
            payment_bank_name: methodForm.bankName.trim(),
            payment_bank_account_number: methodForm.bankAccountNumber.trim(),
            payment_bank_account_name: methodForm.bankAccountHolder.trim(),
            payment_bank_branch: methodForm.bankBranch.trim() || null,
          },
        });
      } else {
        const trimmed = methodForm.value.trim();
        const err = validateAccountForMethod(trimmed, methodId);
        if (err) {
          setMethodForm((prev) => ({ ...prev, accountError: err }));
          setBusy(false);
          return;
        }
        const settingsKey = `payment_${methodId}`;
        await updateProfileRemote({ platform_settings: { [settingsKey]: trimmed } });
      }
      await refreshProfile();
      toast.success(`${meta.label} saved`);
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save method");
    } finally {
      setBusy(false);
    }
  };

  const onRemoveMethod = async (methodId: PaymentMethodId) => {
    if (!liveBackend) return;
    const meta = resolvePaymentMethod(methodId)!;
    setBusy(true);
    try {
      const patch: Record<string, null> =
        meta.kind === "bank"
          ? {
              payment_bank_name: null,
              payment_bank_account_number: null,
              payment_bank_account_name: null,
              payment_bank_branch: null,
            }
          : { [`payment_${methodId}`]: null };
      await updateProfileRemote({ platform_settings: patch });
      await refreshProfile();
      toast.success(`${meta.label} removed`);
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not remove method");
    } finally {
      setBusy(false);
    }
  };

  const onSaveNotifs = async () => {
    if (!liveBackend) {
      toast.error("Backend is not connected — preferences can't be saved right now.");
      return;
    }
    setNotifsBusy(true);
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
      await refreshProfile();
      toast.success("Notification preferences saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save preferences");
    } finally {
      setNotifsBusy(false);
    }
  };

  const onSavePrivacy = async () => {
    if (!liveBackend) {
      toast.error("Backend is not connected — preferences can't be saved right now.");
      return;
    }
    setPrivacyBusy(true);
    try {
      await updateProfileRemote({
        platform_settings: {
          privacy_leaderboard: privacy.showOnLeaderboard,
          privacy_analytics: privacy.allowAnalytics,
        },
      });
      await refreshProfile();
      toast.success("Privacy preferences saved");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save preferences");
    } finally {
      setPrivacyBusy(false);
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

  const methodValue = (id: PaymentMethodId): string | undefined => {
    const pm = user.paymentMethods;
    if (!pm) return undefined;
    if (id === "bank") return pm.bank?.bankName;
    if (id === "bkash") return pm.bkash;
    if (id === "nagad") return pm.nagad;
    if (id === "rocket") return pm.rocket;
    if (id === "upay") return pm.upay;
    if (id === "usdt_trc20") return pm.usdt_trc20;
    if (id === "usdt_erc20") return pm.usdt_erc20;
    return undefined;
  };

  const activeMethodId = activeDialog && typeof activeDialog === "object" ? activeDialog.id : null;
  const activeMethodMeta = activeMethodId ? resolvePaymentMethod(activeMethodId) : null;

  return (
    <PageContainer variant="dashboard">
      {/* ── Identity hero ─────────────────────────────────────────────── */}
      <Card className="overflow-hidden rounded-2xl border-border/60 p-0">
        <div className="relative bg-gradient-to-br from-primary/[0.10] via-card to-secondary/[0.06] p-5 sm:p-6">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_70%_100%_at_50%_-30%,color-mix(in_srgb,var(--primary)_10%,transparent),transparent)]" />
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
                <Badge
                  variant="outline"
                  className={cn(
                    "text-[11px] capitalize",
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
                    aria-pressed={isActive}
                    onClick={() => setTheme(opt.value)}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-3 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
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
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent-text">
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
            disabled={notifsBusy}
            onClick={() => void onSaveNotifs()}
          >
            {notifsBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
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
                emailVerified === null ? (
                  <span className="text-xs text-muted-foreground">…</span>
                ) : emailVerified ? (
                  <span className="inline-flex items-center gap-1 text-success">
                    <CheckCircle2 className="size-3" /> Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-warning">
                    <Loader2 className="size-3" /> Unverified
                  </span>
                )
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
              meta={
                <span className="text-xs text-muted-foreground">
                  {sessions.length > 0 ? `${sessions.length} session${sessions.length === 1 ? "" : "s"}` : "View"}
                </span>
              }
              showChevron
              onClick={() => setActiveDialog("sessions")}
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

        {/* ── Payment methods (all 7) ────────────────────────────────── */}
        <section className="space-y-3 lg:col-span-2">
          <SectionTitle icon={CreditCard} accent="success">
            Payment methods
          </SectionTitle>
          <p className="px-1 text-xs text-muted-foreground">
            Add the accounts you want withdrawals sent to. Each one is saved separately and used by
            the Withdraw page.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {PAYMENT_METHODS.map((m) => {
              const saved = methodValue(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => openMethodDialog(m.id)}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl border p-3 text-left transition-all hover:border-primary/40 hover:bg-primary/[0.03]",
                    saved ? "border-success/30 bg-success/[0.04]" : "border-border/60",
                  )}
                >
                  <PaymentMethodIcon method={m} className="size-10" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.label}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {saved ? saved : <span className="text-muted-foreground/70">Add</span>}
                    </p>
                  </div>
                  {saved && <CheckCircle2 className="size-4 shrink-0 text-success" />}
                </button>
              );
            })}
          </div>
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
          <Button
            size="sm"
            variant="outline"
            className="w-full gap-1.5"
            disabled={privacyBusy}
            onClick={() => void onSavePrivacy()}
          >
            {privacyBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
            Save preferences
          </Button>
        </section>

        {/* ── Support ────────────────────────────────────────────────── */}
        <section className="space-y-3">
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
              onClick={() => window.open("/terms", "_blank", "noopener,noreferrer")}
            />
            <ListRow
              icon={FileText}
              accent="muted"
              title="Privacy policy"
              showChevron
              onClick={() => window.open("/privacy", "_blank", "noopener,noreferrer")}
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

      {/* ── Adaptive payment-method dialog ── */}
      <Dialog
        open={activeDialog !== null && typeof activeDialog === "object"}
        onOpenChange={(o) => !o && close()}
      >
        <DialogContent className="sm:max-w-md">
          {activeMethodMeta && activeMethodId && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2.5">
                  <PaymentMethodIcon method={activeMethodMeta} className="size-9" />
                  {activeMethodMeta.label}
                </DialogTitle>
                <DialogDescription>
                  Used by the Withdraw page when this method is selected.
                </DialogDescription>
              </DialogHeader>

              {activeMethodMeta.kind === "bank" ? (
                <div className="space-y-3">
                  <div>
                    <Label htmlFor="bank-name">
                      Bank name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="bank-name"
                      placeholder="e.g. Dutch Bangla Bank"
                      value={methodForm.bankName}
                      onChange={(e) => setMethodForm({ ...methodForm, bankName: e.target.value })}
                      className="mt-2"
                    />
                  </div>
                  <div>
                    <Label htmlFor="bank-account">
                      Account number <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="bank-account"
                      value={methodForm.bankAccountNumber}
                      onChange={(e) =>
                        setMethodForm({ ...methodForm, bankAccountNumber: e.target.value })
                      }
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
                      value={methodForm.bankAccountHolder}
                      onChange={(e) =>
                        setMethodForm({ ...methodForm, bankAccountHolder: e.target.value })
                      }
                      className="mt-2"
                    />
                  </div>
                  <div>
                    <Label htmlFor="bank-branch">Branch (optional)</Label>
                    <Input
                      id="bank-branch"
                      value={methodForm.bankBranch}
                      onChange={(e) =>
                        setMethodForm({ ...methodForm, bankBranch: e.target.value })
                      }
                      className="mt-2"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <Label htmlFor="method-value">{activeMethodMeta.accountLabel}</Label>
                  <Input
                    id="method-value"
                    placeholder={activeMethodMeta.accountPlaceholder}
                    value={methodForm.value}
                    onChange={(e) =>
                      setMethodForm({ ...methodForm, value: e.target.value, accountError: "" })
                    }
                    className={cn(
                      "mt-2",
                      activeMethodMeta.kind === "crypto" && "font-mono text-xs",
                      methodForm.accountError && "border-destructive",
                    )}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    inputMode={activeMethodMeta.kind === "crypto" ? "text" : "tel"}
                  />
                  {methodForm.accountError && (
                    <p className="mt-1 text-xs text-destructive">{methodForm.accountError}</p>
                  )}
                  {activeMethodMeta.kind === "crypto" && (
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      Make sure the address is on the {activeMethodMeta.badge} network — funds sent on the
                      wrong network can&apos;t be recovered.
                    </p>
                  )}
                </div>
              )}

              <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                <div>
                  {methodValue(activeMethodId) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1.5 text-destructive hover:bg-destructive/10"
                      disabled={busy}
                      onClick={() => void onRemoveMethod(activeMethodId)}
                    >
                      <Trash2 className="size-3.5" /> Remove
                    </Button>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={close} disabled={busy}>
                    Cancel
                  </Button>
                  <Button onClick={() => void onSaveMethod(activeMethodId)} disabled={busy}>
                    {busy ? (
                      <Loader2 className="mr-1 size-3.5 animate-spin" />
                    ) : (
                      <Save className="mr-1 size-3.5" />
                    )}
                    Save
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Active sessions */}
      <Dialog open={activeDialog === "sessions"} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Active sessions</DialogTitle>
            <DialogDescription>
              These are the devices currently signed into your account. Revoke any session you don&apos;t recognise.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {sessionsLoading && sessions.length === 0 ? (
              <div className="flex justify-center py-8 text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No active sessions.</p>
            ) : (
              sessions.map((s) => {
                const { device, browser } = describeUserAgent(s.userAgent);
                const isCurrent = s.id === currentSessionId;
                return (
                  <div
                    key={s.id}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-3",
                      isCurrent ? "border-success/40 bg-success/[0.04]" : "border-border/60",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-lg",
                        isCurrent ? "bg-success/15 text-success" : "bg-muted text-muted-foreground",
                      )}
                    >
                      <Smartphone className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {browser} on {device}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {s.ip ? `${s.ip.replace(/\/\d+$/, "")} · ` : ""}
                        Active {relativeTime(s.refreshedAt ?? s.createdAt)}
                      </p>
                    </div>
                    {isCurrent ? (
                      <Badge variant="outline" className="bg-success/10 text-[11px] text-success">
                        This device
                      </Badge>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:bg-destructive/10"
                        disabled={busy}
                        onClick={() => void onRevokeSession(s.id)}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                );
              })
            )}
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refreshSessions()}
              disabled={sessionsLoading}
            >
              {sessionsLoading ? <Loader2 className="size-3.5 animate-spin" /> : "Refresh"}
            </Button>
            <Button variant="outline" onClick={close}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Language */}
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
      {/* Account deletion */}
      <Dialog
        open={confirmKey === "delete-account"}
        onOpenChange={(o) => {
          if (!o && !deletionBusy) {
            setConfirmKey(null);
            setDeletionReason("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-destructive">Delete your account?</DialogTitle>
            <DialogDescription>
              Your account will be suspended immediately and queued for permanent deletion. An admin
              will reconcile any outstanding balance before processing. This action is irreversible
              once approved.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="del-reason">Reason (optional)</Label>
            <Input
              id="del-reason"
              placeholder="Help us improve — why are you leaving?"
              value={deletionReason}
              onChange={(e) => setDeletionReason(e.target.value)}
              className="mt-2"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setConfirmKey(null);
                setDeletionReason("");
              }}
              disabled={deletionBusy}
            >
              Keep account
            </Button>
            <Button
              variant="destructive"
              onClick={() => void onConfirmDelete()}
              disabled={deletionBusy}
            >
              {deletionBusy ? (
                <Loader2 className="mr-1 size-3.5 animate-spin" />
              ) : (
                <Trash2 className="mr-1 size-3.5" />
              )}
              Request deletion
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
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
    accent: "bg-accent/15 text-accent-text",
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
    accent: "bg-accent/15 text-accent-text",
    destructive: "bg-destructive/10 text-destructive",
    muted: "bg-muted text-muted-foreground",
  };
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", tint[accent])}>
        <Icon className="size-4" strokeWidth={2.25} />
      </span>
      <p className="min-w-0 flex-1 text-sm font-medium">{title}</p>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={title} />
    </div>
  );
}
