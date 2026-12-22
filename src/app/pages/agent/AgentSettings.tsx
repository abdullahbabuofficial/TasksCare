import { useEffect, useState } from "react";
import { Building, Phone, Mail, MapPin, Save, Upload, X, Loader2 } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { UserAvatar } from "../../components/UserAvatar";
import { Separator } from "../../components/ui/separator";
import { Switch } from "../../components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { IconActionButton } from "../../components/ui/icon-action-button";
import { PageContainer } from "../../components/ui/page-container";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import { updateProfileRemote, uploadAvatarAndUpdateProfile } from "@/lib/api/mutationApi";
import type { User } from "@/lib/models";

const DEFAULT_AGENT_NOTIFICATION_PREFS = {
  submissions: true,
  lowBudget: true,
  completion: true,
  email: false,
};

export function readAgentNotificationPrefs(settings: Record<string, unknown> | undefined) {
  const bool = <T extends boolean>(key: string, fallback: T) =>
    typeof settings?.[key] === "boolean" ? (settings[key] as T) : fallback;

  return {
    submissions: bool("notif_agent_submissions", DEFAULT_AGENT_NOTIFICATION_PREFS.submissions),
    lowBudget: bool("notif_agent_low_budget", DEFAULT_AGENT_NOTIFICATION_PREFS.lowBudget),
    completion: bool("notif_agent_completion", DEFAULT_AGENT_NOTIFICATION_PREFS.completion),
    email: bool("notif_email", DEFAULT_AGENT_NOTIFICATION_PREFS.email),
  };
}

export function getAgentPaymentSummary(user: Pick<User, "paymentMethods">) {
  const bank = user.paymentMethods?.bank;

  return {
    bkash: user.paymentMethods?.bkash ?? "Not added",
    bank: bank ? `${bank.bankName} • ${bank.accountNumber}` : "Not added",
  };
}

