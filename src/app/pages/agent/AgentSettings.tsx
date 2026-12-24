import { useEffect, useState } from "react";
import { Building, Phone, Mail, MapPin, Save, Upload, X, Loader2, Trash2 } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { Badge } from "../../components/ui/badge";
import { UserAvatar } from "../../components/UserAvatar";
import { Separator } from "../../components/ui/separator";
import { Switch } from "../../components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { IconActionButton } from "../../components/ui/icon-action-button";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { PaymentMethodGrid } from "../../components/PaymentMethodGrid";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import { updateProfileRemote, uploadAvatarAndUpdateProfile } from "@/lib/api/mutationApi";
import {
  resolvePaymentMethod,
  validateAccountForMethod,
  type PaymentMethodId,
} from "@/lib/paymentMethods";
import { cn } from "@/lib/utils";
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

function getSavedPaymentMethodValue(
  paymentMethods: User["paymentMethods"],
  id: PaymentMethodId,
): string | undefined {
  if (!paymentMethods) return undefined;
  switch (id) {
    case "bkash":
      return paymentMethods.bkash;
    case "nagad":
      return paymentMethods.nagad;
    case "rocket":
      return paymentMethods.rocket;
    case "upay":
      return paymentMethods.upay;
    case "usdt_trc20":
      return paymentMethods.usdt_trc20;
    case "usdt_erc20":
      return paymentMethods.usdt_erc20;
    case "bank":
      return paymentMethods.bank
        ? `${paymentMethods.bank.bankName} • ${paymentMethods.bank.accountNumber}`
        : undefined;
  }
}

