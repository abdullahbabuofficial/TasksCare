/**
 * AdminSupport
 * ------------
 * Operations dashboard for the support system. Surfaces:
 *
 *   - KPI cards (open total, urgent open, unassigned, resolved in window).
 *   - Average first-response and resolution times.
 *   - Status + priority breakdown (in-window).
 *   - Top consultants table (assigned / resolved / avg first response).
 *   - Recent open tickets ranked by last_message_at.
 *
 * Backed by two SECURITY DEFINER RPCs in
 * `supabase/migrations/20260502222000_support_analytics_rpcs.sql`. RLS on
 * the underlying tables already restricts who can SELECT, so even direct
 * data falls under admin/consultant scope.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Inbox,
  LifeBuoy,
  RefreshCw,
  Timer,
  TrendingUp,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { StatCard } from "../../components/StatCard";
import {
  fetchSupportAnalyticsConsultants,
  fetchSupportAnalyticsSummary,
  listAllOpenSupportTickets,
  type SupportAnalyticsSummary,
  type SupportConsultantRow,
  type SupportTicket,
} from "@/lib/api/supportApi";
import { cn } from "@/lib/utils";

const WINDOWS: { value: number; label: string }[] = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  pending_user: "Awaiting user",
  pending_staff: "Awaiting staff",
  resolved: "Resolved",
  closed: "Closed",
};

const STATUS_TONE: Record<string, string> = {
  open: "bg-primary/10 text-primary",
  pending_user: "bg-warning/15 text-warning-text",
  pending_staff: "bg-accent/15 text-accent-text",
  resolved: "bg-success/10 text-success-text",
  closed: "bg-muted text-muted-foreground",
};

const PRIORITY_TONE: Record<string, string> = {
  low: "bg-muted text-muted-foreground",
  normal: "bg-primary/10 text-primary",
  high: "bg-warning/15 text-warning-text",
  urgent: "bg-destructive/15 text-destructive-text",
};

function fmtDuration(secs: number | null | undefined): string {
  if (secs === null || secs === undefined || !Number.isFinite(secs)) return "—";
  if (secs < 60) return `${Math.round(secs)} sec`;
  const m = secs / 60;
  if (m < 60) return `${m.toFixed(1)} min`;
  const h = m / 60;
  if (h < 24) return `${h.toFixed(1)} h`;
  return `${(h / 24).toFixed(1)} d`;
}

function fmtRelative(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const diffMs = Date.now() - d.getTime();
  if (diffMs < 60_000) return "just now";
  const m = Math.floor(diffMs / 60_000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export function AdminSupport() {
  const [windowDays, setWindowDays] = useState(30);
  const [summary, setSummary] = useState<SupportAnalyticsSummary | null>(null);
  const [consultants, setConsultants] = useState<SupportConsultantRow[]>([]);
  const [openTickets, setOpenTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(async () => {
    setRefreshing(true);
    setLoadError(null);
    try {
      const [s, c, o] = await Promise.all([
        fetchSupportAnalyticsSummary(windowDays),
        fetchSupportAnalyticsConsultants(windowDays, 20),
        listAllOpenSupportTickets(50),
      ]);
      setSummary(s);
      setConsultants(c);
      setOpenTickets(o);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load analytics";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [windowDays]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  const statusEntries = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.by_status).sort((a, b) => Number(b[1]) - Number(a[1]));
  }, [summary]);

  const priorityEntries = useMemo(() => {
    if (!summary) return [];
    return Object.entries(summary.by_priority).sort((a, b) => Number(b[1]) - Number(a[1]));
  }, [summary]);

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        title="Support analytics"
        description="Live metrics for the consultant desk. Open tickets, response times, and team load."
      />

      {loadError && !loading && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Failed to load support analytics</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button size="sm" variant="outline" onClick={() => void reload()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Window picker + refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Analytics time window"
          className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-card p-1"
        >
          {WINDOWS.map((w) => (
            <Button
              key={w.value}
              type="button"
              size="sm"
              variant={windowDays === w.value ? "default" : "ghost"}
              aria-pressed={windowDays === w.value}
              onClick={() => setWindowDays(w.value)}
              className="h-10 text-xs md:h-8"
            >
              {w.label}
            </Button>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void reload()}
          disabled={refreshing}
        >
          <RefreshCw className={cn("size-3.5 mr-1.5", refreshing && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          icon={Inbox}
          label="Open tickets"
          value={loading ? "…" : (summary?.open_total ?? 0)}
          presentation="kpi"
        />
        <StatCard
          icon={AlertTriangle}
          label="Urgent open"
          value={loading ? "…" : (summary?.urgent_open ?? 0)}
          presentation="kpi"
          iconColor="text-destructive-text"
          iconBgColor="bg-destructive/10"
        />
        <StatCard
          icon={LifeBuoy}
          label="Unassigned"
          value={loading ? "…" : (summary?.unassigned_open ?? 0)}
          presentation="kpi"
          iconColor="text-warning-text"
          iconBgColor="bg-warning/15"
        />
        <StatCard
          icon={CheckCircle2}
          label={`Resolved · ${windowDays}d`}
          value={loading ? "…" : (summary?.resolved_window ?? 0)}
          presentation="kpi"
          iconColor="text-success-text"
          iconBgColor="bg-success/10"
        />
      </div>

      {/* Response time + breakdown */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <Timer className="size-4 text-primary" />
            <h3 className="text-sm font-semibold">Response &amp; resolution</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border/60 p-3">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Avg first response
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums">
                {loading ? "…" : fmtDuration(summary?.avg_first_response_secs)}
              </div>
            </div>
            <div className="rounded-lg border border-border/60 p-3">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                Avg resolution
              </div>
              <div className="mt-1 text-lg font-semibold tabular-nums">
                {loading ? "…" : fmtDuration(summary?.avg_resolution_secs)}
              </div>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Window: last {windowDays} days. First response measures time between ticket
            creation and the first non-internal consultant message.
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="size-4 text-primary" />
            <h3 className="text-sm font-semibold">Tickets by status</h3>
          </div>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : statusEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground">No tickets yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {statusEntries.map(([key, value]) => (
                <li key={key} className="flex items-center justify-between gap-3">
                  <span
                    className={cn(
                      "inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-medium",
                      STATUS_TONE[key] ?? "bg-muted text-muted-foreground",
                    )}
                  >
                    {STATUS_LABEL[key] ?? key}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">{Number(value)}</span>
                </li>
              ))}
            </ul>
          )}
          {priorityEntries.length > 0 && (
            <>
              <div className="my-3 h-px bg-border" />
              <h4 className="text-xs font-semibold mb-1.5 text-muted-foreground">
                Open by priority
              </h4>
              <ul className="space-y-1">
                {priorityEntries.map(([key, value]) => (
                  <li key={key} className="flex items-center justify-between gap-3">
                    <span
                      className={cn(
                        "inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-medium uppercase tracking-wider",
                        PRIORITY_TONE[key] ?? "bg-muted text-muted-foreground",
                      )}
                    >
                      {key}
                    </span>
                    <span className="text-sm font-semibold tabular-nums">{Number(value)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      {/* Top consultants */}
      <Card className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <Users className="size-4 text-primary" />
          <h3 className="text-sm font-semibold">Top consultants · {windowDays}d</h3>
        </div>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : consultants.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No consultant activity in this window.
          </p>
        ) : (
          <>
            {/* Mobile consultant cards */}
            <div className="space-y-2.5 md:hidden">
              {consultants.map((c) => (
                <div key={c.consultant_id} className="space-y-2 rounded-lg border border-border/60 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.full_name ?? "—"}</p>
                    <p className="break-all text-xs text-muted-foreground">{c.email ?? c.consultant_id}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
                    <div className="rounded-md bg-muted/50 p-2">
                      <p className="font-semibold">{c.assigned_count}</p>
                      <p className="text-[11px] text-muted-foreground">Assigned</p>
                    </div>
                    <div className="rounded-md bg-muted/50 p-2">
                      <p className={cn("font-semibold", c.resolved_count > 0 && "text-success-text")}>
                        {c.resolved_count}
                      </p>
                      <p className="text-[11px] text-muted-foreground">Resolved</p>
                    </div>
                    <div className="rounded-md bg-muted/50 p-2">
                      <p className="font-semibold">{fmtDuration(c.avg_first_response_secs)}</p>
                      <p className="text-[11px] text-muted-foreground">1st Reply</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Tablet & desktop consultants table */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Top consultants table"
              className="hidden overflow-x-auto overscroll-x-contain -mx-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 md:block"
            >
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-left border-b border-border">
                    <th className="px-4 py-2 text-xs font-semibold text-muted-foreground">
                      Consultant
                    </th>
                    <th className="px-2 py-2 text-xs font-semibold text-muted-foreground text-right">
                      Assigned
                    </th>
                    <th className="px-2 py-2 text-xs font-semibold text-muted-foreground text-right">
                      Resolved
                    </th>
                    <th className="px-4 py-2 text-xs font-semibold text-muted-foreground text-right">
                      Avg first reply
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {consultants.map((c) => (
                    <tr key={c.consultant_id} className="border-b border-border/60 last:border-0">
                      <td className="px-4 py-2.5">
                        <div className="font-medium truncate">{c.full_name ?? "—"}</div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {c.email ?? c.consultant_id}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{c.assigned_count}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">
                        <span
                          className={cn(
                            "inline-flex items-center px-1.5 py-0.5 rounded-full text-[11px] font-medium",
                            c.resolved_count > 0
                              ? "bg-success/10 text-success-text"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {c.resolved_count}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        {fmtDuration(c.avg_first_response_secs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {/* Recent open tickets */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Recent open tickets</h3>
          <span className="text-[11px] text-muted-foreground">{openTickets.length} listed</span>
        </div>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : openTickets.length === 0 ? (
          <p className="text-sm text-muted-foreground">No open tickets right now.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {openTickets.slice(0, 20).map((t) => (
              <li key={t.id} className="py-3">
                <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <p className="min-w-0 flex-1 break-words text-sm font-medium sm:truncate">{t.subject}</p>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
                        STATUS_TONE[t.status] ?? "bg-muted text-muted-foreground",
                      )}
                    >
                      {STATUS_LABEL[t.status] ?? t.status}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider",
                        PRIORITY_TONE[t.priority] ?? "bg-muted text-muted-foreground",
                      )}
                    >
                      {t.priority}
                    </span>
                  </div>
                </div>
                <div className="mt-1 truncate text-[11px] text-muted-foreground">
                  {t.assignee_id ? "Assigned" : "Unassigned"} · {fmtRelative(t.last_message_at)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </PageContainer>
  );
}
