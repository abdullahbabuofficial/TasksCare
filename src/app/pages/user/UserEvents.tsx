import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Trophy, CheckCircle2, Lock, Sparkles, Truck, XCircle, Clock,
  Gift, ChevronRight, Loader2, RefreshCw,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Progress } from "../../components/ui/progress";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Textarea } from "../../components/ui/textarea";
import { PageContainer } from "../../components/ui/page-container";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "../../components/ui/dialog";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import {
  fetchEventsRemote, fetchMyEventClaimsRemote, fetchMyApprovedTaskCountRemote,
} from "@/lib/api/remoteData";
import { claimEventPrizeRemote } from "@/lib/api/mutationApi";
import type { EventClaim, EventClaimStatus, PrizeEvent } from "@/lib/models";
import { cn } from "@/lib/utils";

const STATUS_LABELS: Record<EventClaimStatus, { label: string; className: string; icon: typeof Clock }> = {
  pending:  { label: "Pending review",      className: "bg-warning/10 text-warning border-warning/30",          icon: Clock },
  approved: { label: "Approved — preparing", className: "bg-info/10 text-info border-info/30",                   icon: CheckCircle2 },
  shipped:  { label: "Shipped",             className: "bg-success/10 text-success border-success/30",          icon: Truck },
  rejected: { label: "Rejected",            className: "bg-destructive/10 text-destructive border-destructive/30", icon: XCircle },
};

