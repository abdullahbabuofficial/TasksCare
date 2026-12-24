import { useState, useEffect, useCallback } from "react";
import { Copy, QrCode, Users, TrendingUp, Network, Share2 } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { TransactionItem } from "../../components/TransactionItem";
import { QRCodeDisplay } from "../../components/QRCodeDisplay";
import { EmptyState } from "../../components/EmptyState";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Badge } from "../../components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListSurface } from "../../components/ui/list-row";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency, formatMoney } from "@/lib/money";
import { toast } from "sonner";
import {
  loadReferralCommissionSettings,
  type ReferralCommissionSettings,
} from "@/lib/api/referralApi";
import { getRuntimePublicOrigin } from "@/lib/siteUrl";

const TIER_CONFIG = [
  { level: 1, label: "Direct referrals", accentBg: "bg-primary/10", accentFg: "text-primary", avatarBg: "bg-primary/10 text-primary" },
  { level: 2, label: "Their referrals", accentBg: "bg-success/10", accentFg: "text-success-text", avatarBg: "bg-success/10 text-success-text" },
  { level: 3, label: "Extended network", accentBg: "bg-warning/10", accentFg: "text-warning-text", avatarBg: "bg-warning/10 text-warning-text" },
] as const;

export function UserReferral() {
  const { user, currency, referrals, transactions, isDataLoading, dataLoadError, refreshData } = useApp();
  const [showQR, setShowQR] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settings, setSettings] = useState<ReferralCommissionSettings>({
    level1_pct: 20,
    level2_pct: 5,
    level3_pct: 2,
    referral_enabled: true,
    level2_enabled: true,
    level3_enabled: true,
    fraud_detection: true,
  });

  const loadSettings = useCallback(() => {
    setSettingsLoading(true);
    setSettingsError("");
    return loadReferralCommissionSettings()
      .then((s) => setSettings(s))
      .catch((err) => {
        setSettingsError(err instanceof Error ? err.message : "Could not load referral settings");
      })
      .finally(() => setSettingsLoading(false));
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const rates = {
    l1: settings.referral_enabled ? settings.level1_pct : 0,
    l2: settings.referral_enabled && settings.level2_enabled !== false ? settings.level2_pct : 0,
    l3: settings.referral_enabled && settings.level3_enabled !== false ? settings.level3_pct : 0,
  };

  const referralLink = user.referralCode
    && settings.referral_enabled !== false
    ? `${getRuntimePublicOrigin()}/ref/${user.referralCode}`
    : "";
  const hasReferralLink = referralLink.length > 0;

  const referralCommissions = transactions.filter(
    (t) =>
      t.userId === user.id &&
      t.type === "commission" &&
      (t.status === "completed" || t.status === "approved"),
  );
  const totalCommission = referralCommissions.reduce((sum, t) => sum + t.amountUSD, 0);

  const l1Referrals = referrals.filter((r) => r.level === 1);
  const l2Referrals = referrals.filter((r) => r.level === 2);
  const l3Referrals = referrals.filter((r) => r.level === 3);

  const totalReferrals = l1Referrals.length + l2Referrals.length + l3Referrals.length;
  const totalNetworkEarnings = [...l1Referrals, ...l2Referrals, ...l3Referrals].reduce(
    (sum, r) => sum + r.earningsFromUser,
    0,
  );

  const fmt = (usd: number) => formatMoney(usd, currency);

  const handleCopy = async () => {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = referralLink;
      ta.className = "fixed opacity-0 pointer-events-none";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    toast.success("Referral link copied!");
  };

  const handleShare = async () => {
    if (!hasReferralLink) return;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: "Join me on TasksCare",
          text: "Earn money by completing tasks. Use my referral link:",
          url: referralLink,
        });
      } catch {
        /* user cancelled */
      }
    } else {
      handleCopy();
    }
  };

  const tiersByLevel: Record<1 | 2 | 3, { tiers: typeof l1Referrals }> = {
    1: { tiers: l1Referrals },
    2: { tiers: l2Referrals },
    3: { tiers: l3Referrals },
  };

  return (
    <PageContainer variant="dashboard">
      {(dataLoadError || settingsError) && (
        <Card className="gap-0 border-warning/40 bg-warning/10 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-warning-text">
              {settingsError || dataLoadError}
            </p>
            <div className="flex gap-2">
              {settingsError && (
                <Button size="sm" variant="outline" onClick={() => void loadSettings()}>
                  Retry settings
                </Button>
              )}
              {dataLoadError && (
                <Button size="sm" variant="outline" onClick={refreshData}>
                  Retry data
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}
      {/* Hero share card */}
      <Card className="gap-0 overflow-hidden rounded-2xl border-border/60 p-0">
        <div className="relative bg-gradient-to-br from-primary via-primary to-primary-dark px-4 py-5 text-primary-foreground dark:from-[#1d4ed8] dark:via-[#1e40af] dark:to-[#172554] dark:text-white sm:px-7 sm:py-6">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_80%_at_50%_-30%,rgba(255,255,255,0.18),transparent)]" />
          <div className="relative mb-4">
            <h1 className="text-lg font-bold tracking-tight sm:text-2xl">
              Invite friends. Earn on 3 tiers.
            </h1>
            <p className="mt-1 text-xs opacity-85 sm:text-sm">
              Share your link to earn automatic commissions whenever your network completes tasks.
            </p>
          </div>
          <div className="relative grid grid-cols-3 gap-2 sm:gap-3">
            {[
              { label: "L1", pct: rates.l1, count: l1Referrals.length },
              { label: "L2", pct: rates.l2, count: l2Referrals.length },
              { label: "L3", pct: rates.l3, count: l3Referrals.length },
            ].map((tier) => (
              <div
                key={tier.label}
                className="rounded-xl border border-white/15 bg-white/10 p-2.5 text-center backdrop-blur sm:p-3"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider opacity-85">
                  {tier.label}
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">{tier.pct}%</p>
                <p className="text-[11px] opacity-85 tabular-nums">
                  {settingsLoading ? "..." : tier.count}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-border/50 bg-muted/25 p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              aria-label="Your referral link"
              value={hasReferralLink ? referralLink : ""}
              readOnly
              className="h-11 w-full border-border/80 bg-background font-mono text-base shadow-inner sm:flex-1 sm:text-sm"
              placeholder={
                settingsLoading
                  ? "Loading referral settings"
                  : settings.referral_enabled === false
                    ? "Referral program is currently unavailable"
                    : "Sign in for link"
              }
            />
            <div className="grid grid-cols-3 gap-2 sm:flex sm:shrink-0">
              <Button
                onClick={handleCopy}
                className="h-11 gap-1.5 px-2.5 text-xs font-medium shadow-sm sm:size-11 sm:px-0"
                disabled={!hasReferralLink}
                aria-label="Copy link"
                title="Copy link"
              >
                <Copy className="size-4 shrink-0" aria-hidden="true" />
                <span className="sm:sr-only">Copy</span>
              </Button>
              <Button
                variant="outline"
                className="h-11 gap-1.5 border-border/80 bg-background px-2.5 text-xs font-medium shadow-sm sm:size-11 sm:px-0"
                onClick={() => setShowQR(true)}
                disabled={!hasReferralLink}
                aria-label="Show QR code"
                title="QR code"
              >
                <QrCode className="size-4 shrink-0" aria-hidden="true" />
                <span className="sm:sr-only">QR</span>
              </Button>
              <Button
                variant="outline"
                className="h-11 gap-1.5 border-border/80 bg-background px-2.5 text-xs font-medium shadow-sm sm:size-11 sm:px-0"
                onClick={handleShare}
                disabled={!hasReferralLink}
                aria-label="Share"
                title="Share"
              >
                <Share2 className="size-4 shrink-0" aria-hidden="true" />
                <span className="sm:sr-only">Share</span>
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <KpiCard label="Referrals" value={totalReferrals.toString()} icon={Users} accent="primary" />
        <KpiCard label="Network" value={fmt(totalNetworkEarnings)} icon={Network} accent="success" />
        <div className="col-span-2 sm:col-span-1">
          <KpiCard label="Commission" value={fmt(totalCommission)} icon={TrendingUp} accent="accent" />
        </div>
      </div>

      <Tabs defaultValue="network">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="network">
            <Network className="size-3.5" />
            Network
          </TabsTrigger>
          <TabsTrigger value="history">
            <TrendingUp className="size-3.5" />
            History
          </TabsTrigger>
        </TabsList>

        <TabsContent value="network" className="mt-4 space-y-4">
          {/* Per-tier referral lists */}
          {([1, 2, 3] as const).map((level) => {
            const refs = tiersByLevel[level].tiers;
            const cfg = TIER_CONFIG[level - 1];
            if (refs.length === 0) return null;
            const pct = level === 1 ? rates.l1 : level === 2 ? rates.l2 : rates.l3;
            return (
              <div key={level} className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className={`flex size-7 shrink-0 items-center justify-center rounded-md ${cfg.accentBg} ${cfg.accentFg} text-[11px] font-bold`}>
                    L{level}
                  </span>
                  <h2 className="text-sm font-semibold">{cfg.label}</h2>
                  <Badge variant="outline" className={`ml-auto ${cfg.accentFg}`}>
                    {pct}% · {refs.length}
                  </Badge>
                </div>
                <ListSurface>
                  {refs.map((ref) => (
                    <div key={ref.id} className="flex items-center gap-3 px-4 py-3">
                      <Avatar className="size-9 shrink-0">
                        <AvatarFallback className={`${cfg.avatarBg} text-sm font-semibold`}>
                          {ref.userName.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{ref.userName}</p>
                        <p className="text-xs text-muted-foreground">{ref.joinedDate}</p>
                      </div>
                      <p className="text-sm font-semibold tabular-nums text-success-text">
                        {fmt(ref.commissionsEarned)}
                      </p>
                    </div>
                  ))}
                </ListSurface>
              </div>
            );
          })}

          {totalReferrals === 0 && (
            <EmptyState
              compact
              bordered
              icon={Users}
              title={isDataLoading ? "Loading referral network..." : "No referrals yet"}
              description="Share your referral link to start earning commissions across 3 tiers."
              actionLabel={hasReferralLink ? "Copy link" : undefined}
              onAction={hasReferralLink ? handleCopy : undefined}
            />
          )}
        </TabsContent>

        <TabsContent value="history" className="mt-4 space-y-3">
          {referralCommissions.length === 0 ? (
            <EmptyState
              compact
              bordered
              icon={TrendingUp}
              title="No commissions yet"
              description="Referral payouts appear here automatically when your invited friends complete tasks."
              actionLabel={hasReferralLink ? "Copy link" : undefined}
              onAction={hasReferralLink ? handleCopy : undefined}
            />
          ) : (
            <ListSurface>
              {referralCommissions.map((commission) => (
                <TransactionItem
                  key={commission.id}
                  {...commission}
                  flat
                  amount={
                    currency === "USD"
                      ? commission.amountUSD
                      : convertCurrency(commission.amountUSD, "USD", "BDT")
                  }
                  currency={currency}
                />
              ))}
            </ListSurface>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={showQR} onOpenChange={setShowQR}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Referral QR</DialogTitle>
            <DialogDescription>Scan to share your link</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4">
            <QRCodeDisplay value={referralLink} size={250} />
            <Button onClick={handleCopy} className="gap-2">
              <Copy className="size-4" />
              Copy link
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
