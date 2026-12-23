import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Ban, Users, CheckCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { StatCardSkeleton } from "../../components/LoadingSkeletons";
import { Skeleton } from "../../components/ui/skeleton";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import { fetchFlaggedSubmissions, banUserRemote } from "@/lib/api/mutationApi";
import { useSupabaseRemoteData } from "@/lib/api/remoteData";
import type { Submission } from "@/lib/models";

interface FraudAlert {
  id: string;
  type: string;
  severity: "low" | "medium" | "high";
  users: string[];
  userIds: string[];
  details: string;
  date: string;
  status: "active" | "resolved";
  resolution?: string;
}

function mapSubmissionToFraudAlert(sub: Submission): FraudAlert {
  return {
    id: sub.id,
    type: "flagged_submission",
    severity: sub.fraudRisk,
    users: [sub.userName],
    userIds: [sub.userId],
    details: sub.note || `Flagged task: ${sub.taskTitle}`,
    date: sub.submittedAt,
    status: "active",
  };
}

export function AdminFraud() {
  const { isDataLoading, remoteDataEnabled } = useApp();
  const [fraudAlerts, setFraudAlerts] = useState<FraudAlert[]>([]);
  const [isLoadingAlerts, setIsLoadingAlerts] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [banTarget, setBanTarget] = useState<{ names: string[]; ids: string[] } | null>(null);

  const loadAlerts = useCallback(async () => {
    setIsLoadingAlerts(true);
    setLoadError(null);
    try {
      const data: Submission[] = await fetchFlaggedSubmissions();
      setFraudAlerts(data.map(mapSubmissionToFraudAlert));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load fraud alerts");
    } finally {
      setIsLoadingAlerts(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const activeAlerts = fraudAlerts.filter(a => a.status === "active");
  const resolvedAlerts = fraudAlerts.filter(a => a.status === "resolved");

  const highRiskCount = activeAlerts.filter(a => a.severity === "high").length;
  const mediumRiskCount = activeAlerts.filter(a => a.severity === "medium").length;

  const handleConfirmBan = async () => {
    if (!banTarget) return;
    if (!useSupabaseRemoteData) {
      toast.message("Connect Supabase to ban users in production.");
      setBanTarget(null);
      return;
    }
    const { names, ids } = banTarget;
    setBanTarget(null);
    let failed = 0;
    await Promise.all(
      ids.map((id) =>
        id
          ? banUserRemote(id)
              .then(() =>
                setFraudAlerts((prev) =>
                  prev.map((a) =>
                    a.userIds.includes(id)
                      ? { ...a, status: "resolved" as const, resolution: "User banned by admin" }
                      : a
                  )
                )
              )
              .catch(() => { failed++; })
          : Promise.resolve()
      )
    );
    if (failed > 0) toast.error(`${failed} ban(s) failed`);
    else toast.success(`Banned: ${names.join(", ")}`);
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "high": return "bg-destructive/10 text-destructive-text border-destructive/30";
      case "medium": return "bg-warning/10 text-warning-text border-warning/30";
      case "low": return "bg-info/10 text-info border-info/30";
      default: return "";
    }
  };

  const AlertCard = ({ alert, showActions }: { alert: FraudAlert; showActions?: boolean }) => (
    <Card className={`gap-0 border-l-4 p-3.5 sm:p-4 ${alert.severity === "high" ? "border-l-destructive" : alert.severity === "medium" ? "border-l-warning" : "border-l-info"}`}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={getSeverityColor(alert.severity)}>{alert.severity} risk</Badge>
            <span className="text-xs tabular-nums text-muted-foreground">{alert.date}</span>
          </div>
          <p className="mt-2 break-words font-medium">{alert.details}</p>
          <div className="mt-2.5 space-y-2">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="size-4 shrink-0" /><span className="min-w-0 break-words">Users: {alert.users.join(", ")}</span>
            </div>
            {alert.resolution && (
              <div className="rounded border border-success/20 bg-success/5 p-2">
                <p className="text-sm text-success-text">{alert.resolution}</p>
              </div>
            )}
          </div>
        </div>
        {showActions && alert.status === "active" && (
          <div className="flex shrink-0 flex-wrap gap-2 border-t pt-3 lg:border-t-0 lg:pt-0">
            <Button size="sm" variant="destructive" className="w-full gap-2 sm:w-auto" onClick={() => setBanTarget({ names: alert.users, ids: alert.userIds })}>
              <Ban className="size-3.5" />Ban Users
            </Button>
          </div>
        )}
      </div>
    </Card>
  );

  if ((remoteDataEnabled && isDataLoading && fraudAlerts.length === 0) || (isLoadingAlerts && fraudAlerts.length === 0)) {
    return (
      <PageContainer variant="dashboard">
        <PageHeader
          eyebrow="Admin"
          title="Fraud monitor"
          description="Review high-risk users, flagged submissions, and platform anti-fraud signals."
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <Card className="p-4 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-xl" />
          ))}
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        title="Fraud monitor"
        description="Review high-risk users, flagged submissions, and platform anti-fraud signals."
      />
      {loadError && (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" />
          <AlertTitle>Failed to load fraud alerts</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{loadError}</span>
            <Button size="sm" variant="outline" onClick={() => void loadAlerts()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {/* ✅ FIX #25: Dynamic stat counts */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="gap-0 border-destructive/50 bg-destructive/5 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-sm text-muted-foreground">High Risk</p><p className="mt-1 text-2xl font-semibold tabular-nums text-destructive-text">{highRiskCount}</p></div>
            <AlertTriangle className="size-7 shrink-0 text-destructive-text sm:size-8" />
          </div>
        </Card>
        <Card className="gap-0 border-warning/50 bg-warning/5 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-sm text-muted-foreground">Medium Risk</p><p className="mt-1 text-2xl font-semibold tabular-nums text-warning-text">{mediumRiskCount}</p></div>
            <AlertTriangle className="size-7 shrink-0 text-warning-text sm:size-8" />
          </div>
        </Card>
        <Card className="col-span-2 gap-0 border-success/50 bg-success/5 p-3.5 sm:col-span-1 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0"><p className="text-sm text-muted-foreground">Resolved</p><p className="mt-1 text-2xl font-semibold tabular-nums text-success-text">{resolvedAlerts.length}</p></div>
            <CheckCircle className="size-7 shrink-0 text-success-text sm:size-8" />
          </div>
        </Card>
      </div>

      <Tabs defaultValue="active">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="active">Active ({activeAlerts.length})</TabsTrigger>
          <TabsTrigger value="resolved">Resolved ({resolvedAlerts.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="mt-4 space-y-3">
          {activeAlerts.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">No active alerts</Card>
          ) : (
            activeAlerts.map((alert) => <AlertCard key={alert.id} alert={alert} showActions />)
          )}
        </TabsContent>

        <TabsContent value="resolved" className="mt-4 space-y-3">
          {resolvedAlerts.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">No resolved cases</Card>
          ) : (
            resolvedAlerts.map((alert) => (
              <Card key={alert.id} className="gap-0 border-l-4 border-l-success p-3.5 sm:p-4">
                <div className="flex-1">
                  <Badge variant="outline" className="bg-success/10 text-success-text border-success/30">Resolved</Badge>
                  <p className="mt-2 break-words font-medium">{alert.details}</p>
                  <p className="mt-1 break-words text-sm text-muted-foreground">Users: {alert.users.join(", ")}</p>
                  {alert.resolution && (
                    <div className="mt-2 rounded border border-success/20 bg-success/5 p-2">
                      <p className="text-sm text-success-text">{alert.resolution}</p>
                    </div>
                  )}
                  <p className="mt-2 text-xs tabular-nums text-muted-foreground">{alert.date}</p>
                </div>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      <Card className="gap-0 p-4 sm:p-6">
        <h3 className="mb-2 font-medium">Fraud Detection Rules</h3>
        <p className="text-sm text-muted-foreground">Automated checks run server-side. Rule configuration is managed at the backend level and is not editable here.</p>
      </Card>

      {/* ✅ FIX #17: Functional Ban Users confirm */}
      <ConfirmDialog
        open={banTarget !== null}
        onOpenChange={(open) => { if (!open) setBanTarget(null); }}
        title="Ban Users?"
        description={`This will permanently ban ${banTarget?.names.join(", ")} from the platform. All their active tasks and earnings will be forfeited.`}
        confirmLabel="Ban All Users"
        onConfirm={handleConfirmBan}
      />
    </PageContainer>
  );
}