export function AgentSettings() {
  const { user, refreshProfile } = useApp();
  const [activeDialog, setActiveDialog] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarSaving, setAvatarSaving] = useState(false);

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>("bkash");
  const [methodAccount, setMethodAccount] = useState(user.paymentMethods?.bkash ?? "");
  const [methodError, setMethodError] = useState("");
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [bankForm, setBankForm] = useState({
    bankName: user.paymentMethods?.bank?.bankName ?? "",
    accountNumber: user.paymentMethods?.bank?.accountNumber ?? "",
    accountName: user.paymentMethods?.bank?.accountName ?? "",
    branchName: user.paymentMethods?.bank?.branchName ?? "",
  });

  useEffect(() => {
    const pm = user.paymentMethods;
    setMethodError("");
    if (selectedMethod === "bank") {
      setBankForm({
        bankName: pm?.bank?.bankName ?? "",
        accountNumber: pm?.bank?.accountNumber ?? "",
        accountName: pm?.bank?.accountName ?? "",
        branchName: pm?.bank?.branchName ?? "",
      });
    } else {
      setMethodAccount(getSavedPaymentMethodValue(pm, selectedMethod) ?? "");
    }
  }, [selectedMethod, user.paymentMethods]);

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
    const prefs = readAgentNotificationPrefs(
      user.platformSettings as Record<string, unknown> | undefined,
    );
    setNotifySubmissions(prefs.submissions);
    setNotifyLowBudget(prefs.lowBudget);
    setNotifyCompletion(prefs.completion);
    setNotifyEmail(prefs.email);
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

  const activeMethodMeta = resolvePaymentMethod(selectedMethod)!;
  const activeSavedValue = getSavedPaymentMethodValue(user.paymentMethods, selectedMethod);

  const handleSavePaymentMethod = async () => {
    setMethodError("");
    setPaymentSaving(true);
    try {
      if (selectedMethod === "bank") {
        const bankName = bankForm.bankName.trim();
        const accountNumber = bankForm.accountNumber.trim();
        const accountName = bankForm.accountName.trim();
        const branchName = bankForm.branchName.trim();

        if (!bankName || !accountNumber || !accountName) {
          setMethodError("Bank name, account number, and account holder name are required");
          setPaymentSaving(false);
          return;
        }
        const acctErr = validateAccountForMethod(accountNumber, "bank");
        if (acctErr) {
          setMethodError(acctErr);
          setPaymentSaving(false);
          return;
        }

        await updateProfileRemote({
          platform_settings: {
            payment_bank_name: bankName,
            payment_bank_account_number: accountNumber,
            payment_bank_account_name: accountName,
            payment_bank_branch: branchName || null,
          },
        });
      } else {
        const trimmed = methodAccount.trim();
        const err = validateAccountForMethod(trimmed, selectedMethod);
        if (err) {
          setMethodError(err);
          setPaymentSaving(false);
          return;
        }
        const settingsKey = `payment_${selectedMethod}`;
        await updateProfileRemote({
          platform_settings: { [settingsKey]: trimmed },
        });
      }
      await refreshProfile();
      toast.success(`${activeMethodMeta.label} account saved`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to save ${activeMethodMeta.label}`);
    } finally {
      setPaymentSaving(false);
    }
  };

  const handleRemovePaymentMethod = async () => {
    setPaymentSaving(true);
    try {
      if (selectedMethod === "bank") {
        await updateProfileRemote({
          platform_settings: {
            payment_bank_name: null,
            payment_bank_account_number: null,
            payment_bank_account_name: null,
            payment_bank_branch: null,
          },
        });
      } else {
        const settingsKey = `payment_${selectedMethod}`;
        await updateProfileRemote({
          platform_settings: { [settingsKey]: null },
        });
      }
      await refreshProfile();
      setMethodError("");
      toast.success(`${activeMethodMeta.label} removed`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to remove ${activeMethodMeta.label}`);
    } finally {
      setPaymentSaving(false);
    }
  };

  return (
    <PageContainer variant="feed">
      <PageHeader
        title="Agent Settings"
        description="Manage your business profile, payout methods, and notification preferences"
        icon={Building}
      />

      <Card className="gap-0 p-4 sm:p-6">
        <div className="mb-5 sm:mb-6">
          <h2 className="text-base font-semibold sm:text-lg">Agent Profile</h2>
          <p className="text-sm text-muted-foreground">Manage your business information</p>
        </div>

        <div className="space-y-5 sm:space-y-6">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <UserAvatar name={user.name} avatarUrl={user.avatar} className="size-16 shrink-0 sm:size-20" />
            <div className="min-w-0">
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
                <Building className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="businessName"
                  autoComplete="organization"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="email">Email Address</Label>
              <div className="relative mt-2">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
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
                <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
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
                type="url"
                inputMode="url"
                autoComplete="url"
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
              <MapPin className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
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

      <Card className="gap-0 p-4 sm:p-6">
        <div className="mb-5 sm:mb-6">
          <h2 className="text-base font-semibold sm:text-lg">Payment Methods</h2>
          <p className="text-sm text-muted-foreground">
            Choose a method below to configure your saved payout account
          </p>
        </div>

        <div className="space-y-4 sm:space-y-5">
          <PaymentMethodGrid
            value={selectedMethod}
            onChange={(id) => setSelectedMethod(id as PaymentMethodId)}
            idPrefix="agent-settings-pm"
            name="agent-settings-payment-method"
            disabled={paymentSaving}
            renderStatus={(id) => {
              const isSaved = Boolean(
                getSavedPaymentMethodValue(user.paymentMethods, id as PaymentMethodId),
              );
              return (
                <Badge
                  variant="outline"
                  className={cn(
                    "px-1.5 py-0 text-[10px] font-medium",
                    isSaved
                      ? "border-success/30 bg-success/10 text-success-text"
                      : "border-border/60 bg-background/60 text-muted-foreground",
                  )}
                >
                  {isSaved ? "Saved" : "Not set"}
                </Badge>
              );
            }}
          />

          <div className="rounded-xl border bg-muted/20 p-3 sm:p-4">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{activeMethodMeta.label}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {activeSavedValue ? `Saved: ${activeSavedValue}` : "Not added yet"}
                </p>
              </div>
              {activeSavedValue && (
                <Button
                  type="button"
                  variant="destructive-outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={() => void handleRemovePaymentMethod()}
                  disabled={paymentSaving}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Remove
                </Button>
              )}
            </div>

            {selectedMethod === "bank" ? (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="agent-bank-name">
                      Bank Name <span className="text-destructive-text">*</span>
                    </Label>
                    <Input
                      id="agent-bank-name"
                      placeholder="e.g., Dutch Bangla Bank"
                      value={bankForm.bankName}
                      onChange={(e) => {
                        setBankForm({ ...bankForm, bankName: e.target.value });
                        if (methodError) setMethodError("");
                      }}
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="agent-bank-account">
                      Account Number <span className="text-destructive-text">*</span>
                    </Label>
                    <Input
                      id="agent-bank-account"
                      inputMode="numeric"
                      placeholder={activeMethodMeta.accountPlaceholder}
                      value={bankForm.accountNumber}
                      onChange={(e) => {
                        setBankForm({ ...bankForm, accountNumber: e.target.value });
                        if (methodError) setMethodError("");
                      }}
                      aria-invalid={Boolean(methodError)}
                      aria-describedby={methodError ? "agent-pm-error" : undefined}
                      className="mt-1.5 tabular-nums"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="agent-bank-holder">
                      Account Holder Name <span className="text-destructive-text">*</span>
                    </Label>
                    <Input
                      id="agent-bank-holder"
                      placeholder="Name as per bank records"
                      value={bankForm.accountName}
                      onChange={(e) => {
                        setBankForm({ ...bankForm, accountName: e.target.value });
                        if (methodError) setMethodError("");
                      }}
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label htmlFor="agent-bank-branch">Branch Name (Optional)</Label>
                    <Input
                      id="agent-bank-branch"
                      placeholder="e.g., Gulshan Branch"
                      value={bankForm.branchName}
                      onChange={(e) => setBankForm({ ...bankForm, branchName: e.target.value })}
                      className="mt-1.5"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <Label htmlFor="agent-pm-account">
                  {activeMethodMeta.accountLabel}{" "}
                  <span className="text-destructive-text">*</span>
                </Label>
                <Input
                  id="agent-pm-account"
                  type={activeMethodMeta.kind === "mobile_wallet" ? "tel" : "text"}
                  inputMode={activeMethodMeta.kind === "mobile_wallet" ? "tel" : "text"}
                  placeholder={activeMethodMeta.accountPlaceholder}
                  value={methodAccount}
                  onChange={(e) => {
                    setMethodAccount(e.target.value);
                    if (methodError) setMethodError("");
                  }}
                  aria-invalid={Boolean(methodError)}
                  aria-describedby={methodError ? "agent-pm-error" : undefined}
                  className={cn(
                    "mt-1.5",
                    activeMethodMeta.kind === "crypto" && "font-mono",
                    methodError && "border-destructive",
                  )}
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </div>
            )}

            {methodError && (
              <p id="agent-pm-error" role="alert" className="mt-2 text-xs text-destructive-text">
                {methodError}
              </p>
            )}

            <div className="mt-4 flex justify-end">
              <Button
                type="button"
                size="sm"
                className="w-full gap-1.5 sm:w-auto"
                onClick={() => void handleSavePaymentMethod()}
                disabled={paymentSaving}
              >
                {paymentSaving ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="size-3.5" aria-hidden="true" />
                )}
                {paymentSaving ? "Saving…" : `Save ${activeMethodMeta.label}`}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Card className="gap-0 p-4 sm:p-6">
        <div className="mb-5 sm:mb-6">
          <h2 className="text-base font-semibold sm:text-lg">Notification Preferences</h2>
          <p className="text-sm text-muted-foreground">Manage how you receive notifications</p>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <Label htmlFor="agent-notif-submissions" className="font-medium">
                Task Submissions
              </Label>
              <p id="agent-notif-submissions-desc" className="text-sm text-muted-foreground">
                Notify when users submit task proofs
              </p>
            </div>
            <Switch
              id="agent-notif-submissions"
              aria-label="Task Submissions"
              aria-describedby="agent-notif-submissions-desc"
              className="shrink-0"
              checked={notifySubmissions}
              onCheckedChange={setNotifySubmissions}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <Label htmlFor="agent-notif-low-budget" className="font-medium">
                Low Budget Alert
              </Label>
              <p id="agent-notif-low-budget-desc" className="text-sm text-muted-foreground">
                Alert when wallet balance is low
              </p>
            </div>
            <Switch
              id="agent-notif-low-budget"
              aria-label="Low Budget Alert"
              aria-describedby="agent-notif-low-budget-desc"
              className="shrink-0"
              checked={notifyLowBudget}
              onCheckedChange={setNotifyLowBudget}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <Label htmlFor="agent-notif-completion" className="font-medium">
                Task Completion
              </Label>
              <p id="agent-notif-completion-desc" className="text-sm text-muted-foreground">
                Notify when tasks reach completion
              </p>
            </div>
            <Switch
              id="agent-notif-completion"
              aria-label="Task Completion"
              aria-describedby="agent-notif-completion-desc"
              className="shrink-0"
              checked={notifyCompletion}
              onCheckedChange={setNotifyCompletion}
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <Label htmlFor="agent-notif-email" className="font-medium">
                Email Notifications
              </Label>
              <p id="agent-notif-email-desc" className="text-sm text-muted-foreground">
                Receive updates via email
              </p>
            </div>
            <Switch
              id="agent-notif-email"
              aria-label="Email Notifications"
              aria-describedby="agent-notif-email-desc"
              className="shrink-0"
              checked={notifyEmail}
              onCheckedChange={setNotifyEmail}
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
        <Button variant="outline" onClick={handleCancel} disabled={saving}>
          Cancel
        </Button>
        <Button className="gap-2" onClick={handleSave} disabled={saving}>
          <Save className="size-4" aria-hidden="true" />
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
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-8 transition-colors hover:border-primary focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/15">
                <Upload className="size-12 text-muted-foreground" aria-hidden="true" />
                <p className="mt-2 font-medium">Click to upload</p>
                <p className="text-sm text-muted-foreground">JPG, PNG or GIF. Max 2MB.</p>
                <input
                  type="file"
                  className="sr-only"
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
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : (
                "Save Avatar"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
