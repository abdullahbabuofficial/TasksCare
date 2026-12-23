import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Trophy, CheckCircle2, Lock, Sparkles, Truck, XCircle, Clock,
  Gift, Loader2, RefreshCw,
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
import { Icon3D } from "../../components/ui/icon-3d";
import { EmptyState } from "../../components/EmptyState";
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
  pending:  { label: "Pending review",      className: "bg-warning/10 text-warning-text border-warning/30",          icon: Clock },
  approved: { label: "Approved — preparing", className: "bg-info/10 text-info border-info/30",                   icon: CheckCircle2 },
  shipped:  { label: "Shipped",             className: "bg-success/10 text-success-text border-success/30",          icon: Truck },
  rejected: { label: "Rejected",            className: "bg-destructive/10 text-destructive-text border-destructive/30", icon: XCircle },
};

export function UserEvents() {
  const { user } = useApp();
  const [events, setEvents] = useState<PrizeEvent[]>([]);
  const [myClaims, setMyClaims] = useState<EventClaim[]>([]);
  const [completed, setCompleted] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"available" | "claims">("available");
  const hasLoadedRef = useRef(false);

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

  const refresh = useCallback(async (silent = false) => {
    if (!silent && !hasLoadedRef.current) {
      setLoading(true);
    }
    setRefreshing(true);
    if (!silent) {
      setLoadError(null);
    }
    try {
      const [evts, claims, count] = await Promise.all([
        fetchEventsRemote(),
        fetchMyEventClaimsRemote(),
        fetchMyApprovedTaskCountRemote(),
      ]);
      hasLoadedRef.current = true;
      setEvents(evts ?? []);
      setMyClaims(claims ?? []);
      setCompleted(count ?? 0);
      setLoadError(null);
    } catch (err) {
      if (!silent || !hasLoadedRef.current) {
        setLoadError(err instanceof Error ? err.message : "Could not load events");
      }
      if (!hasLoadedRef.current) {
        setEvents([]);
        setMyClaims([]);
        setCompleted(0);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    let intervalId: number | null = null;

    const startPolling = () => {
      if (intervalId !== null) return;
      intervalId = window.setInterval(() => {
        if (document.visibilityState === "visible") {
          void refresh(true);
        }
      }, 30000);
    };

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refresh(true);
        startPolling();
      } else {
        stopPolling();
      }
    };

    if (document.visibilityState === "visible") {
      startPolling();
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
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
      <Card className="gap-0 overflow-hidden rounded-2xl border border-slate-900/10 p-0 shadow-[0_20px_50px_-18px_rgba(10,22,40,0.48)] dark:border-white/[0.1] dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.72)]">
        <div className="relative overflow-hidden bg-gradient-to-br from-[#081224] via-[#0e2246] to-[#113163] p-5 text-white sm:p-7">
          {/* Subtle ambient radial light blooms (champagne gold + cobalt) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -right-16 size-72 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.18)_0%,rgba(251,191,36,0)_68%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 size-72 rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.22)_0%,rgba(59,130,246,0)_70%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-200/35 to-transparent"
          />

          <div className="relative flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/25 bg-amber-300/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-200">
                  <Sparkles className="size-3" aria-hidden="true" />
                  Events
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="on-hero"
                  className="h-auto min-h-11 [@media(pointer:fine)]:min-h-8 gap-1.5 rounded-full border-white/15 bg-white/[0.07] px-3 py-1.5 [@media(pointer:fine)]:px-2.5 [@media(pointer:fine)]:py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.14] hover:text-white"
                  onClick={() => void refresh()}
                  disabled={loading || refreshing}
                >
                  <RefreshCw className={cn("size-3", (loading || refreshing) && "animate-spin")} aria-hidden="true" />
                  Refresh
                </Button>
              </div>
              <h1 className="mt-3 text-xl font-bold leading-tight tracking-tight text-white sm:text-3xl">
                Complete tasks. Unlock real-world prizes.
              </h1>
              <p className="mt-2 max-w-lg text-xs leading-relaxed text-slate-300 sm:text-sm">
                Every approved task counts towards a milestone. Hit the threshold to claim the prize shipped to your door.
              </p>
            </div>
            <Icon3D
              icon={Trophy}
              variant="accent"
              size="lg"
              className="size-12 rounded-2xl sm:size-16 sm:rounded-[20px]"
              iconClassName="size-6 sm:size-8"
            />
          </div>

          <div className="relative mt-5 grid grid-cols-3 gap-2 sm:gap-3.5">
            <div className="min-w-0 rounded-xl border border-white/[0.1] bg-white/[0.06] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm sm:p-3.5">
              <p className="truncate text-[11px] font-semibold uppercase tracking-normal text-slate-300 sm:tracking-wider">
                Approved
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-white sm:text-2xl">
                {completed.toLocaleString()}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-white/[0.1] bg-white/[0.06] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm sm:p-3.5">
              <p className="truncate text-[11px] font-semibold uppercase tracking-normal text-slate-300 sm:tracking-wider">
                Prizes
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-amber-200 sm:text-2xl">
                {events.length}
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-white/[0.1] bg-white/[0.06] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm sm:p-3.5">
              <p className="truncate text-[11px] font-semibold uppercase tracking-normal text-slate-300 sm:tracking-wider">
                Claims
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-white sm:text-2xl">
                {myClaims.length}
              </p>
            </div>
          </div>

          {nextMilestone && (
            <div className="relative mt-4 rounded-xl border border-amber-300/20 bg-white/[0.05] p-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-sm sm:p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/90">
                    Next Milestone
                  </p>
                  <p className="mt-0.5 text-sm font-semibold text-white sm:text-base">
                    {nextMilestone.prizeName}
                    <span className="mt-0.5 block text-xs font-normal text-slate-300 sm:mt-0 sm:ml-2 sm:inline sm:text-sm">
                      {nextMilestone.thresholdTasks - completed} tasks to go
                    </span>
                  </p>
                </div>
                <Icon3D icon={Sparkles} variant="accent" size="sm" className="rounded-[10px]" />
              </div>
              <Progress
                value={(completed / nextMilestone.thresholdTasks) * 100}
                className="mt-3 h-2 bg-white/20 ring-1 ring-inset ring-white/10 [&>div]:bg-gradient-to-r [&>div]:from-amber-200 [&>div]:via-amber-300 [&>div]:to-amber-500"
              />
              <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
                <span className="text-slate-300">
                  {Math.round((completed / nextMilestone.thresholdTasks) * 100)}% complete
                </span>
                <span className="font-medium text-amber-200/95">
                  {completed.toLocaleString()} / {nextMilestone.thresholdTasks.toLocaleString()} tasks
                </span>
              </div>
            </div>
          )}
        </div>
      </Card>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "available" | "claims")}>
        <TabsList className="grid w-full max-w-sm grid-cols-2">
          <TabsTrigger value="available">Available Prizes</TabsTrigger>
          <TabsTrigger value="claims">
            My Claims {myClaims.length > 0 && <Badge variant="outline" className="ml-2 px-1.5 py-0 text-[11px]">{myClaims.length}</Badge>}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="available" className="mt-4">
          {loading && events.length === 0 ? (
            <div className="flex justify-center py-12 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : loadError && events.length === 0 ? (
            <Card className="gap-0 border-warning/40 bg-warning/10 p-8 text-center sm:p-10">
              <p className="text-sm text-warning-text">{loadError}</p>
              <Button className="mt-4" variant="outline" onClick={() => void refresh()}>
                Retry
              </Button>
            </Card>
          ) : events.length === 0 ? (
            <EmptyState
              bordered
              compact
              icon={Gift}
              title="No active prize events"
              description="No prize events are running right now. Check back soon."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {events.map((event) => {
                const claim = claimByEvent.get(event.id);
                const eligible = completed >= event.thresholdTasks;
                const pct = Math.min(100, Math.round((completed / event.thresholdTasks) * 100));
                return (
                  <Card key={event.id} className="gap-0 overflow-hidden rounded-xl flex flex-col">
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
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-slate-950/60 via-slate-950/20 to-transparent"
                      />
                      <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-1.5">
                        <Badge
                          variant="outline"
                          className="border-white/20 bg-slate-950/80 text-white backdrop-blur-md shadow-xs"
                        >
                          {event.thresholdTasks.toLocaleString()} tasks
                        </Badge>
                        {claim && (
                          <Badge
                            variant="outline"
                            className={cn(
                              STATUS_LABELS[claim.status].className,
                              "bg-card/95 backdrop-blur-md shadow-xs",
                            )}
                          >
                            {STATUS_LABELS[claim.status].label}
                          </Badge>
                        )}
                      </div>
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
                            <p className="text-destructive-text">Rejected: {claim.rejectionReason}</p>
                          ) : claim.status === "shipped" ? (
                            <p className="text-success-text">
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
          {loading && events.length === 0 && myClaims.length === 0 ? (
            <div className="flex justify-center py-12 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" />
            </div>
          ) : loadError && events.length === 0 && myClaims.length === 0 ? (
            <Card className="gap-0 border-warning/40 bg-warning/10 p-8 text-center sm:p-10">
              <p className="text-sm text-warning-text">{loadError}</p>
              <Button className="mt-4" variant="outline" onClick={() => void refresh()}>
                Retry
              </Button>
            </Card>
          ) : myClaims.length === 0 ? (
            <EmptyState
              bordered
              compact
              icon={Trophy}
              title="No claims yet"
              description="You haven't claimed any prizes yet. Hit a milestone and your claims will show up here."
              actionLabel="Browse prizes"
              onAction={() => setActiveTab("available")}
            />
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
                      <p className="mt-1 break-all text-xs font-mono text-success-text">Tracking: {claim.trackingId}</p>
                    )}
                    {claim.rejectionReason && (
                      <p className="mt-1 text-xs text-destructive-text">Reason: {claim.rejectionReason}</p>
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
        <DialogContent className="flex max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border/70 px-5 pt-5 pr-14 pb-4 text-left sm:px-6">
            <DialogTitle>Claim {claimTarget?.prizeName}</DialogTitle>
            <DialogDescription>
              Tell us where to ship your prize. The admin team will review and dispatch it.
            </DialogDescription>
          </DialogHeader>
          <form
            noValidate
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              void submitClaim();
            }}
          >
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
              <div className="space-y-1.5">
                <Label htmlFor="ship-name">Full name</Label>
                <Input
                  id="ship-name"
                  autoComplete="name"
                  enterKeyHint="next"
                  value={shipping.name}
                  onChange={(e) => setShipping((s) => ({ ...s, name: e.target.value }))}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ship-phone">Phone</Label>
                  <Input
                    id="ship-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    enterKeyHint="next"
                    value={shipping.phone}
                    onChange={(e) => setShipping((s) => ({ ...s, phone: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ship-country">Country</Label>
                  <Input
                    id="ship-country"
                    autoComplete="country-name"
                    enterKeyHint="next"
                    value={shipping.country}
                    onChange={(e) => setShipping((s) => ({ ...s, country: e.target.value }))}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ship-address">Address line</Label>
                <Input
                  id="ship-address"
                  autoComplete="street-address"
                  enterKeyHint="next"
                  value={shipping.address}
                  onChange={(e) => setShipping((s) => ({ ...s, address: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ship-city">City</Label>
                <Input
                  id="ship-city"
                  autoComplete="address-level2"
                  enterKeyHint="next"
                  value={shipping.city}
                  onChange={(e) => setShipping((s) => ({ ...s, city: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ship-notes">Notes (optional)</Label>
                <Textarea
                  id="ship-notes"
                  rows={3}
                  enterKeyHint="done"
                  value={shipping.notes}
                  onChange={(e) => setShipping((s) => ({ ...s, notes: e.target.value }))}
                />
              </div>
            </div>
            <DialogFooter className="shrink-0 flex-row items-center gap-2.5 border-t border-border/70 bg-muted/25 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom,0px))] sm:justify-end sm:px-6 dark:border-white/[0.08] dark:bg-white/[0.02]">
              <Button
                type="button"
                variant="outline"
                className="flex-1 sm:flex-none"
                onClick={closeClaimDialog}
                disabled={claimSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1 sm:flex-none" disabled={claimSubmitting}>
                {claimSubmitting ? "Submitting..." : "Submit claim"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
