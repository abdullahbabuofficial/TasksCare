import { useState, useEffect } from "react";
import { AlertTriangle, Ban, Eye, Users, Smartphone, MapPin, CheckCircle } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { PageHeader } from "../../components/ui/page-header";
import { toast } from "sonner";
import { fetchFlaggedSubmissions, banUserRemote } from "@/lib/api/mutationApi";
import type { Submission } from "@/lib/models";

interface FraudAlert {
  id: string;
  type: string;
  severity: "low" | "medium" | "high";
  users: string[];
  userIds: string[];
  details: string;
  deviceId?: string;
  ipAddress?: string;
  rate?: string;
  date: string;
  status: "active" | "investigating" | "resolved";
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
  const [fraudAlerts, setFraudAlerts] = useState<FraudAlert[]>([]);
  const [banTarget, setBanTarget] = useState<{ names: string[]; ids: string[] } | null>(null);
  const [resolveTarget, setResolveTarget] = useState<string | null>(null);

  useEffect(() => {
    fetchFlaggedSubmissions()
      .then((data: Submission[]) => setFraudAlerts(data.map(mapSubmissionToFraudAlert)))
      .catch(console.error);
  }, []);

  const activeAlerts = fraudAlerts.filter(a => a.status === "active");
  const investigatingAlerts = fraudAlerts.filter(a => a.status === "investigating");
  const resolvedAlerts = fraudAlerts.filter(a => a.status === "resolved");

  // ✅ FIX #25: Dynamic counts
  const highRiskCount = activeAlerts.filter(a => a.severity === "high").length;
  const mediumRiskCount = activeAlerts.filter(a => a.severity === "medium").length;

  const handleInvestigate = (alertId: string) => {
    setFraudAlerts(prev => prev.map(a => a.id === alertId ? { ...a, status: "investigating" as const } : a));
    toast.info("Case moved to Investigating");
  };

