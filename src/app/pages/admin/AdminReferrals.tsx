import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  DollarSign,
  RefreshCw,
  Save,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { SearchInput } from "../../components/ui/filter-bar";
import { Progress } from "../../components/ui/progress";
import { Skeleton } from "../../components/ui/skeleton";
import { Switch } from "../../components/ui/switch";
import { StatCard } from "../../components/StatCard";
import { EmptyState } from "../../components/EmptyState";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { toast } from "sonner";
import {
  fetchAdminReferralDirectory,
  fetchAdminReferralOverview,
  loadReferralCommissionSettings,
  saveReferralCommissionSettings,
  type AdminReferralDirectoryRow,
  type AdminReferralOverview,
} from "@/lib/api/referralApi";

const emptyOverview: AdminReferralOverview = {
  totalReferrals: 0,
  activeReferrers: 0,
  totalCommissionUsd: 0,
  level1Count: 0,
  level2Count: 0,
  level3Count: 0,
  profilesWithReferredBy: 0,
  missingMaterializedRows: 0,
  duplicateRelationshipGroups: 0,
  orphanReferralRows: 0,
  topReferrers: [],
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

const usd = (value: number) => `$${value.toFixed(2)}`;

export function AdminReferrals() {
  const [commissions, setCommissions] = useState({ level1: "20", level2: "5", level3: "2" });
  const [switchSettings, setSwitchSettings] = useState({
    enableReferral: true,
    enableLevel2: true,
    enableLevel3: true,
    fraudDetection: true,
  });
  const [overview, setOverview] = useState<AdminReferralOverview>(emptyOverview);
  const [directory, setDirectory] = useState<AdminReferralDirectoryRow[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isDirectoryLoading, setIsDirectoryLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const loadOverview = useCallback(async () => {
    const [settings, nextOverview] = await Promise.all([
      loadReferralCommissionSettings(),
      fetchAdminReferralOverview(),
    ]);

    setCommissions({
      level1: String(settings.level1_pct),
      level2: String(settings.level2_pct),
      level3: String(settings.level3_pct),
    });
    setSwitchSettings({
      enableReferral: settings.referral_enabled ?? true,
      enableLevel2: settings.level2_enabled ?? true,
      enableLevel3: settings.level3_enabled ?? true,
      fraudDetection: settings.fraud_detection ?? true,
    });
    setOverview(nextOverview);
  }, []);

  const loadDirectory = useCallback(async (term: string) => {
    setIsDirectoryLoading(true);
    try {
      setDirectory(await fetchAdminReferralDirectory(term, 100));
    } finally {
      setIsDirectoryLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      await Promise.all([loadOverview(), loadDirectory(search)]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load referral data";
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [loadDirectory, loadOverview, search]);

  useEffect(() => {
    void refreshAll();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void loadDirectory(search).catch((err) => {
        toast.error(err instanceof Error ? err.message : "Could not search referrals");
      });
    }, 300);
    return () => window.clearTimeout(handle);
  }, [loadDirectory, search]);

  const integrityOk =
    overview.missingMaterializedRows === 0 &&
    overview.duplicateRelationshipGroups === 0 &&
    overview.orphanReferralRows === 0;

  const levelTotal = Math.max(
    overview.level1Count + overview.level2Count + overview.level3Count,
    1,
  );

  const levelShares = useMemo(() => ({
    level1: (overview.level1Count / levelTotal) * 100,
    level2: (overview.level2Count / levelTotal) * 100,
    level3: (overview.level3Count / levelTotal) * 100,
  }), [levelTotal, overview.level1Count, overview.level2Count, overview.level3Count]);

  const buildSettingsPayload = () => ({
    level1_pct: Number.parseFloat(commissions.level1) || 0,
    level2_pct: Number.parseFloat(commissions.level2) || 0,
    level3_pct: Number.parseFloat(commissions.level3) || 0,
    referral_enabled: switchSettings.enableReferral,
    level2_enabled: switchSettings.enableLevel2,
    level3_enabled: switchSettings.enableLevel3,
    fraud_detection: switchSettings.fraudDetection,
  });

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const saved = await saveReferralCommissionSettings(buildSettingsPayload());
      setCommissions({
        level1: String(saved.level1_pct),
        level2: String(saved.level2_pct),
        level3: String(saved.level3_pct),
      });
      setSwitchSettings({
        enableReferral: saved.referral_enabled ?? true,
        enableLevel2: saved.level2_enabled ?? true,
        enableLevel3: saved.level3_enabled ?? true,
        fraudDetection: saved.fraud_detection ?? true,
      });
      await loadOverview();
      toast.success("Referral settings saved and audit logged");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save referral settings");
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    setIsSaving(true);
    try {
      const saved = await saveReferralCommissionSettings({
        level1_pct: 20,
        level2_pct: 5,
        level3_pct: 2,
        referral_enabled: true,
        level2_enabled: true,
        level3_enabled: true,
        fraud_detection: true,
      });
      setCommissions({
        level1: String(saved.level1_pct),
        level2: String(saved.level2_pct),
        level3: String(saved.level3_pct),
      });
      setSwitchSettings({
        enableReferral: saved.referral_enabled ?? true,
        enableLevel2: saved.level2_enabled ?? true,
        enableLevel3: saved.level3_enabled ?? true,
        fraudDetection: saved.fraud_detection ?? true,
      });
      setShowResetConfirm(false);
      await loadOverview();
      toast.success("Referral settings reset and audit logged");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reset referral settings");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={Users}
        title="Referrals"
        description="Manage audited referral rates, inspect payout health, and search the referral tree."
        action={(
          <Button variant="outline" className="gap-2" onClick={refreshAll} disabled={isLoading}>
            <RefreshCw className={`size-4 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        )}
      />

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive-text">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 tabular-nums">
        <StatCard
          icon={Users}
          label="Referral Rows"
          value={overview.totalReferrals.toString()}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={TrendingUp}
          label="Active Referrers"
          value={overview.activeReferrers.toString()}
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
        <StatCard
          icon={DollarSign}
          label="Commission Paid"
          value={usd(overview.totalCommissionUsd)}
          iconColor="text-accent-text"
          iconBgColor="bg-accent/10"
        />
        <StatCard
          icon={integrityOk ? ShieldCheck : AlertTriangle}
          label="Integrity"
          value={integrityOk ? "Clean" : "Review"}
          iconColor={integrityOk ? "text-success-text" : "text-warning-text"}
          iconBgColor={integrityOk ? "bg-success/10" : "bg-warning/10"}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <Card className="gap-0 p-4 sm:p-6">
            <div className="mb-6">
              <h2 className="text-base font-medium">Commission Structure</h2>
              <p className="text-sm text-muted-foreground">Changes are validated by the database and written to the audit log.</p>
            </div>
            <div className="space-y-6">
              {([
                { key: "level1" as const, label: "Level 1 Commission (%)", desc: "Direct referrals" },
                { key: "level2" as const, label: "Level 2 Commission (%)", desc: "Referrals of referrals" },
                { key: "level3" as const, label: "Level 3 Commission (%)", desc: "Extended network" },
              ]).map(({ key, label, desc }) => (
                <div key={key}>
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <Label htmlFor={key}>{label}</Label>
                      <p className="text-xs text-muted-foreground">{desc}</p>
                    </div>
                    <Input
                      id={key}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="100"
                      value={commissions[key]}
                      onChange={(e) => setCommissions({ ...commissions, [key]: e.target.value })}
                      className="w-24 shrink-0 text-base lg:text-sm"
                    />
                  </div>
                  <Progress value={Number.parseFloat(commissions[key]) || 0} className="mt-2" />
                </div>
              ))}
            </div>
          </Card>

          <Card className="gap-0 p-4 sm:p-6">
            <div className="mb-6">
              <h2 className="text-base font-medium">Referral Settings</h2>
            </div>
            <div className="space-y-4">
              {([
                { key: "enableReferral" as const, id: "referral-enable-program", label: "Enable Referral Program", desc: "Allow users to invite and earn commission" },
                { key: "enableLevel2" as const, id: "referral-enable-level2", label: "Level 2 Referrals", desc: "Enable sub-referral commission" },
                { key: "enableLevel3" as const, id: "referral-enable-level3", label: "Level 3 Referrals", desc: "Enable third-level referral commission" },
                { key: "fraudDetection" as const, id: "referral-fraud-detection", label: "Fraud Detection", desc: "Keep fraud controls enabled for referral monitoring" },
              ]).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <Label htmlFor={item.id} className="cursor-pointer font-medium">{item.label}</Label>
                    <p className="text-sm text-muted-foreground">{item.desc}</p>
                  </div>
                  <Switch
                    id={item.id}
                    aria-label={item.label}
                    checked={switchSettings[item.key]}
                    onCheckedChange={(v) => setSwitchSettings({ ...switchSettings, [item.key]: v })}
                  />
                </div>
              ))}
            </div>
          </Card>

          <Card className="gap-0 p-4 sm:p-6">
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2 className="text-base font-medium">Referral Directory</h2>
                <p className="text-sm text-muted-foreground">Search referred users or referrers by name or email.</p>
              </div>
              <SearchInput
                value={search}
                onValueChange={setSearch}
                placeholder="Search referrals..."
                className="w-full sm:w-72 sm:flex-none"
              />
            </div>

            {isDirectoryLoading ? (
              <div className="space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-lg" />
                ))}
              </div>
            ) : directory.length === 0 ? (
              <EmptyState
                compact
                icon={Users}
                title={search ? "No matching referral rows" : "No referral rows yet"}
                description={
                  search
                    ? "Try searching with a different user name or email."
                    : "Referral relationships will appear here once users invite others."
                }
              />
            ) : (
              <div className="divide-y rounded-lg border">
                {directory.map((row) => (
                  <div key={row.referralId} className="grid gap-3 p-4 lg:grid-cols-[1fr_auto_1fr_auto] lg:items-center">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{row.userName}</p>
                      <p className="truncate text-xs text-muted-foreground">{row.userEmail || row.userId}</p>
                    </div>
                    <div className="inline-flex w-fit rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold text-primary">
                      L{row.level}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{row.referrerName}</p>
                      <p className="truncate text-xs text-muted-foreground">{row.referrerEmail || row.referrerId}</p>
                    </div>
                    <div className="text-left lg:text-right">
                      <p className="text-sm font-semibold tabular-nums text-success-text">{usd(row.commissionsPaid)}</p>
                      <p className="text-xs text-muted-foreground">{usd(row.earningsFromUser)} earned</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          <Card className="gap-0 p-4 sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-medium">Integrity Health</h2>
              <p className="text-sm text-muted-foreground">Backfill and uniqueness protection status.</p>
            </div>
            <div className="space-y-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Profiles with referrer</span>
                <span className="font-semibold tabular-nums">{overview.profilesWithReferredBy}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Missing materialized rows</span>
                <span className={`font-semibold tabular-nums ${overview.missingMaterializedRows ? "text-warning-text" : "text-success-text"}`}>
                  {overview.missingMaterializedRows}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Duplicate groups</span>
                <span className={`font-semibold tabular-nums ${overview.duplicateRelationshipGroups ? "text-warning-text" : "text-success-text"}`}>
                  {overview.duplicateRelationshipGroups}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Orphan rows</span>
                <span className={`font-semibold tabular-nums ${overview.orphanReferralRows ? "text-warning-text" : "text-success-text"}`}>
                  {overview.orphanReferralRows}
                </span>
              </div>
            </div>
          </Card>

          <Card className="gap-0 p-4 sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-medium">Level Mix</h2>
            </div>
            <div className="space-y-4">
              {([
                { label: "Level 1", count: overview.level1Count, value: levelShares.level1 },
                { label: "Level 2", count: overview.level2Count, value: levelShares.level2 },
                { label: "Level 3", count: overview.level3Count, value: levelShares.level3 },
              ]).map((item) => (
                <div key={item.label}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{item.label}</span>
                    <span className="font-medium tabular-nums">{item.count}</span>
                  </div>
                  <Progress value={item.value} />
                </div>
              ))}
            </div>
          </Card>

          <Card className="gap-0 p-4 sm:p-6">
            <div className="mb-4">
              <h2 className="text-base font-medium">Top Referrers</h2>
            </div>
            {overview.topReferrers.length === 0 ? (
              <EmptyState
                compact
                icon={TrendingUp}
                title="No referrers yet"
                description="Top referrers will appear here as commissions are earned."
              />
            ) : (
              <div className="space-y-3">
                {overview.topReferrers.map((referrer, idx) => (
                  <div key={referrer.referrerId} className="flex items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        #{idx + 1}
                      </div>
                      <Avatar className="size-9">
                        <AvatarFallback>{initials(referrer.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{referrer.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{referrer.referrals} referrals</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold tabular-nums text-success-text">{usd(referrer.commissionUsd)}</p>
                      <p className="text-xs text-muted-foreground">paid</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={showResetConfirm}
        onOpenChange={setShowResetConfirm}
        title="Reset Referral Settings?"
        description="This resets referral rates to L1 20%, L2 5%, L3 2%, enables all referral levels, and writes an audit log row."
        confirmLabel="Reset to Default"
        onConfirm={handleConfirmReset}
      />

      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Button variant="outline" className="w-full sm:flex-1" onClick={() => setShowResetConfirm(true)} disabled={isSaving}>
          Reset to Default
        </Button>
        <Button className="w-full gap-2 sm:flex-1" onClick={handleSave} disabled={isSaving}>
          <Save className="size-4" />
          {isSaving ? "Saving..." : "Save Settings"}
        </Button>
      </div>
    </PageContainer>
  );
}
