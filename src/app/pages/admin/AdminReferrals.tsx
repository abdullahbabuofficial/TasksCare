import { useState, useEffect } from "react";
import { Users, DollarSign, TrendingUp, Save } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Switch } from "../../components/ui/switch";
import { Progress } from "../../components/ui/progress";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { PageHeader } from "../../components/ui/page-header";
import { toast } from "sonner";
import { useApp } from "../../contexts/AppContext";
import {
  saveReferralCommissionSettings,
  loadReferralCommissionSettings,
} from "@/lib/api/mutationApi";

export function AdminReferrals() {
  const { transactions, profiles } = useApp();

  // ✅ FIX #24: Fully controlled commission inputs
  const [commissions, setCommissions] = useState({ level1: "20", level2: "5", level3: "2" });
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [switchSettings, setSwitchSettings] = useState({
    enableReferral: true,
    enableLevel2: true,
    enableLevel3: true,
    fraudDetection: true,
  });

  // Load persisted commission settings on mount
  useEffect(() => {
    loadReferralCommissionSettings()
      .then((s) => {
        setCommissions({
          level1: String(s.level1_pct),
          level2: String(s.level2_pct),
          level3: String(s.level3_pct),
        });
        setSwitchSettings({
          enableReferral:  s.referral_enabled  ?? true,
          enableLevel2:    s.level2_enabled    ?? true,
          enableLevel3:    s.level3_enabled    ?? true,
          fraudDetection:  s.fraud_detection   ?? true,
        });
      })
      .catch(() => { /* fallback to defaults already in state */ });
  }, []);

  // Platform-wide KPI stats derived from profiles (admin scope loads all profiles)
  // profiles with a referredBy value = users who were referred
  const referredProfiles = profiles.filter((p) => !!p.referredBy);
  const totalReferrals = referredProfiles.length;
  const activeReferrers = new Set(referredProfiles.map((p) => p.referredBy!)).size;
  const commissionPaid = transactions
    .filter((t) => t.type === "commission")
    .reduce((s, t) => s + t.amountUSD, 0);

  // Top referrers: count how many profiles each referrer brought in
  const referralCountById = referredProfiles.reduce((acc, p) => {
    const rid = p.referredBy!;
    acc[rid] = (acc[rid] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const topReferrers = Object.entries(referralCountById)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([referrerId, count]) => {
      const profile = profiles.find((p) => p.id === referrerId);
      const earnings = transactions
        .filter((t) => t.userId === referrerId && t.type === "commission")
        .reduce((s, t) => s + t.amountUSD, 0);
      return {
        name: profile?.name ?? `User ${referrerId.slice(0, 6)}`,
        referrals: count,
        earnings,
        avatar: profile?.name?.charAt(0) ?? "?",
      };
    });

  const handleSave = async () => {
    try {
      await saveReferralCommissionSettings({
        level1_pct: parseFloat(commissions.level1) || 0,
        level2_pct: parseFloat(commissions.level2) || 0,
        level3_pct: parseFloat(commissions.level3) || 0,
        referral_enabled:  switchSettings.enableReferral,
        level2_enabled:    switchSettings.enableLevel2,
        level3_enabled:    switchSettings.enableLevel3,
        fraud_detection:   switchSettings.fraudDetection,
      });
      toast.success(`Referral settings saved — L1: ${commissions.level1}%, L2: ${commissions.level2}%, L3: ${commissions.level3}%`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save settings");
    }
  };

  const handleConfirmReset = async () => {
    const defaults = { level1: "20", level2: "5", level3: "2" };
    setCommissions(defaults);
    try {
      await saveReferralCommissionSettings({
        level1_pct: 20, level2_pct: 5, level3_pct: 2,
        referral_enabled: true, level2_enabled: true, level3_enabled: true, fraud_detection: true,
      });
    } catch { /* silently ignore — UI already reset */ }
    toast.success("Referral settings reset to default");
    setShowResetConfirm(false);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-20 md:pb-6">
      <PageHeader
        eyebrow="Admin"
        title="Referrals"
        description="Tune three-level commission rates, inspect referral trees, and monitor payout performance."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div><p className="text-xs text-muted-foreground">Total Referrals</p><p className="mt-2 text-2xl font-semibold">{totalReferrals}</p></div>
            <Users className="size-8 text-primary" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div><p className="text-xs text-muted-foreground">Active Referrers</p><p className="mt-2 text-2xl font-semibold">{activeReferrers}</p></div>
            <TrendingUp className="size-8 text-success" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div><p className="text-xs text-muted-foreground">Commission Paid</p><p className="mt-2 text-2xl font-semibold">${commissionPaid.toFixed(2)}</p></div>
            <DollarSign className="size-8 text-accent" />
          </div>
        </Card>
      </div>

      <Card className="p-6">
        <div className="mb-6">
          <h3 className="font-medium">Commission Structure</h3>
          <p className="text-sm text-muted-foreground">Configure multi-level referral commission rates</p>
        </div>
        <div className="space-y-6">
          {([
            { key: "level1" as const, label: "Level 1 Commission (%)", desc: "Direct referrals" },
            { key: "level2" as const, label: "Level 2 Commission (%)", desc: "Referrals of referrals" },
            { key: "level3" as const, label: "Level 3 Commission (%)", desc: "Extended network" },
          ]).map(({ key, label, desc }) => (
            <div key={key}>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor={key}>{label}</Label>
                  <p className="text-xs text-muted-foreground">{desc}</p>
                </div>
                <Input
                  id={key}
                  type="number"
                  min="0"
                  max="100"
                  value={commissions[key]}
                  onChange={(e) => setCommissions({ ...commissions, [key]: e.target.value })}
                  className="w-24"
                />
              </div>
              <Progress value={parseFloat(commissions[key]) || 0} className="mt-2" />
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-6"><h3 className="font-medium">Referral Settings</h3></div>
        <div className="space-y-4">
          {([
            { key: "enableReferral" as const, label: "Enable Referral Program", desc: "Allow users to invite and earn commission" },
            { key: "enableLevel2" as const, label: "Level 2 Referrals", desc: "Enable sub-referral commission" },
            { key: "enableLevel3" as const, label: "Level 3 Referrals", desc: "Enable third-level referral commission" },
            { key: "fraudDetection" as const, label: "Fraud Detection", desc: "Block fake referral accounts" },
          ]).map((item) => (
            <div key={item.label} className="flex items-center justify-between">
              <div>
                <p className="font-medium">{item.label}</p>
                <p className="text-sm text-muted-foreground">{item.desc}</p>
              </div>
              <Switch
                checked={switchSettings[item.key]}
                onCheckedChange={(v) => setSwitchSettings({ ...switchSettings, [item.key]: v })}
              />
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-4"><h3 className="font-medium">Top Referrers</h3></div>
        <div className="space-y-3">
          {topReferrers.map((referrer, idx) => (
            <div key={idx} className="flex items-center justify-between rounded-lg border p-3">
              <div className="flex items-center gap-3">
                <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">#{idx + 1}</div>
                <Avatar><AvatarFallback>{referrer.avatar}</AvatarFallback></Avatar>
                <div>
                  <p className="font-medium">{referrer.name}</p>
                  <p className="text-xs text-muted-foreground">{referrer.referrals} referrals</p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-semibold text-success">${referrer.earnings.toFixed(2)}</p>
                <p className="text-xs text-muted-foreground">earned</p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* ✅ FIX #11: AlertDialog instead of window.confirm */}
      <ConfirmDialog
        open={showResetConfirm}
        onOpenChange={setShowResetConfirm}
        title="Reset Commission Settings?"
        description="This will reset all referral commission percentages back to default values (L1: 20%, L2: 5%, L3: 2%). Any custom settings will be lost."
        confirmLabel="Reset to Default"
        onConfirm={handleConfirmReset}
      />

      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" onClick={() => setShowResetConfirm(true)}>Reset to Default</Button>
        <Button className="flex-1 gap-2" onClick={handleSave}><Save className="size-4" />Save Settings</Button>
      </div>
    </div>
  );
}