export function UserEvents() {
  const { user } = useApp();
  const [events, setEvents] = useState<PrizeEvent[]>([]);
  const [myClaims, setMyClaims] = useState<EventClaim[]>([]);
  const [completed, setCompleted] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"available" | "claims">("available");

  // Claim dialog state
  const [claimTarget, setClaimTarget] = useState<PrizeEvent | null>(null);
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [shipping, setShipping] = useState({
    name: "",
    phone: "",
    address: "",
    city: "",
    country: "",
    notes: "",
  });

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [evts, claims, count] = await Promise.all([
        fetchEventsRemote(),
        fetchMyEventClaimsRemote(),
        fetchMyApprovedTaskCountRemote(),
      ]);
      setEvents(evts ?? []);
      setMyClaims(claims ?? []);
      setCompleted(count ?? 0);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load events");
      setEvents([]);
      setMyClaims([]);
      setCompleted(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const id = window.setInterval(() => {
      void refresh();
    }, 30000);
    return () => window.clearInterval(id);
  }, [refresh]);

  // Map of event_id → most relevant claim (non-rejected wins)
  const claimByEvent = useMemo(() => {
    const map = new Map<string, EventClaim>();
    for (const c of myClaims) {
      const existing = map.get(c.eventId);
      if (!existing) {
        map.set(c.eventId, c);
        continue;
      }
      // Prefer non-rejected; otherwise prefer more recent.
      if (existing.status === "rejected" && c.status !== "rejected") {
        map.set(c.eventId, c);
      }
    }
    return map;
  }, [myClaims]);

  const nextMilestone = useMemo(() => {
    const upcoming = events
      .filter((e) => e.thresholdTasks > completed && !claimByEvent.get(e.id))
      .sort((a, b) => a.thresholdTasks - b.thresholdTasks);
    return upcoming[0] ?? null;
  }, [events, completed, claimByEvent]);

  const openClaimDialog = (event: PrizeEvent) => {
    setClaimTarget(event);
    setShipping({
      name: user?.name ?? "",
      phone: user?.phone ?? "",
      address: user?.address ?? "",
      city: "",
      country: "",
      notes: "",
    });
  };

  const closeClaimDialog = () => {
    if (claimSubmitting) return;
    setClaimTarget(null);
  };

  const submitClaim = async () => {
    if (!claimTarget) return;
    if (shipping.name.trim().length < 2) {
      toast.error("Please enter your full name");
      return;
    }
    if (shipping.phone.trim().length < 4) {
      toast.error("Please enter a contact phone");
      return;
    }
    if (shipping.address.trim().length < 4) {
      toast.error("Please enter a shipping address");
      return;
    }
    if (shipping.city.trim().length < 2 || shipping.country.trim().length < 2) {
      toast.error("City and country are required");
      return;
    }

    setClaimSubmitting(true);
    try {
      await claimEventPrizeRemote(claimTarget.id, {
        shippingName: shipping.name.trim(),
        shippingPhone: shipping.phone.trim(),
        shippingAddress: shipping.address.trim(),
        shippingCity: shipping.city.trim(),
        shippingCountry: shipping.country.trim(),
        shippingNotes: shipping.notes.trim() || undefined,
      });
      toast.success(`Claim submitted for ${claimTarget.prizeName}. We'll review it shortly.`);
      setClaimTarget(null);
      await refresh();
      setActiveTab("claims");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not submit claim");
    } finally {
      setClaimSubmitting(false);
    }
  };

  return (
    <PageContainer variant="dashboard">
      {/* Header / progress strip */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-violet-700 via-fuchsia-600 to-rose-500 p-5 text-white sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/80">Events</p>
              <h2 className="mt-1 text-2xl font-semibold leading-tight sm:text-3xl">
                Complete tasks. Unlock real-world prizes.
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-white/85">
                Every approved task counts towards a milestone. Hit the threshold to claim the prize shipped to your door.
              </p>
            </div>
            <div className="flex size-14 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30 backdrop-blur-md sm:size-16">
              <Trophy className="size-7 sm:size-8" />
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              size="sm"
              variant="secondary"
              className="gap-2"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
              Refresh
            </Button>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-wider text-white/70">Approved Tasks</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums">{completed.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-wider text-white/70">Active Prizes</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums">{events.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-wider text-white/70">My Claims</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums">{myClaims.length}</p>
            </div>
          </div>

          {nextMilestone && (
            <div className="mt-5 rounded-xl border border-white/30 bg-white/10 p-3 backdrop-blur-sm sm:p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-white/70">Next Milestone</p>
                  <p className="mt-0.5 text-sm font-semibold sm:text-base">
                    {nextMilestone.prizeName}
                    <span className="ml-2 text-white/80">
                      ({nextMilestone.thresholdTasks - completed} tasks to go)
                    </span>
                  </p>
                </div>
                <Sparkles className="size-5 shrink-0" />
              </div>
              <Progress
                value={(completed / nextMilestone.thresholdTasks) * 100}
                className="mt-3 h-2 bg-white/25 [&>div]:bg-white"
              />
              <p className="mt-1 text-right text-[11px] text-white/85">
                {completed.toLocaleString()} / {nextMilestone.thresholdTasks.toLocaleString()} tasks
              </p>
            </div>
          )}
        </div>
      </Card>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "available" | "claims")}>
        <TabsList className="grid w-full max-w-sm grid-cols-2">
          <TabsTrigger value="available">Available Prizes</TabsTrigger>
          <TabsTrigger value="claims">
            My Claims {myClaims.length > 0 && <Badge variant="outline" className="ml-2 px-1.5 py-0 text-[10px]">{myClaims.length}</Badge>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="available" className="mt-4">
          {loading ? (
            <div className="flex justify-center py-12 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : loadError ? (
            <Card className="border-warning/40 bg-warning/10 p-10 text-center">
              <p className="text-sm text-warning">{loadError}</p>
              <Button className="mt-4" variant="outline" onClick={() => void refresh()}>
                Retry
              </Button>
            </Card>
          ) : events.length === 0 ? (
            <Card className="p-10 text-center">
              <Gift className="mx-auto size-10 text-muted-foreground/60" />
              <p className="mt-3 text-sm text-muted-foreground">
                No prize events are running right now. Check back soon.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {events.map((event) => {
                const claim = claimByEvent.get(event.id);
                const eligible = completed >= event.thresholdTasks;
                const pct = Math.min(100, Math.round((completed / event.thresholdTasks) * 100));
                return (
                  <Card key={event.id} className="overflow-hidden flex flex-col">
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                      {event.prizeImageUrl ? (
                        <img
                          src={event.prizeImageUrl}
                          alt={event.prizeName}
                          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.04]"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                          <Gift className="size-10" />
                        </div>
                      )}
                      <Badge
                        variant="outline"
                        className="absolute left-3 top-3 border-white/40 bg-black/45 text-white backdrop-blur-md"
                      >
                        {event.thresholdTasks.toLocaleString()} tasks
                      </Badge>
                      {claim && (
                        <Badge
                          variant="outline"
                          className={cn(
                            "absolute right-3 top-3 backdrop-blur-md",
                            STATUS_LABELS[claim.status].className,
                          )}
                        >
                          {STATUS_LABELS[claim.status].label}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-3 p-4">
                      <div>
                        <h3 className="font-semibold leading-tight">{event.prizeName}</h3>
                        {event.description && (
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground line-clamp-2">
                            {event.description}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Progress value={pct} className="h-1.5" />
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="tabular-nums">{completed.toLocaleString()} / {event.thresholdTasks.toLocaleString()}</span>
                          <span>{event.prizeValueUsd > 0 ? `~$${event.prizeValueUsd.toLocaleString()}` : ""}</span>
                        </div>
                      </div>

                      {claim ? (
                        <div className="rounded-lg border bg-muted/40 p-2.5 text-xs">
                          {claim.status === "rejected" && claim.rejectionReason ? (
                            <p className="text-destructive">Rejected: {claim.rejectionReason}</p>
                          ) : claim.status === "shipped" ? (
                            <p className="text-success">
                              Shipped{claim.trackingId ? ` — tracking ${claim.trackingId}` : ""}
                            </p>
                          ) : (
                            <p className="text-muted-foreground">
                              Submitted {new Date(claim.claimedAt).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      ) : eligible ? (
                        <Button className="mt-auto gap-1.5" onClick={() => openClaimDialog(event)}>
                          <Sparkles className="size-4" />
                          Claim Prize
                        </Button>
                      ) : (
                        <Button variant="outline" disabled className="mt-auto gap-1.5">
                          <Lock className="size-3.5" />
                          {(event.thresholdTasks - completed).toLocaleString()} tasks to unlock
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="claims" className="mt-4 space-y-3">
          {loading ? (
            <div className="flex justify-center py-12 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : loadError ? (
            <Card className="border-warning/40 bg-warning/10 p-10 text-center">
              <p className="text-sm text-warning">{loadError}</p>
              <Button className="mt-4" variant="outline" onClick={() => void refresh()}>
                Retry
              </Button>
            </Card>
          ) : myClaims.length === 0 ? (
            <Card className="p-10 text-center">
              <Trophy className="mx-auto size-10 text-muted-foreground/60" />
              <p className="mt-3 text-sm text-muted-foreground">
                You haven't claimed any prizes yet. Hit a milestone and your claims will show up here.
              </p>
              <Button variant="outline" className="mt-4 gap-2" onClick={() => setActiveTab("available")}>
                Browse prizes
                <ChevronRight className="size-3.5" />
              </Button>
            </Card>
          ) : (
            myClaims.map((claim) => {
              const Icon = STATUS_LABELS[claim.status].icon;
              return (
                <Card key={claim.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="size-16 shrink-0 overflow-hidden rounded-xl bg-muted">
                    {claim.prizeImageUrl ? (
                      <img src={claim.prizeImageUrl} alt={claim.prizeName} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <Gift className="size-6" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{claim.prizeName ?? "Prize"}</p>
                      <Badge variant="outline" className={STATUS_LABELS[claim.status].className}>
                        <Icon className="mr-1 size-3" />
                        {STATUS_LABELS[claim.status].label}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Submitted {new Date(claim.claimedAt).toLocaleString()}
                    </p>
                    {claim.shippingAddress && (
                      <p className="mt-1 text-xs text-muted-foreground line-clamp-1">
                        Ship to: {claim.shippingName}, {claim.shippingAddress}, {claim.shippingCity}, {claim.shippingCountry}
                      </p>
                    )}
                    {claim.trackingId && (
                      <p className="mt-1 break-all text-xs font-mono text-success">Tracking: {claim.trackingId}</p>
                    )}
                    {claim.rejectionReason && (
                      <p className="mt-1 text-xs text-destructive">Reason: {claim.rejectionReason}</p>
                    )}
                  </div>
                </Card>
              );
            })
          )}
        </TabsContent>
      </Tabs>

      {/* Claim shipping dialog */}
      <Dialog open={claimTarget !== null} onOpenChange={(open) => { if (!open) closeClaimDialog(); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Claim {claimTarget?.prizeName}</DialogTitle>
            <DialogDescription>
              Tell us where to ship your prize. The admin team will review and dispatch it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="ship-name">Full name</Label>
              <Input id="ship-name" autoComplete="name" value={shipping.name}
                onChange={(e) => setShipping((s) => ({ ...s, name: e.target.value }))} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="ship-phone">Phone</Label>
                <Input id="ship-phone" autoComplete="tel" value={shipping.phone}
                  onChange={(e) => setShipping((s) => ({ ...s, phone: e.target.value }))} />
              </div>
              <div>
                <Label htmlFor="ship-country">Country</Label>
                <Input id="ship-country" autoComplete="country-name" value={shipping.country}
                  onChange={(e) => setShipping((s) => ({ ...s, country: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label htmlFor="ship-address">Address line</Label>
              <Input id="ship-address" autoComplete="street-address" value={shipping.address}
                onChange={(e) => setShipping((s) => ({ ...s, address: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="ship-city">City</Label>
              <Input id="ship-city" autoComplete="address-level2" value={shipping.city}
                onChange={(e) => setShipping((s) => ({ ...s, city: e.target.value }))} />
            </div>
            <div>
              <Label htmlFor="ship-notes">Notes (optional)</Label>
              <Textarea id="ship-notes" rows={3} value={shipping.notes}
                onChange={(e) => setShipping((s) => ({ ...s, notes: e.target.value }))} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeClaimDialog} disabled={claimSubmitting}>
              Cancel
            </Button>
            <Button onClick={() => void submitClaim()} disabled={claimSubmitting}>
              {claimSubmitting ? "Submitting..." : "Submit claim"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