export function AgentSettings() {
  const { user, refreshProfile } = useApp();
  const [activeDialog, setActiveDialog] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [bkashNumber, setBkashNumber] = useState(user.paymentMethods?.bkash ?? "");
  const [bankForm, setBankForm] = useState({
    bankName: user.paymentMethods?.bank?.bankName ?? "",
    accountNumber: user.paymentMethods?.bank?.accountNumber ?? "",
    accountName: user.paymentMethods?.bank?.accountName ?? "",
    branchName: user.paymentMethods?.bank?.branchName ?? "",
  });

  // ✅ FIX: Controlled inputs for profile form
  const [businessName, setBusinessName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [website, setWebsite] = useState(user.website ?? "");
  const [address, setAddress] = useState(user.address ?? "");
  const [description, setDescription] = useState(user.description ?? "");
  const [saving, setSaving] = useState(false);
  // Email is read-only here — changing it requires the verified auth flow.
  const email = user.email;

  const [notifySubmissions, setNotifySubmissions] = useState(DEFAULT_AGENT_NOTIFICATION_PREFS.submissions);
  const [notifyLowBudget, setNotifyLowBudget] = useState(DEFAULT_AGENT_NOTIFICATION_PREFS.lowBudget);
  const [notifyCompletion, setNotifyCompletion] = useState(DEFAULT_AGENT_NOTIFICATION_PREFS.completion);
  const [notifyEmail, setNotifyEmail] = useState(DEFAULT_AGENT_NOTIFICATION_PREFS.email);

  useEffect(() => {
    const prefs = readAgentNotificationPrefs(user.platformSettings as Record<string, unknown> | undefined);
    setNotifySubmissions(prefs.submissions);
    setNotifyLowBudget(prefs.lowBudget);
    setNotifyCompletion(prefs.completion);
    setNotifyEmail(prefs.email);
  }, [user.platformSettings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateProfileRemote({
        full_name: businessName,
        phone,
        website,
        address,
        description,
        platform_settings: {
          notif_agent_submissions: notifySubmissions,
          notif_agent_low_budget: notifyLowBudget,
          notif_agent_completion: notifyCompletion,
          notif_email: notifyEmail,
        },
      });
      await refreshProfile();
      toast.success("Settings saved successfully");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setBusinessName(user.name);
    setPhone(user.phone ?? "");
    setWebsite(user.website ?? "");
    setAddress(user.address ?? "");
    setDescription(user.description ?? "");
    toast.info("Changes discarded");
  };

  const handleChangeAvatar = () => {
    setActiveDialog("avatar");
    setAvatarFile(null);
    setAvatarPreview(null);
  };

  const handleAvatarFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast.error("Please select an image file");
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        toast.error("File size must be less than 2MB");
        return;
      }
      setAvatarFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setAvatarPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveAvatar = async () => {
    if (!avatarFile) {
      toast.error("Please select an image");
      return;
    }
    setAvatarSaving(true);
    try {
      await uploadAvatarAndUpdateProfile(avatarFile);
      await refreshProfile();
      toast.success("Avatar updated successfully");
      setActiveDialog(null);
      setAvatarFile(null);
      setAvatarPreview(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update avatar");
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleEditBkash = () => {
    setBkashNumber(user.paymentMethods?.bkash ?? "");
    setActiveDialog("bkash");
  };

  const handleSaveBkash = async () => {
    if (!bkashNumber || bkashNumber.length !== 11) {
      toast.error("Please enter a valid 11-digit bKash number");
      return;
    }
    try {
      await updateProfileRemote({ platform_settings: { payment_bkash: bkashNumber } });
      await refreshProfile();
      toast.success("bKash account updated successfully");
      setActiveDialog(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update bKash");
    }
  };

  const handleAddBank = () => {
    setBankForm({
      bankName: user.paymentMethods?.bank?.bankName ?? "",
      accountNumber: user.paymentMethods?.bank?.accountNumber ?? "",
      accountName: user.paymentMethods?.bank?.accountName ?? "",
      branchName: user.paymentMethods?.bank?.branchName ?? "",
    });
    setActiveDialog("bank");
  };

  const handleSaveBank = async () => {
    if (!bankForm.bankName || !bankForm.accountNumber || !bankForm.accountName) {
      toast.error("Please fill all required fields");
      return;
    }
    try {
      await updateProfileRemote({
        platform_settings: {
          payment_bank_name: bankForm.bankName,
          payment_bank_account_number: bankForm.accountNumber,
          payment_bank_account_name: bankForm.accountName,
          payment_bank_branch: bankForm.branchName,
        },
      });
      await refreshProfile();
      toast.success("Bank account saved successfully");
      setActiveDialog(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save bank account");
    }
  };

  const paymentSummary = getAgentPaymentSummary(user);
  const hasBankAccount = Boolean(user.paymentMethods?.bank);

  return (
    <PageContainer variant="feed">
      <Card className="p-6">
        <div className="mb-6">
          <h2 className="font-semibold">Agent Profile</h2>
          <p className="text-sm text-muted-foreground">Manage your business information</p>
        </div>

        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <UserAvatar name={user.name} avatarUrl={user.avatar} className="size-20" />
            <div>
              <Button variant="outline" size="sm" onClick={handleChangeAvatar}>
                Change Avatar
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">
                JPG, PNG or GIF. Max 2MB.
              </p>
            </div>
          </div>

          <Separator />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="businessName">Business/Company Name</Label>
              <div className="relative mt-2">
                <Building className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="businessName"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="email">Email Address</Label>
              <div className="relative mt-2">
                <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  value={email}
                  readOnly
                  disabled
                  className="pl-10"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Contact support to change your account email.</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="phone">Contact Number</Label>
              <div className="relative mt-2">
                <Phone className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="website">Website (Optional)</Label>
              <Input
                id="website"
                placeholder="https://example.com"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="mt-2"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="address">Business Address</Label>
            <div className="relative mt-2">
              <MapPin className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Textarea
                id="address"
                placeholder="Enter full address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="pl-10"
                rows={3}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="description">Business Description</Label>
            <Textarea
              id="description"
              placeholder="Describe your business..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-2"
              rows={4}
            />
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-6">
          <h3 className="font-medium">Payment Methods</h3>
          <p className="text-sm text-muted-foreground">Manage your withdrawal methods</p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="font-medium">bKash</p>
              <p className="text-sm text-muted-foreground">{paymentSummary.bkash}</p>
            </div>
            <Button variant="outline" size="sm" onClick={handleEditBkash}>
              {user.paymentMethods?.bkash ? "Edit" : "Add"}
            </Button>
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <p className="font-medium">Bank Account</p>
              <p className="text-sm text-muted-foreground">{paymentSummary.bank}</p>
            </div>
            <Button variant="outline" size="sm" onClick={handleAddBank}>
              {hasBankAccount ? "Edit" : "Add"}
            </Button>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-6">
          <h3 className="font-medium">Notification Preferences</h3>
          <p className="text-sm text-muted-foreground">Manage how you receive notifications</p>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Task Submissions</p>
              <p className="text-sm text-muted-foreground">
                Notify when users submit task proofs
              </p>
            </div>
            <Switch checked={notifySubmissions} onCheckedChange={setNotifySubmissions} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Low Budget Alert</p>
              <p className="text-sm text-muted-foreground">Alert when wallet balance is low</p>
            </div>
            <Switch checked={notifyLowBudget} onCheckedChange={setNotifyLowBudget} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Task Completion</p>
              <p className="text-sm text-muted-foreground">
                Notify when tasks reach completion
              </p>
            </div>
            <Switch checked={notifyCompletion} onCheckedChange={setNotifyCompletion} />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Email Notifications</p>
              <p className="text-sm text-muted-foreground">Receive updates via email</p>
            </div>
            <Switch checked={notifyEmail} onCheckedChange={setNotifyEmail} />
          </div>
        </div>
      </Card>

      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" onClick={handleCancel} disabled={saving}>
          Cancel
        </Button>
        <Button className="flex-1 gap-2" onClick={handleSave} disabled={saving}>
          <Save className="size-4" />
          {saving ? "Saving…" : "Save Changes"}
        </Button>
      </div>

      <Dialog open={activeDialog === "avatar"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Avatar</DialogTitle>
            <DialogDescription>Upload a new profile picture</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {avatarPreview ? (
              <div className="relative mx-auto size-40">
                <img
                  src={avatarPreview}
                  alt="Avatar preview"
                  className="size-40 rounded-full object-cover"
                />
                <IconActionButton
                  label="Remove avatar"
                  tone="destructive"
                  size="icon-sm"
                  className="absolute -right-1 -top-1 rounded-full border border-destructive/30 bg-background/95 shadow-sm"
                  onClick={() => {
                    setAvatarFile(null);
                    setAvatarPreview(null);
                  }}
                >
                  <X className="size-4" aria-hidden="true" />
                </IconActionButton>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 transition-colors hover:border-primary">
                <Upload className="size-12 text-muted-foreground" />
                <p className="mt-2 font-medium">Click to upload</p>
                <p className="text-sm text-muted-foreground">JPG, PNG or GIF. Max 2MB.</p>
                <input
                  type="file"
                  className="hidden"
                  accept="image/*"
                  onChange={handleAvatarFileSelect}
                />
              </label>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveAvatar()} disabled={!avatarFile || avatarSaving}>
              {avatarSaving ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" />
                  Saving…
                </>
              ) : (
                "Save Avatar"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={activeDialog === "bkash"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit bKash Account</DialogTitle>
            <DialogDescription>Update your bKash mobile number</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="bkashNumber">bKash Mobile Number</Label>
              <Input
                id="bkashNumber"
                placeholder="01XXXXXXXXX"
                value={bkashNumber}
                onChange={(e) => setBkashNumber(e.target.value)}
                maxLength={11}
                className="mt-2"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Enter 11-digit mobile number
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveBkash}>
              <Save className="mr-1 size-3.5" />
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={activeDialog === "bank"} onOpenChange={() => setActiveDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Bank Account</DialogTitle>
            <DialogDescription>Enter your bank account details</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="bankName">
                Bank Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="bankName"
                placeholder="e.g., Dutch Bangla Bank"
                value={bankForm.bankName}
                onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="accountNumber">
                Account Number <span className="text-destructive">*</span>
              </Label>
              <Input
                id="accountNumber"
                placeholder="Enter account number"
                value={bankForm.accountNumber}
                onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="accountName">
                Account Holder Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="accountName"
                placeholder="Name as per bank records"
                value={bankForm.accountName}
                onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value })}
                className="mt-2"
              />
            </div>
            <div>
              <Label htmlFor="branchName">Branch Name (Optional)</Label>
              <Input
                id="branchName"
                placeholder="e.g., Gulshan Branch"
                value={bankForm.branchName}
                onChange={(e) => setBankForm({ ...bankForm, branchName: e.target.value })}
                className="mt-2"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActiveDialog(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveBank}>
              <Save className="mr-1 size-3.5" aria-hidden="true" />
              Add Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
