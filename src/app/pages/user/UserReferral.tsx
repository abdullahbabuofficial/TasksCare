import { useState } from "react";
import { Copy, QrCode, Users, TrendingUp, Network } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { StatCard } from "../../components/StatCard";
import { TransactionItem } from "../../components/TransactionItem";
import { QRCodeDisplay } from "../../components/QRCodeDisplay";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../components/ui/dialog";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Badge } from "../../components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";
import { getRuntimePublicOrigin } from "@/lib/siteUrl";

export function UserReferral() {
  const { user, currency, referrals, transactions } = useApp();
  const [showQR, setShowQR] = useState(false);

  const referralLink = `${getRuntimePublicOrigin()}/ref/${user.id}`;
  const hasReferralLink = !!user.id;
  const referralCommissions = transactions.filter(
    (t) => t.userId === user.id && t.type === "commission"
  );

  const totalCommission = referralCommissions.reduce((sum, t) => sum + t.amountUSD, 0);

  // Referral network derived from the loaded referral tree
  const myNetwork = referrals.filter((r) => r.referrerId === user.id);
  const l1Referrals = myNetwork.filter((r) => r.level === 1);
  // Level 2: people referred by my L1 referrals
  const l2Referrals = referrals.filter(
    (r) => l1Referrals.some((l1) => l1.userId === r.referrerId) && r.level === 2
  );
  // Level 3: people referred by L2 referrals
  const l3Referrals = referrals.filter(
    (r) => l2Referrals.some((l2) => l2.userId === r.referrerId) && r.level === 3
  );

  const totalReferrals = l1Referrals.length + l2Referrals.length + l3Referrals.length;
  const totalNetworkEarnings = [...l1Referrals, ...l2Referrals, ...l3Referrals]
    .reduce((sum, r) => sum + r.earningsFromUser, 0);

  const handleCopy = () => {
    navigator.clipboard.writeText(referralLink);
    toast.success("Referral link copied!");
  };

  return (
    <div className="mx-auto w-full max-w-xl space-y-8 pb-20 md:max-w-2xl md:pb-6">
      {/* Hero Banner */}
      <Card className="overflow-hidden rounded-2xl border-border/60 shadow-lg ring-1 ring-black/5 dark:ring-white/10">
        <div className="relative bg-gradient-to-br from-primary via-primary/95 to-accent/90 px-6 py-8 text-primary-foreground sm:px-8 sm:py-9">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_80%_at_50%_-30%,rgba(255,255,255,0.2),transparent)]" />
          <div className="relative mx-auto max-w-lg text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] opacity-90">Referral program</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Invite friends & earn</h2>
            <p className="mt-3 text-sm leading-relaxed opacity-95 sm:text-[15px]">
              <span className="font-semibold">20%</span> on direct invites · <span className="font-semibold">5%</span> on L2 ·{" "}
              <span className="font-semibold">2%</span> on L3 — uncapped rewards.
            </p>
          </div>
        </div>
        <div className="border-t border-border/50 bg-muted/25 p-5 sm:p-6">
          <div className="mx-auto max-w-xl">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Input
                value={hasReferralLink ? referralLink : ""}
                readOnly
                className="h-11 flex-1 rounded-xl border-border/80 bg-background font-mono text-sm shadow-inner"
                placeholder="Sign in to get your referral link"
              />
              <div className="flex shrink-0 justify-center gap-2 sm:justify-end">
                <Button
                  onClick={handleCopy}
                  size="icon"
                  className="size-11 rounded-xl shadow-sm"
                  disabled={!hasReferralLink}
                  aria-label="Copy referral link"
                >
                  <Copy className="size-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="size-11 rounded-xl border-border/80 bg-background shadow-sm"
                  onClick={() => setShowQR(true)}
                  disabled={!hasReferralLink}
                  aria-label="Show QR code"
                >
                  <QrCode className="size-4" />
                </Button>
              </div>
            </div>
            {!hasReferralLink && (
              <p className="mt-3 text-center text-xs text-muted-foreground sm:text-left">
                Sign in to generate your personal referral link.
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          presentation="kpi"
          icon={Users}
          label="Total Referrals"
          value={totalReferrals.toString()}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          presentation="kpi"
          icon={Network}
          label="Network Earnings"
          value={
            currency === "USD"
              ? `$${totalNetworkEarnings.toFixed(2)}`
              : `৳${convertCurrency(totalNetworkEarnings, "USD", "BDT").toFixed(0)}`
          }
          iconColor="text-success"
          iconBgColor="bg-success/10"
        />
        <StatCard
          presentation="kpi"
          icon={TrendingUp}
          label="My Commission"
          value={
            currency === "USD"
              ? `$${totalCommission.toFixed(2)}`
              : `৳${convertCurrency(totalCommission, "USD", "BDT").toFixed(0)}`
          }
          iconColor="text-accent"
          iconBgColor="bg-accent/10"
        />
      </div>

      <Tabs defaultValue="network">
        <TabsList className="grid h-11 w-full grid-cols-2 rounded-xl bg-muted/60 p-1">
          <TabsTrigger value="network">My Network</TabsTrigger>
          <TabsTrigger value="history">Commission History</TabsTrigger>
        </TabsList>

        {/* Network Tree */}
        <TabsContent value="network" className="mt-4 space-y-4">
          {/* Commission Structure */}
          <Card className="p-4">
            <h3 className="mb-3 font-medium">Commission Tiers</h3>
            <div className="space-y-2">
              {[
                { level: "Level 1", desc: "Direct referrals", pct: "20%", color: "bg-primary/10 text-primary", count: l1Referrals.length },
                { level: "Level 2", desc: "Their referrals", pct: "5%", color: "bg-secondary/10 text-secondary", count: l2Referrals.length },
                { level: "Level 3", desc: "Third level", pct: "2%", color: "bg-warning/10 text-warning", count: l3Referrals.length },
              ].map((tier) => (
                <div key={tier.level} className="flex items-center justify-between rounded-lg border p-3">
                  <div className="flex items-center gap-3">
                    <div className={`rounded-full px-2 py-0.5 text-xs font-semibold ${tier.color}`}>{tier.pct}</div>
                    <div>
                      <p className="text-sm font-medium">{tier.level}</p>
                      <p className="text-xs text-muted-foreground">{tier.desc}</p>
                    </div>
                  </div>
                  <Badge variant="outline">{tier.count} people</Badge>
                </div>
              ))}
            </div>
          </Card>

          {/* L1 Network */}
          {l1Referrals.length > 0 && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-medium">Level 1 — Direct Referrals</h3>
                <Badge className="bg-primary/10 text-primary">{l1Referrals.length}</Badge>
              </div>
              <div className="space-y-2">
                {l1Referrals.map((ref) => (
                  <div key={ref.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <Avatar className="size-9">
                      <AvatarFallback className="bg-primary/10 text-primary text-sm">
                        {ref.userName.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                      <p className="text-sm font-medium">{ref.userName}</p>
                      <p className="text-xs text-muted-foreground">Joined {ref.joinedDate}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-success">
                        {currency === "USD"
                          ? `$${ref.commissionsEarned.toFixed(2)}`
                          : `৳${convertCurrency(ref.commissionsEarned, "USD", "BDT").toFixed(0)}`}
                      </p>
                      <p className="text-xs text-muted-foreground">earned</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* L2 Network */}
          {l2Referrals.length > 0 && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-medium">Level 2 — Sub Referrals</h3>
                <Badge className="bg-secondary/10 text-secondary">{l2Referrals.length}</Badge>
              </div>
              <div className="space-y-2">
                {l2Referrals.map((ref) => (
                  <div key={ref.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <Avatar className="size-9">
                      <AvatarFallback className="bg-secondary/10 text-secondary text-sm">
                        {ref.userName.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                      <p className="text-sm font-medium">{ref.userName}</p>
                      <p className="text-xs text-muted-foreground">Joined {ref.joinedDate}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-success">
                        {currency === "USD"
                          ? `$${ref.commissionsEarned.toFixed(2)}`
                          : `৳${convertCurrency(ref.commissionsEarned, "USD", "BDT").toFixed(0)}`}
                      </p>
                      <p className="text-xs text-muted-foreground">earned</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* L3 Network */}
          {l3Referrals.length > 0 && (
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-medium">Level 3 — Extended Network</h3>
                <Badge className="bg-warning/10 text-warning">{l3Referrals.length}</Badge>
              </div>
              <div className="space-y-2">
                {l3Referrals.map((ref) => (
                  <div key={ref.id} className="flex items-center gap-3 rounded-lg border p-3">
                    <Avatar className="size-9">
                      <AvatarFallback className="bg-warning/10 text-warning text-sm">
                        {ref.userName.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                      <p className="text-sm font-medium">{ref.userName}</p>
                      <p className="text-xs text-muted-foreground">Joined {ref.joinedDate}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-success">
                        {currency === "USD"
                          ? `$${ref.commissionsEarned.toFixed(2)}`
                          : `৳${convertCurrency(ref.commissionsEarned, "USD", "BDT").toFixed(0)}`}
                      </p>
                      <p className="text-xs text-muted-foreground">earned</p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {totalReferrals === 0 && (
            <Card className="p-8 text-center">
              <Users className="mx-auto size-12 text-muted-foreground" />
              <p className="mt-4 font-medium">No referrals yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Share your link and start earning referral commissions!
              </p>
              <Button className="mt-4" onClick={handleCopy}>
                <Copy className="mr-2 size-4" />
                Copy Referral Link
              </Button>
            </Card>
          )}
        </TabsContent>

        {/* Commission History */}
        <TabsContent value="history" className="mt-4">
          <Card className="p-4">
            <div className="mb-3 font-medium">Commission History</div>
            {referralCommissions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No commissions earned yet</p>
            ) : (
              <div className="space-y-2">
                {referralCommissions.map((commission) => (
                  <TransactionItem
                    key={commission.id}
                    {...commission}
                    amount={
                      currency === "USD"
                        ? commission.amountUSD
                        : convertCurrency(commission.amountUSD, "USD", "BDT")
                    }
                    currency={currency}
                  />
                ))}
              </div>
            )}
          </Card>
        </TabsContent>
      </Tabs>

      {/* QR Code Dialog */}
      <Dialog open={showQR} onOpenChange={setShowQR}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Referral QR Code</DialogTitle>
            <DialogDescription>
              Scan this QR code to share your referral link
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-4">
            <QRCodeDisplay value={referralLink} size={250} />
            <p className="text-center text-sm text-muted-foreground">
              Share this QR code with friends to earn commission
            </p>
            <Button onClick={handleCopy} className="gap-2">
              <Copy className="size-4" />
              Copy Link Instead
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