  const handleConfirmBan = async () => {
    if (!banTarget) return;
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

  const handleConfirmResolve = () => {
    if (resolveTarget) {
      setFraudAlerts((prev) =>
        prev.map((a) =>
          a.id === resolveTarget
            ? { ...a, status: "resolved" as const, resolution: "Manually resolved by admin" }
            : a,
        ),
      );
      toast.success("Case resolved successfully");
      setResolveTarget(null);
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "high": return "bg-destructive/10 text-destructive";
      case "medium": return "bg-warning/10 text-warning";
      case "low": return "bg-info/10 text-info";
      default: return "";
    }
  };

  const AlertCard = ({ alert, showActions }: { alert: FraudAlert; showActions?: boolean }) => (
    <Card className={`border-l-4 p-4 ${alert.severity === "high" ? "border-l-destructive" : alert.severity === "medium" ? "border-l-warning" : "border-l-info"}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <Badge className={getSeverityColor(alert.severity)}>{alert.severity} risk</Badge>
            <span className="text-xs text-muted-foreground">{alert.date}</span>
          </div>
          <p className="mt-2 font-medium">{alert.details}</p>
          <div className="mt-3 space-y-2">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users className="size-4" /><span>Users: {alert.users.join(", ")}</span>
            </div>
            {alert.deviceId && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Smartphone className="size-4" /><span>Device: {alert.deviceId}</span>
              </div>
            )}
            {alert.ipAddress && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <MapPin className="size-4" /><span>IP: {alert.ipAddress}</span>
              </div>
            )}
            {alert.resolution && (
              <div className="mt-2 rounded bg-success/5 border border-success/20 p-2">
                <p className="text-sm text-success">{alert.resolution}</p>
              </div>
            )}
          </div>
        </div>
        {showActions && (
          <div className="flex flex-col gap-2">
            {alert.status === "active" && (
              <Button size="sm" variant="outline" className="gap-2" onClick={() => handleInvestigate(alert.id)}>
                <Eye className="size-3.5" />Investigate
              </Button>
            )}
            {(alert.status === "active" || alert.status === "investigating") && (
              <>
                <Button size="sm" variant="destructive" className="gap-2" onClick={() => setBanTarget({ names: alert.users, ids: alert.userIds })}>
                  <Ban className="size-3.5" />Ban Users
                </Button>
                <Button size="sm" variant="outline" className="gap-2 text-success border-success/30 hover:bg-success/10" onClick={() => setResolveTarget(alert.id)}>
                  <CheckCircle className="size-3.5" />Resolve
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </Card>
  );

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <PageHeader
        eyebrow="Admin"
        title="Fraud monitor"
        description="Review high-risk users, flagged submissions, and platform anti-fraud signals."
      />
      {/* ✅ FIX #25: Dynamic stat counts */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-destructive/50 bg-destructive/5 p-4">
          <div className="flex items-center justify-between">
            <div><p className="text-sm text-muted-foreground">High Risk</p><p className="mt-1 text-2xl font-semibold text-destructive">{highRiskCount}</p></div>
            <AlertTriangle className="size-8 text-destructive" />
          </div>
        </Card>
        <Card className="border-warning/50 bg-warning/5 p-4">
          <div className="flex items-center justify-between">
            <div><p className="text-sm text-muted-foreground">Medium Risk</p><p className="mt-1 text-2xl font-semibold text-warning">{mediumRiskCount}</p></div>
            <AlertTriangle className="size-8 text-warning" />
          </div>
        </Card>
        <Card className="border-success/50 bg-success/5 p-4">
          <div className="flex items-center justify-between">
            <div><p className="text-sm text-muted-foreground">Resolved</p><p className="mt-1 text-2xl font-semibold text-success">{resolvedAlerts.length}</p></div>
            <CheckCircle className="size-8 text-success" />
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <Tabs defaultValue="active">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="active">Active ({activeAlerts.length})</TabsTrigger>
            <TabsTrigger value="investigating">Investigating ({investigatingAlerts.length})</TabsTrigger>
            <TabsTrigger value="resolved">Resolved ({resolvedAlerts.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="active" className="mt-4 space-y-3">
            {activeAlerts.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No active alerts</p>
              : activeAlerts.map((alert) => <AlertCard key={alert.id} alert={alert} showActions />)}
          </TabsContent>

          <TabsContent value="investigating" className="mt-4 space-y-3">
            {investigatingAlerts.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No cases under investigation</p>
              : investigatingAlerts.map((alert) => <AlertCard key={alert.id} alert={alert} showActions />)}
          </TabsContent>

          <TabsContent value="resolved" className="mt-4 space-y-3">
            {resolvedAlerts.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No resolved cases</p>
              : resolvedAlerts.map((alert) => (
                <Card key={alert.id} className="border-l-4 border-l-success p-4">
                  <div className="flex-1">
                    <Badge variant="outline" className="bg-success/10 text-success">Resolved</Badge>
                    <p className="mt-2 font-medium">{alert.details}</p>
                    <p className="mt-1 text-sm text-muted-foreground">Users: {alert.users.join(", ")}</p>
                    {alert.resolution && (
                      <div className="mt-2 rounded bg-success/5 border border-success/20 p-2">
                        <p className="text-sm text-success">{alert.resolution}</p>
                      </div>
                    )}
                    <p className="mt-2 text-xs text-muted-foreground">{alert.date}</p>
                  </div>
                </Card>
              ))}
          </TabsContent>
        </Tabs>
      </Card>

      <Card className="p-6">
        <h3 className="mb-4 font-medium">Fraud Detection Rules</h3>
        <div className="space-y-3">
          {[
            { rule: "Duplicate Device Detection", status: "active", sensitivity: "high" },
            { rule: "Same IP Address Monitoring", status: "active", sensitivity: "medium" },
            { rule: "Suspicious Earning Speed", status: "active", sensitivity: "high" },
            { rule: "Fake Screenshot Detection", status: "disabled", sensitivity: "medium" },
            { rule: "Multiple Accounts per User", status: "active", sensitivity: "high" },
          ].map((rule, idx) => (
            <div key={idx} className="flex items-center justify-between rounded-lg border p-3">
              <div>
                <p className="font-medium">{rule.rule}</p>
                <p className="text-xs text-muted-foreground capitalize">Sensitivity: {rule.sensitivity}</p>
              </div>
              <Badge variant="outline" className={rule.status === "active" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}>{rule.status}</Badge>
            </div>
          ))}
        </div>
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

      {/* ✅ FIX #43: Resolve confirm */}
      <ConfirmDialog
        open={resolveTarget !== null}
        onOpenChange={(open) => { if (!open) setResolveTarget(null); }}
        title="Resolve Case?"
        description="Mark this fraud alert as resolved. The case will be moved to the Resolved tab and no further action will be taken."
        confirmLabel="Resolve Case"
        variant="default"
        onConfirm={handleConfirmResolve}
      />
    </div>
  );
}