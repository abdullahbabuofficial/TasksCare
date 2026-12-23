import { useState, useEffect } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  DollarSign,
  Globe,
  Headset,
  KeyRound,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Settings,
  Shield,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Separator } from "../../components/ui/separator";
import { Badge } from "../../components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Textarea } from "../../components/ui/textarea";
import { toast } from "sonner";
import { useApp } from "../../contexts/AppContext";
import {
  adminResetPasswordRemote,
  fetchSecretRegistryRemote,
  fetchSuperAdminSystemHealthRemote,
  savePlatformSettingsMap,
  loadPlatformSettingsMap,
  rotateEdgeSecretRemote,
  type SecretRegistry,
  type SecretRegistryItem,
  type SuperAdminSystemHealth,
} from "@/lib/api/mutationApi";
import { openConsultantDesk } from "@/lib/consultantDesk";

// ✅ FIX #44: All setting inputs are now fully controlled with useState
// Save/Reset actually modify state values

const DEFAULTS = {
  minWithdraw: "5.00",
  maxWithdraw: "1000.00",
  withdrawalFee: "0",
  minDeposit: "10.00",
  displayCurrency: "BDT",
  exchangeRate: "120",
  autoUpdateRate: false,
  maxDailyTasks: "20",
  reviewPeriod: "72",
  allowUserTasks: false,
  maintenanceMode: false,
  newUserRegistration: true,
  agentUpgradeRequests: true,
};

type SettingsState = typeof DEFAULTS;

