import { useRef, useState } from "react";
import {
  User,
  Calendar,
  Shield,
  LogOut,
  ChevronRight,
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
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import { useSupabaseRemoteData } from "@/lib/supabase/config";
import { getSupabaseBrowserClient } from "@/lib/api/supabaseClient";
import {
  removeAvatarRemote,
  updateProfileRemote,
  uploadAvatarAndUpdateProfile,
} from "@/lib/api/mutationApi";
import { getLevelData } from "@/lib/levels";

export function UserProfile() {
  const { user, currency, handleLogout, transactions, referrals, userStreak, refreshProfile } = useApp();
  const [activeDialog, setActiveDialog] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: user.name, email: user.email });
  const [passwordForm, setPasswordForm] = useState({ current: "", new: "", confirm: "" });
  const [notificationSettings, setNotificationSettings] = useState({
    taskAlerts: true,
    earningUpdates: true,
    withdrawalNotifications: true,
    referralAlerts: true,
    emailNotifications: false,
  });
  const [saveBusy, setSaveBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // Stats from real mock data
  const userTransactions = transactions.filter((t) => t.userId === user.id);
  const totalEarned = userTransactions
    .filter((t) => (t.type === "earning" || t.type === "commission") && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const totalWithdrawn = userTransactions
    .filter((t) => t.type === "withdrawal" && (t.status === "approved" || t.status === "completed"))
    .reduce((s, t) => s + t.amountUSD, 0);
  const totalCommissions = userTransactions
    .filter((t) => t.type === "commission" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const l1Referrals = referrals.filter((r) => r.referrerId === user.id && r.level === 1).length;
  const completedTaskCount = userTransactions.filter((t) => t.type === "earning" && t.status === "approved").length;

  // Level progress using shared getLevelData helper
  const ct = user.completedTasks ?? 0;
  const { current: curLvl, next: nextLvl, progress: levelProgress } = getLevelData(ct);

  const handleEdit = () => {
    setEditForm({ name: user.name, email: user.email });
    setActiveDialog("edit");
  };

  const handleSaveProfile = async () => {
    if (!editForm.name?.trim() || !editForm.email?.trim()) {
      toast.error("Please fill all fields");
      return;
    }
    setSaveBusy(true);
    try {
      if (useSupabaseRemoteData) {
        await updateProfileRemote({ full_name: editForm.name.trim() });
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
    if (passwordForm.new.length < 6) { toast.error("Password must be at least 6 characters"); return; }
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
      await updateProfileRemote({ platform_settings: notificationSettings });
      toast.success("Notification settings saved");
      setActiveDialog(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save notification settings";
      toast.error(message);
    }
  };

  const handleMenuItemClick = (label: string) => {
    if (label === "Personal Information") { setEditForm({ name: user.name, email: user.email }); setActiveDialog("edit"); }
    else if (label === "KYC Status") setActiveDialog("kyc");
    else if (label === "Notifications") setActiveDialog("notifications");
    else if (label === "Security") setActiveDialog("security");
    else if (label === "Devices") setActiveDialog("devices");
  };

  const menuItems = [
    { icon: User, label: "Personal Information", value: "Edit" },
    { icon: Shield, label: "KYC Status", value: user.kycStatus },
    { icon: Bell, label: "Notifications", value: "On" },
    { icon: Lock, label: "Security", value: "Manage" },
    { icon: Smartphone, label: "Devices", value: "1 device" },
  ];

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  return (
    <div className="space-y-6 pb-20 md:pb-6">

      {/* ── Profile Header ── */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary/10 via-card to-secondary/10 p-6">
          <div className="flex items-center gap-4">
            <div className="relative">
              <UserAvatar
                name={user.name}
                avatarUrl={user.avatar}
                className="size-20 ring-4 ring-primary/20"
                fallbackClassName="bg-gradient-to-br from-primary to-primary-dark text-2xl"
              />
              <div className="absolute -bottom-1 -right-1 flex size-6 items-center justify-center rounded-full bg-warning text-xs font-semibold text-white shadow">
                {curLvl.level}
              </div>
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold">{user.name}</h2>
                {curLvl.level >= 5 && <Star className="size-4 fill-warning text-warning" />}
              </div>
              <p className="text-sm text-muted-foreground">{user.email}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="bg-success/10 text-success capitalize">
                  {user.status}
                </Badge>
                <Badge variant="outline" className="capitalize">
                  {user.role}
                </Badge>
                <Badge variant="outline" className={user.kycStatus === "approved" ? "bg-primary/10 text-primary" : "bg-warning/10 text-warning"}>
                  KYC: {user.kycStatus}
                </Badge>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={handleEdit}>Edit</Button>
          </div>

          {/* Level Progress Strip */}
          <div className="mt-4 rounded-xl border bg-card/70 p-3 backdrop-blur">
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Level {curLvl.level} Progress</span>
              <span className="font-medium text-primary">{levelProgress}%</span>
            </div>
            <Progress value={levelProgress} className="h-2" />
            <p className="mt-1 text-xs text-muted-foreground">
              {nextLvl
                ? `${Math.max(0, nextLvl.minTasks - ct)} more tasks to Level ${nextLvl.level}`
                : "🏆 You've reached the highest level!"}
            </p>
          </div>
        </div>
      </Card>

      {/* ── Key Stats Grid ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { icon: TrendingUp, label: "Total Earned", value: fmt(totalEarned), color: "bg-success/10 text-success" },
          { icon: Briefcase, label: "Tasks Done", value: completedTaskCount.toString(), color: "bg-primary/10 text-primary" },
          { icon: Users, label: "L1 Referrals", value: `${l1Referrals} users`, color: "bg-warning/10 text-warning" },
          { icon: Trophy, label: "Commissions", value: fmt(totalCommissions), color: "bg-accent/10 text-accent-foreground" },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="p-4">
              <div className={`flex size-9 items-center justify-center rounded-xl ${stat.color}`}>
                <Icon className="size-4" />
              </div>
              <p className="mt-3 font-semibold">{stat.value}</p>
              <p className="text-xs text-muted-foreground">{stat.label}</p>
            </Card>
          );
        })}
      </div>

      {/* ── Achievement Badges ── */}
      <Card className="p-4">
        <h3 className="mb-3 font-medium">🏅 Achievements</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            { emoji: "🎯", label: "First Task", unlocked: completedTaskCount >= 1 },
            { emoji: "⭐", label: "5 Tasks Done", unlocked: completedTaskCount >= 5 },
            { emoji: "🔥", label: "7-Day Streak", unlocked: (userStreak ?? 0) >= 7 },
            { emoji: "👥", label: "First Referral", unlocked: l1Referrals >= 1 },
            { emoji: "💰", label: "$10 Earned", unlocked: totalEarned >= 10 },
            { emoji: "💎", label: "Elite Earner", unlocked: curLvl.level >= 6 },
          ].map((badge) => (
            <div
              key={badge.label}
              className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${badge.unlocked
                  ? "border-success/30 bg-success/5"
                  : "opacity-40"
                }`}
            >
              <span className="text-2xl">{badge.emoji}</span>
              <div>
                <p className="text-sm font-medium">{badge.label}</p>
                <p className={`text-xs ${badge.unlocked ? "text-success" : "text-muted-foreground"}`}>
                  {badge.unlocked ? "Unlocked" : "Locked"}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* ── Quick Stats Row ── */}
      <Card className="p-4">
        <h3 className="mb-3 font-medium">Wallet Summary</h3>
        <div className="space-y-2">
          {[
            { label: "Total Earnings (All Time)", value: fmt(totalEarned), color: "text-success" },
            { label: "Total Withdrawn", value: fmt(totalWithdrawn), color: "text-warning" },
            { label: "Current Balance", value: currency === "USD" ? `$${user.walletUSD.toFixed(2)}` : `৳${user.walletBDT.toFixed(0)}`, color: "text-primary" },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between rounded-lg border p-3">
              <p className="text-sm text-muted-foreground">{row.label}</p>
              <p className={`font-semibold ${row.color}`}>{row.value}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* ── Account Details Menu ── */}
      <Card className="p-4">
        <h3 className="mb-3 font-medium">Account Details</h3>
        <div className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={() => handleMenuItemClick(item.label)}
                className="flex w-full items-center gap-3 rounded-lg p-3 transition-colors hover:bg-accent"
              >
                <Icon className="size-5 text-muted-foreground" />
                <span className="flex-1 text-left text-sm">{item.label}</span>
                <span className="text-sm text-muted-foreground capitalize">{item.value}</span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="p-4">
        <div className="flex items-center gap-3 text-muted-foreground">
          <Calendar className="size-4" />
          <span className="text-sm">Member since {user.joinedDate}</span>
        </div>
      </Card>

      <Button variant="destructive" className="w-full gap-2" onClick={handleLogout}>
        <LogOut className="size-4" />
        Logout
      </Button>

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
            <div>
              <Label htmlFor="name">Full Name</Label>
              <Input id="name" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="mt-2" />
            </div>
            <div>
              <Label htmlFor="email">Email Address</Label>
              <Input id="email" type="email" value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className="mt-2" />
              {useSupabaseRemoteData && (
                <p className="mt-1 text-xs text-muted-foreground">
                  Changing email may require confirmation from your inbox.
                </p>
              )}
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
              <Badge variant="outline" className={`capitalize ${user.kycStatus === "approved" ? "bg-success/10 text-success" : user.kycStatus === "pending" ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive"}`}>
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
                <div className="rounded-lg bg-destructive/10 p-4 text-sm text-destructive">Your KYC verification was rejected. Please resubmit with valid documents.</div>
                <Button className="w-full">Resubmit KYC Documents</Button>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>Close</Button>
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
                <p className="mt-1 text-sm text-muted-foreground">Chrome on Windows</p>
                <p className="text-xs text-muted-foreground">Last active: Just now</p>
              </div>
              <Badge variant="outline" className="bg-success/10 text-success">Active</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Only one device is currently logged in. Sign out from other devices if you notice suspicious activity.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
