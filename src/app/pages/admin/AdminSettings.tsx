import { useState } from "react";
import { Settings, DollarSign, Globe, Bell, Shield, Save, RotateCcw } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Separator } from "../../components/ui/separator";
import { toast } from "sonner";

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
  level1Commission: "20",
  level2Commission: "5",
  level3Commission: "2",
  maintenanceMode: false,
  newUserRegistration: true,
  agentUpgradeRequests: true,
};

type SettingsState = typeof DEFAULTS;

export function AdminSettings() {
  const [settings, setSettings] = useState<SettingsState>({ ...DEFAULTS });
  const [hasChanges, setHasChanges] = useState(false);

  const update = <K extends keyof SettingsState>(key: K, value: SettingsState[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setHasChanges(true);
  };

  const handleSave = () => {
    toast.success(
      `Settings saved — Rate: 1 USD = ${settings.exchangeRate} BDT | Min Withdraw: $${settings.minWithdraw} | L1: ${settings.level1Commission}%`
    );
    setHasChanges(false);
  };

  const handleReset = () => {
    setSettings({ ...DEFAULTS });
    setHasChanges(false);
    toast.success("System settings reset to default values");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-20 md:pb-6">
      <Card className="p-6">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-primary/10 p-2 text-primary">
              <Settings className="size-6" />
            </div>
            <div>
              <h2 className="font-semibold">System Settings</h2>
              <p className="text-sm text-muted-foreground">Configure platform-wide settings</p>
            </div>
          </div>
          {hasChanges && (
            <span className="text-xs text-warning font-medium px-2 py-1 rounded-full bg-warning/10">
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
                    value={settings.minWithdraw}
                    onChange={(e) => update("minWithdraw", e.target.value)}
                    className="mt-2"
                  />
                </div>
                <div>
                  <Label htmlFor="maxWithdraw">Maximum Withdrawal (USD)</Label>
                  <Input
                    id="maxWithdraw"
                    type="number"
                    value={settings.maxWithdraw}
                    onChange={(e) => update("maxWithdraw", e.target.value)}
                    className="mt-2"
                  />
                </div>
                <div>
                  <Label htmlFor="withdrawalFee">Withdrawal Fee (%)</Label>
                  <Input
                    id="withdrawalFee"
                    type="number"
                    value={settings.withdrawalFee}
                    onChange={(e) => update("withdrawalFee", e.target.value)}
                    className="mt-2"
                  />
                </div>
                <div>
                  <Label htmlFor="minDeposit">Minimum Deposit (USD)</Label>
                  <Input
                    id="minDeposit"
                    type="number"
                    value={settings.minDeposit}
                    onChange={(e) => update("minDeposit", e.target.value)}
                    className="mt-2"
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
                  <Input id="baseCurrency" value="USD" disabled className="mt-2 opacity-60" />
                </div>
                <div>
                  <Label htmlFor="displayCurrency">Display Currency</Label>
                  <Input
                    id="displayCurrency"
                    value={settings.displayCurrency}
                    onChange={(e) => update("displayCurrency", e.target.value)}
                    className="mt-2"
                  />
                </div>
                <div>
                  <Label htmlFor="exchangeRate">USD → BDT Rate</Label>
                  <Input
                    id="exchangeRate"
                    type="number"
                    value={settings.exchangeRate}
                    onChange={(e) => update("exchangeRate", e.target.value)}
                    className="mt-2"
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="text-sm font-medium">Auto Update Rate</p>
                    <p className="text-xs text-muted-foreground">Fetch rate from API daily</p>
                  </div>
                  <Switch
                    checked={settings.autoUpdateRate}
                    onCheckedChange={(v) => update("autoUpdateRate", v)}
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
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">Max Daily Tasks per User</p>
                  <p className="text-xs text-muted-foreground">Tasks a user can complete per day</p>
                </div>
                <Input
                  type="number"
                  value={settings.maxDailyTasks}
                  onChange={(e) => update("maxDailyTasks", e.target.value)}
                  className="w-24"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">Task Review Period (hrs)</p>
                  <p className="text-xs text-muted-foreground">Hours before auto-approve</p>
                </div>
                <Input
                  type="number"
                  value={settings.reviewPeriod}
                  onChange={(e) => update("reviewPeriod", e.target.value)}
                  className="w-24"
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">Allow User Task Creation</p>
                  <p className="text-xs text-muted-foreground">Users can post their own tasks</p>
                </div>
                <Switch
                  checked={settings.allowUserTasks}
                  onCheckedChange={(v) => update("allowUserTasks", v)}
                />
              </div>
            </div>
          </div>

          <Separator />

          {/* ── Referral Commission ── */}
          <div>
            <h3 className="mb-4 flex items-center gap-2 font-medium">
              <Bell className="size-5 text-primary" />
              Referral Commission
            </h3>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="level1">Level 1 (%)</Label>
                <Input
                  id="level1"
                  type="number"
                  value={settings.level1Commission}
                  onChange={(e) => update("level1Commission", e.target.value)}
                  className="mt-2"
                />
                <p className="mt-1 text-xs text-muted-foreground">Direct referral</p>
              </div>
              <div>
                <Label htmlFor="level2">Level 2 (%)</Label>
                <Input
                  id="level2"
                  type="number"
                  value={settings.level2Commission}
                  onChange={(e) => update("level2Commission", e.target.value)}
                  className="mt-2"
                />
                <p className="mt-1 text-xs text-muted-foreground">Referral's referral</p>
              </div>
              <div>
                <Label htmlFor="level3">Level 3 (%)</Label>
                <Input
                  id="level3"
                  type="number"
                  value={settings.level3Commission}
                  onChange={(e) => update("level3Commission", e.target.value)}
                  className="mt-2"
                />
                <p className="mt-1 text-xs text-muted-foreground">Extended network</p>
              </div>
            </div>
          </div>

          <Separator />

          {/* ── System Status ── */}
          <div>
            <h3 className="mb-4 font-medium">System Status</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">Maintenance Mode</p>
                  <p className="text-xs text-muted-foreground">Disable all user access</p>
                </div>
                <Switch
                  checked={settings.maintenanceMode}
                  onCheckedChange={(v) => update("maintenanceMode", v)}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">New User Registration</p>
                  <p className="text-xs text-muted-foreground">Allow new user signups</p>
                </div>
                <Switch
                  checked={settings.newUserRegistration}
                  onCheckedChange={(v) => update("newUserRegistration", v)}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">Agent Upgrade Requests</p>
                  <p className="text-xs text-muted-foreground">Accept new agent applications</p>
                </div>
                <Switch
                  checked={settings.agentUpgradeRequests}
                  onCheckedChange={(v) => update("agentUpgradeRequests", v)}
                />
              </div>
            </div>
          </div>

          {/* ── Action Buttons ── */}
          <div className="flex gap-3 pt-2">
            <Button variant="outline" className="flex-1 gap-2" onClick={handleReset}>
              <RotateCcw className="size-4" />
              Reset to Default
            </Button>
            <Button className="flex-1 gap-2" onClick={handleSave}>
              <Save className="size-4" />
              Save Changes
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