export function AdminSettings() {
  const { user } = useApp();
  const [settings, setSettings] = useState<SettingsState>({ ...DEFAULTS });
  const [hasChanges, setHasChanges] = useState(false);
  const [superAdminEmail, setSuperAdminEmail] = useState("");
  const [health, setHealth] = useState<SuperAdminSystemHealth | null>(null);
  const [secretRegistry, setSecretRegistry] = useState<SecretRegistry | null>(null);
  const [isLoadingConsole, setIsLoadingConsole] = useState(false);
  const [secretName, setSecretName] = useState("RESEND_API_KEY");
  const [customSecretName, setCustomSecretName] = useState("");
  const [secretValue, setSecretValue] = useState("");
  const [useCustomSecret, setUseCustomSecret] = useState(false);
  const [isRotatingSecret, setIsRotatingSecret] = useState(false);
  const [targetEmail, setTargetEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isResettingPassword, setIsResettingPassword] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const SETTING_KEYS = Object.keys(DEFAULTS);
  const isSuperAdmin = user.role === "admin" && user.email.toLowerCase() === superAdminEmail.toLowerCase();

  useEffect(() => {
    loadPlatformSettingsMap([
      ...SETTING_KEYS,
      "superAdminEmail",
      // Canonical enforced keys — preferred over the legacy display keys so the
      // panel reflects the values the server actually enforces.
      "min_withdrawal_usd",
      "min_deposit_usd",
      "max_withdrawal_usd",
    ]).then((map) => {
      if (map.superAdminEmail) setSuperAdminEmail(map.superAdminEmail);
      if (Object.keys(map).length === 0) return;
      setSettings((prev) => {
        const next = { ...prev };
        for (const k of SETTING_KEYS) {
          if (map[k] !== undefined) {
            const def = DEFAULTS[k as keyof SettingsState];
            if (typeof def === "boolean") {
              (next as Record<string, unknown>)[k] = map[k] === "true";
            } else {
              (next as Record<string, unknown>)[k] = map[k];
            }
          }
        }
        // Canonical enforced keys win when present.
        if (map.min_withdrawal_usd !== undefined) next.minWithdraw = map.min_withdrawal_usd;
        if (map.min_deposit_usd !== undefined) next.minDeposit = map.min_deposit_usd;
        if (map.max_withdrawal_usd !== undefined) next.maxWithdraw = map.max_withdrawal_usd;
        return next;
      });
    }).catch(() => {/* silently use defaults */});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshSuperAdminConsole = async () => {
    if (!isSuperAdmin) return;
    setIsLoadingConsole(true);
    try {
      const [nextHealth, nextRegistry] = await Promise.all([
        fetchSuperAdminSystemHealthRemote(),
        fetchSecretRegistryRemote(),
      ]);
      setHealth(nextHealth);
      setSecretRegistry(nextRegistry);
      const firstSecret = nextRegistry.definitions[0]?.name;
      if (firstSecret && !secretName) setSecretName(firstSecret);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to load Super Admin console");
    } finally {
      setIsLoadingConsole(false);
    }
  };

  useEffect(() => {
    if (isSuperAdmin) {
      void refreshSuperAdminConsole();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin]);

  const update = <K extends keyof SettingsState>(key: K, value: SettingsState[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const map: Record<string, string> = {};
      for (const [k, v] of Object.entries(settings)) {
        map[k] = String(v);
      }
      // Also write the canonical keys the server-side enforcement actually reads
      // (enforce_transaction_minimums / max-withdrawal trigger). Without these the
      // admin edits were saved to orphan keys and silently had no effect.
      map.min_withdrawal_usd = String(settings.minWithdraw);
      map.min_deposit_usd = String(settings.minDeposit);
      map.max_withdrawal_usd = String(settings.maxWithdraw);
      await savePlatformSettingsMap(map);
      toast.success(
        `Settings saved — Rate: 1 USD = ${settings.exchangeRate} BDT | Min Withdraw: $${settings.minWithdraw}`
      );
      setHasChanges(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setSettings({ ...DEFAULTS });
    setHasChanges(false);
    toast.success("System settings reset to default values");
  };

  const handleAdminPasswordReset = async () => {
    const normalizedEmail = targetEmail.trim();
    if (!normalizedEmail) {
      toast.error("Target email is required");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      toast.error("Please enter a valid target email");
      return;
    }

    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("Password confirmation does not match");
      return;
    }

    setIsResettingPassword(true);
    try {
      await adminResetPasswordRemote(normalizedEmail, newPassword);
      toast.success(`Password reset successful for ${normalizedEmail}`);
      setTargetEmail("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to reset password";
      toast.error(message);
    } finally {
      setIsResettingPassword(false);
    }
  };

  const handleSecretRotation = async () => {
    const targetName = (useCustomSecret ? customSecretName : secretName).trim().toUpperCase();
    if (!targetName) {
      toast.error("Secret name is required");
      return;
    }
    if (secretValue.trim().length < 8) {
      toast.error("Secret value must be at least 8 characters");
      return;
    }

    setIsRotatingSecret(true);
    try {
      const rotated = await rotateEdgeSecretRemote(targetName, secretValue);
      toast.success(`${rotated.label} rotated`);
      setSecretValue("");
      setCustomSecretName("");
      setUseCustomSecret(false);
      await refreshSuperAdminConsole();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to rotate secret");
    } finally {
      setIsRotatingSecret(false);
    }
  };

  const renderSecretBadge = (secret: SecretRegistryItem) => (
    <Badge
      key={secret.name}
      variant={secret.configured ? "default" : "outline"}
      className={secret.configured ? "bg-success text-success-foreground" : "text-muted-foreground"}
    >
      {secret.configured ? <CheckCircle2 className="size-3" /> : <AlertTriangle className="size-3" />}
      {secret.name}
    </Badge>
  );

  const metricItems = health
    ? [
        ["Active Users", health.database.metrics.activeUsers],
        ["Agents", health.database.metrics.agents],
        ["Admins", health.database.metrics.admins],
        ["Pending KYC", health.database.metrics.pendingKyc],
        ["Pending Withdrawals", health.database.metrics.pendingWithdrawals],
        ["Pending Deposits", health.database.metrics.pendingDeposits],
      ]
    : [];

  return (
    <PageContainer variant="feed">
      <PageHeader
        eyebrow="Admin"
        icon={Settings}
        title="System Settings"
        description="Configure platform-wide financial limits, currency defaults, availability, and Super Admin controls."
      />

      <Card className="gap-0 p-4 sm:p-6">
        <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
              <Shield className="size-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">Super Admin Control Center</h2>
              <p className="text-sm text-muted-foreground">Critical platform health and credential operations</p>
            </div>
          </div>
          <Badge variant={isSuperAdmin ? "default" : "outline"} className={`w-fit ${isSuperAdmin ? "bg-success text-success-foreground" : ""}`}>
            {isSuperAdmin ? "Unlocked" : "Locked"}
          </Badge>
        </div>

        {!isSuperAdmin ? (
          <Alert>
            <Lock className="size-4" />
            <AlertTitle>Super Admin only</AlertTitle>
            <AlertDescription>
              <p className="break-words">
                {superAdminEmail ? (
                  <>
                    Current Super Admin: <span className="break-all font-medium">{superAdminEmail}</span>.{" "}
                  </>
                ) : null}
                Normal Admin accounts cannot view health internals or rotate credentials.
              </p>
            </AlertDescription>
          </Alert>
        ) : (
          <div className="space-y-5 sm:space-y-6">
            <div className="flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Activity className="size-4 shrink-0 text-primary" />
                  Platform Health
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Status: {health?.status ?? "not loaded"} · Latency: {health?.server.latencyMs ?? 0}ms
                </p>
              </div>
              <Button variant="outline" className="w-full gap-2 sm:w-auto" onClick={refreshSuperAdminConsole} disabled={isLoadingConsole}>
                <RefreshCw className={`size-4 ${isLoadingConsole ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>

            {health && (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border p-3.5 sm:p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-medium">
                    <Server className="size-4 text-primary" />
                    Server Info
                  </h3>
                  <dl className="grid gap-2 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">Project</dt>
                      <dd className="min-w-0 break-all text-right font-mono text-xs">{health.server.projectRef ?? "unknown"}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">Region</dt>
                      <dd className="min-w-0 break-all text-right font-mono text-xs">{health.server.region}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">Deployment</dt>
                      <dd className="min-w-0 break-all text-right font-mono text-xs">{health.server.deploymentId}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="shrink-0 text-muted-foreground">Server Time</dt>
                      <dd className="min-w-0 text-right font-mono text-xs">{new Date(health.server.serverTime).toLocaleString()}</dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-lg border p-3.5 sm:p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-medium">
                    <Database className="size-4 text-primary" />
                    DB Health
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {metricItems.map(([label, value]) => (
                      <div key={label} className="rounded-md bg-muted/50 p-2.5 sm:p-3">
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="text-lg font-semibold tabular-nums">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {health && (
              <div className="rounded-lg border p-3.5 sm:p-4">
                <h3 className="mb-3 text-sm font-medium">Database Checks</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {health.database.checks.map((check) => (
                    <div key={check.name} className="flex items-center justify-between gap-3 rounded-md border p-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{check.name}</p>
                        <p className="break-words text-xs text-muted-foreground">{check.message}</p>
                      </div>
                      <Badge variant={check.status === "ok" ? "default" : "destructive"} className={`shrink-0 ${check.status === "ok" ? "bg-success text-success-foreground" : ""}`}>
                        {check.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-lg border p-3.5 sm:p-4">
              <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="flex items-center gap-2 text-sm font-medium">
                    <KeyRound className="size-4 text-primary" />
                    Third-Party Credentials
                  </h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Management API: {secretRegistry?.managementConfigured ? "configured" : "not configured"}
                  </p>
                </div>
                {secretRegistry?.listWarning && (
                  <Badge variant="outline" className="text-warning-text">Runtime-only list</Badge>
                )}
              </div>

              <div className="mb-4 flex flex-wrap gap-2">
                {(secretRegistry?.definitions ?? []).slice(0, 10).map(renderSecretBadge)}
              </div>

              {health?.secrets.criticalMissing.length ? (
                <Alert variant="destructive" className="mb-4">
                  <AlertTriangle className="size-4" />
                  <AlertTitle>Critical secret missing</AlertTitle>
                  <AlertDescription>{health.secrets.criticalMissing.join(", ")}</AlertDescription>
                </Alert>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="managedSecret">Credential</Label>
                  <Select value={secretName} onValueChange={setSecretName} disabled={useCustomSecret}>
                    <SelectTrigger id="managedSecret" aria-label="Managed credential" className="mt-2 w-full">
                      <SelectValue placeholder="Select credential" />
                    </SelectTrigger>
                    <SelectContent>
                      {(secretRegistry?.definitions ?? []).map((secret) => (
                        <SelectItem key={secret.name} value={secret.name}>
                          {secret.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end gap-3 rounded-lg border p-3">
                  <div className="flex-1">
                    <Label htmlFor="setting-custom-credential" className="cursor-pointer text-sm font-medium">Custom credential</Label>
                    <p className="text-xs text-muted-foreground">For future provider keys</p>
                  </div>
                  <Switch
                    id="setting-custom-credential"
                    aria-label="Custom credential"
                    checked={useCustomSecret}
                    onCheckedChange={setUseCustomSecret}
                  />
                </div>
                {useCustomSecret && (
                  <div className="sm:col-span-2">
                    <Label htmlFor="customSecretName">Custom Secret Name</Label>
                    <Input
                      id="customSecretName"
                      value={customSecretName}
                      onChange={(e) => setCustomSecretName(e.target.value.toUpperCase())}
                      placeholder="PROVIDER_API_KEY"
                      className="mt-2 font-mono"
                    />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <Label htmlFor="secretValue">New Secret Value</Label>
                  <Textarea
                    id="secretValue"
                    value={secretValue}
                    onChange={(e) => setSecretValue(e.target.value)}
                    placeholder="Paste new credential value"
                    className="mt-2 min-h-24 font-mono text-xs"
                  />
                </div>
              </div>
              <div className="mt-4 flex justify-end">
                <Button className="gap-2" onClick={handleSecretRotation} disabled={isRotatingSecret || !secretRegistry?.managementConfigured}>
                  <KeyRound className="size-4" />
                  {isRotatingSecret ? "Rotating…" : "Rotate Credential"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>

      <Card className="gap-0 p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
              <Headset className="size-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold">Consultant Desk</h2>
              <p className="text-sm text-muted-foreground">
                Open the consultant frontend carrying your current session
              </p>
            </div>
          </div>
          <Button variant="outline" className="w-full gap-2 sm:w-auto" onClick={() => { void openConsultantDesk(); }}>
            <Headset className="size-4" />
            Open Consultant Desk
          </Button>
        </div>
      </Card>

      <Card className="gap-0 p-4 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-6">
          <div className="flex items-center gap-3">
            <div className="shrink-0 rounded-lg bg-primary/10 p-2 text-primary">
              <Settings className="size-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold">Platform Configuration</h2>
              <p className="text-sm text-muted-foreground">Configure platform-wide settings</p>
            </div>
          </div>
          {hasChanges && (
            <span className="rounded-full bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning-text">
              Unsaved changes
            </span>
          )}
        </div>

        <div className="space-y-6">
          {/* ── Financial Settings ── */}
          <div>
            <h3 className="mb-4 flex items-center gap-2 font-medium">
              <DollarSign className="size-5 text-primary" />
              Financial Settings
            </h3>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="minWithdraw">Minimum Withdrawal (USD)</Label>
                  <Input
                    id="minWithdraw"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={settings.minWithdraw}
                    onChange={(e) => update("minWithdraw", e.target.value)}
                    className="mt-2 text-base lg:text-sm"
                  />
                </div>
                <div>
                  <Label htmlFor="maxWithdraw">Maximum Withdrawal (USD)</Label>
                  <Input
                    id="maxWithdraw"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={settings.maxWithdraw}
                    onChange={(e) => update("maxWithdraw", e.target.value)}
                    className="mt-2 text-base lg:text-sm"
                  />
                </div>
                <div>
                  <Label htmlFor="withdrawalFee">Withdrawal Fee (%)</Label>
                  <Input
                    id="withdrawalFee"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={settings.withdrawalFee}
                    onChange={(e) => update("withdrawalFee", e.target.value)}
                    className="mt-2 text-base lg:text-sm"
                  />
                </div>
                <div>
                  <Label htmlFor="minDeposit">Minimum Deposit (USD)</Label>
                  <Input
                    id="minDeposit"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={settings.minDeposit}
                    onChange={(e) => update("minDeposit", e.target.value)}
                    className="mt-2 text-base lg:text-sm"
                  />
                </div>
              </div>
            </div>
          </div>

          <Separator />

          {/* ── Currency Settings ── */}
          <div>
            <h3 className="mb-4 flex items-center gap-2 font-medium">
              <Globe className="size-5 text-primary" />
              Currency Settings
            </h3>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="baseCurrency">Base Currency</Label>
                  <Input id="baseCurrency" value="USD" disabled className="mt-2 opacity-60 text-base lg:text-sm" />
                </div>
                <div>
                  <Label htmlFor="displayCurrency">Display Currency</Label>
                  <Input
                    id="displayCurrency"
                    value={settings.displayCurrency}
                    onChange={(e) => update("displayCurrency", e.target.value)}
                    className="mt-2 text-base lg:text-sm"
                  />
                </div>
                <div>
                  <Label htmlFor="exchangeRate">USD → BDT Rate</Label>
                  <Input
                    id="exchangeRate"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    value={settings.exchangeRate}
                    onChange={(e) => update("exchangeRate", e.target.value)}
                    className="mt-2 text-base lg:text-sm"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed p-3 opacity-75">
                  <div className="min-w-0">
                    <Label htmlFor="setting-auto-update-rate" className="text-sm font-medium">Auto Update Rate</Label>
                    <p className="text-xs text-muted-foreground">Live FX-provider integration is not connected</p>
                  </div>
                  <Switch
                    id="setting-auto-update-rate"
                    aria-label="Auto Update Rate (unavailable)"
                    checked={false}
                    disabled
                  />
                </div>
              </div>
            </div>
          </div>

          <Separator />

          {/* ── Task Settings ── */}
          <div>
            <h3 className="mb-4 flex items-center gap-2 font-medium">
              <Shield className="size-5 text-primary" />
              Task Settings
            </h3>
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 sm:flex-nowrap">
                <div className="min-w-0">
                  <Label htmlFor="maxDailyTasks" className="text-sm font-medium">Max Daily Tasks per User</Label>
                  <p className="text-xs text-muted-foreground">Tasks a user can complete per day</p>
                </div>
                <Input
                  id="maxDailyTasks"
                  type="number"
                  inputMode="numeric"
                  value={settings.maxDailyTasks}
                  onChange={(e) => update("maxDailyTasks", e.target.value)}
                  className="w-24 shrink-0 text-base lg:text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 sm:flex-nowrap">
                <div className="min-w-0">
                  <Label htmlFor="reviewPeriod" className="text-sm font-medium">Task Review Period (hrs)</Label>
                  <p className="text-xs text-muted-foreground">Hours before auto-approve</p>
                </div>
                <Input
                  id="reviewPeriod"
                  type="number"
                  inputMode="numeric"
                  value={settings.reviewPeriod}
                  onChange={(e) => update("reviewPeriod", e.target.value)}
                  className="w-24 shrink-0 text-base lg:text-sm"
                />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <Label htmlFor="setting-allow-user-tasks" className="cursor-pointer text-sm font-medium">Allow User Task Creation</Label>
                  <p className="text-xs text-muted-foreground">Users can post their own tasks</p>
                </div>
                <Switch
                  id="setting-allow-user-tasks"
                  aria-label="Allow User Task Creation"
                  checked={settings.allowUserTasks}
                  onCheckedChange={(v) => update("allowUserTasks", v)}
                />
              </div>
            </div>
          </div>

          <Separator />

          {/* ── System Status ── */}
          <div>
            <h3 className="mb-4 flex items-center gap-2 font-medium">
              <Server className="size-5 text-primary" aria-hidden="true" />
              System Status
            </h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <Label htmlFor="setting-maintenance-mode" className="cursor-pointer text-sm font-medium">Maintenance Mode</Label>
                  <p className="text-xs text-muted-foreground">Disable all user access</p>
                </div>
                <Switch
                  id="setting-maintenance-mode"
                  aria-label="Maintenance Mode"
                  checked={settings.maintenanceMode}
                  onCheckedChange={(v) => update("maintenanceMode", v)}
                />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <Label htmlFor="setting-new-user-registration" className="cursor-pointer text-sm font-medium">New User Registration</Label>
                  <p className="text-xs text-muted-foreground">Allow new user signups</p>
                </div>
                <Switch
                  id="setting-new-user-registration"
                  aria-label="New User Registration"
                  checked={settings.newUserRegistration}
                  onCheckedChange={(v) => update("newUserRegistration", v)}
                />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <Label htmlFor="setting-agent-upgrade-requests" className="cursor-pointer text-sm font-medium">Agent Upgrade Requests</Label>
                  <p className="text-xs text-muted-foreground">Accept new agent applications</p>
                </div>
                <Switch
                  id="setting-agent-upgrade-requests"
                  aria-label="Agent Upgrade Requests"
                  checked={settings.agentUpgradeRequests}
                  onCheckedChange={(v) => update("agentUpgradeRequests", v)}
                />
              </div>
            </div>
          </div>

          {/* ── Action Buttons ── */}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:gap-3">
            <Button variant="outline" className="w-full gap-2 sm:flex-1" onClick={handleReset}>
              <RotateCcw className="size-4" />
              Reset to Default
            </Button>
            <Button className="w-full gap-2 sm:flex-1" onClick={handleSave} disabled={isSaving}>
              <Save className="size-4" />
              {isSaving ? "Saving…" : "Save Changes"}
            </Button>
          </div>

          <Separator />

          {/* ── Admin Credential Operations ── */}
          <div>
            <h3 className="mb-4 flex items-center gap-2 font-medium">
              <Shield className="size-5 text-primary" />
              Admin Password Reset
            </h3>
            <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3.5 sm:p-4">
              <p className="mb-4 text-sm text-muted-foreground">
                This action directly updates a user password through a protected admin endpoint.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="targetEmail">Target User Email</Label>
                  <Input
                    id="targetEmail"
                    type="email"
                    value={targetEmail}
                    onChange={(e) => setTargetEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="mt-2 text-base lg:text-sm"
                  />
                </div>
                <div>
                  <Label htmlFor="newPassword">New Password</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    className="mt-2 text-base lg:text-sm"
                  />
                </div>
                <div>
                  <Label htmlFor="confirmPassword">Confirm New Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="mt-2 text-base lg:text-sm"
                  />
                </div>
              </div>
              <div className="mt-4 flex justify-end">
                <Button
                  variant="destructive"
                  className="w-full sm:w-auto"
                  onClick={handleAdminPasswordReset}
                  disabled={isResettingPassword}
                >
                  {isResettingPassword ? "Resetting..." : "Reset User Password"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </PageContainer>
  );
}
