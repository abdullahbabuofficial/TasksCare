import { Fragment, useEffect, useState } from "react";
import { Shield, Save, Lock } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Icon3D, type Icon3DVariant } from "../../components/ui/icon-3d";
import { PageContainer } from "../../components/ui/page-container";
import { Switch } from "../../components/ui/switch";
import { toast } from "sonner";
import { loadPlatformSettingsMap, savePlatformSettingsMap } from "@/lib/api/mutationApi";
import { useApp } from "@/app/contexts/AppContext";

const permissions = [
  { id: "view_dashboard", label: "View Dashboard", category: "Core User" },
  { id: "pick_tasks", label: "Pick & Complete Tasks", category: "Core User" },
  { id: "request_withdrawals", label: "Request Withdrawals", category: "Core User" },
  { id: "earn_referrals", label: "Earn Referral Commission", category: "Core User" },
  { id: "manage_users", label: "Manage Users", category: "Users" },
  { id: "ban_users", label: "Ban/Suspend Users", category: "Users" },
  { id: "kyc_approval", label: "KYC Approval", category: "Users" },
  { id: "manage_agents", label: "Manage Upgraded Agents", category: "Agents" },
  { id: "approve_agents", label: "Approve Agent Requests", category: "Agents" },
  { id: "agent_create_tasks", label: "Create Campaign Tasks", category: "Agent Capabilities" },
  { id: "agent_recharge", label: "Recharge Campaign Budget", category: "Agent Capabilities" },
  { id: "agent_deposit_history", label: "View Recharge/Deposit History", category: "Agent Capabilities" },
  { id: "agent_custom_commission", label: "Custom Commission / Salary Eligibility", category: "Agent Capabilities" },
  { id: "view_tasks", label: "View All Tasks", category: "Admin Tasks" },
  { id: "approve_tasks", label: "Approve/Reject Tasks", category: "Admin Tasks" },
  { id: "pause_tasks", label: "Pause/Resume Tasks", category: "Admin Tasks" },
  { id: "review_submissions", label: "Review Submissions", category: "Submissions" },
  { id: "bulk_approve", label: "Bulk Approve/Reject", category: "Submissions" },
  { id: "approve_deposits", label: "Approve Deposits", category: "Finance" },
  { id: "approve_withdrawals", label: "Approve Withdrawals", category: "Finance" },
  { id: "view_transactions", label: "View All Transactions", category: "Finance" },
  { id: "adjust_wallet", label: "Wallet Adjustments", category: "Finance" },
  { id: "manage_referrals", label: "Manage Referral Settings", category: "Settings" },
  { id: "fraud_monitor", label: "Fraud Monitoring", category: "Security" },
  { id: "system_settings", label: "System Settings", category: "Settings" },
  { id: "role_access", label: "Role & Capability Templates", category: "Settings" },
];

const ROLE_ICON_VARIANTS: Icon3DVariant[] = ["destructive", "primary", "success", "accent"];

const defaultRoles: Array<{
  name: string;
  color: string;
  variant: Icon3DVariant;
  permissions: string[];
  locked?: boolean;
}> = [
  { name: "Super Admin", color: "bg-destructive", variant: "destructive", permissions: permissions.map((p) => p.id), locked: true },
  { name: "Admin", color: "bg-primary", variant: "primary", permissions: permissions.map((p) => p.id) },
  {
    name: "Agent",
    color: "bg-success",
    variant: "success",
    permissions: [
      "view_dashboard",
      "pick_tasks",
      "request_withdrawals",
      "earn_referrals",
      "agent_create_tasks",
      "agent_recharge",
      "agent_deposit_history",
      "agent_custom_commission",
      "review_submissions",
    ],
  },
  {
    name: "User",
    color: "bg-accent",
    variant: "accent",
    permissions: ["view_dashboard", "pick_tasks", "request_withdrawals", "earn_referrals"],
  },
];

export function AdminRoleAccess() {
  const { user } = useApp();
  const [roles, setRoles] = useState(defaultRoles);
  const [isSaving, setIsSaving] = useState(false);
  const [superAdminEmail, setSuperAdminEmail] = useState("");
  const isSuperAdmin = user.role === "admin" && user.email.toLowerCase() === superAdminEmail.toLowerCase();

  useEffect(() => {
    loadPlatformSettingsMap(["rolePermissions", "superAdminEmail"])
      .then((settings) => {
        if (settings.superAdminEmail) setSuperAdminEmail(settings.superAdminEmail);
        if (!settings.rolePermissions) return;
        const parsed = JSON.parse(settings.rolePermissions) as typeof defaultRoles;
        setRoles(parsed.length === 4 ? parsed : defaultRoles);
      })
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    if (!isSuperAdmin) {
      toast.error("Only the Super Admin can update role templates");
      return;
    }
    setIsSaving(true);
    try {
      await savePlatformSettingsMap({
        rolePermissions: JSON.stringify(roles),
        superAdminEmail,
      });
      toast.success("Role capability templates saved successfully");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save permissions");
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    if (!isSuperAdmin) {
      toast.error("Only the Super Admin can reset role templates");
      return;
    }
    setRoles(defaultRoles);
    toast.success("Permissions reset to default values");
  };

  const categories = Array.from(new Set(permissions.map((p) => p.category)));
  const togglePermission = (roleIndex: number, permissionId: string, enabled: boolean) => {
    if (roleIndex === 0 || !isSuperAdmin) return;
    setRoles((prev) => prev.map((role, index) => {
      if (index !== roleIndex) return role;
      const nextPermissions = enabled
        ? Array.from(new Set([...role.permissions, permissionId]))
        : role.permissions.filter((id) => id !== permissionId);
      return { ...role, permissions: nextPermissions };
    }));
  };

  return (
    <PageContainer variant="dashboard">
      <Card className="p-5">
        <h1 className="text-xl font-semibold">Role & Capability Templates</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Users and agents are the same account family. Agent is an upgraded user with campaign creation, recharge, review, and custom reward capabilities. Individual restrictions are managed from the Users detail page.
        </p>
        <p className="mt-2 rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
          <strong>Reference only.</strong> Actual access is enforced by database security policies (row-level security) keyed on each account&apos;s role, not by this grid. These templates document the intended capabilities per role; editing them does not change live permissions.
        </p>
        {!isSuperAdmin && (
          <p className="mt-2 text-sm font-medium text-warning-text">
            Viewing only: templates can be edited only by the Super Admin ({superAdminEmail}).
          </p>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {roles.map((role, idx) => (
          <Card key={role.name} className="p-4">
            <div className="flex items-center gap-3">
              <Icon3D
                icon={Shield}
                variant={role.variant ?? ROLE_ICON_VARIANTS[idx] ?? "primary"}
                size="lg"
              />
              <div>
                <p className="font-medium">{role.name}</p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {role.permissions.length} permissions{role.locked ? " · locked" : ""}
                </p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px]">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="sticky left-0 z-20 border-r border-border/60 bg-muted p-4 text-left text-sm font-medium">Capability</th>
                {roles.map((role) => (
                  <th key={role.name} className="p-4 text-center text-sm font-medium">{role.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <Fragment key={category}>
                  <tr className="border-b bg-muted/30">
                    <td colSpan={roles.length + 1} className="p-3 text-sm font-semibold">
                      <span className="sticky left-3 inline-block">{category}</span>
                    </td>
                  </tr>
                  {permissions
                    .filter((p) => p.category === category)
                    .map((permission) => (
                      <tr key={permission.id} className="group border-b hover:bg-muted/50">
                        <td className="sticky left-0 z-10 border-r border-border/60 bg-card p-4 transition-colors group-hover:bg-muted/50">
                          <div className="flex items-center gap-2">
                            <Lock className="size-4 shrink-0 text-muted-foreground" />
                            <span className="text-sm">{permission.label}</span>
                          </div>
                        </td>
                        {roles.map((role, roleIndex) => (
                          <td key={`${role.name}-${permission.id}`} className="p-4 text-center">
                            <Switch
                              aria-label={`${permission.label} for ${role.name}`}
                              checked={role.permissions.includes(permission.id)}
                              disabled={roleIndex === 0 || !isSuperAdmin}
                              onCheckedChange={(checked) => togglePermission(roleIndex, permission.id, checked)}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="font-medium">Permission Notes</h3>
        <div className="mt-3 space-y-2 text-sm text-muted-foreground">
          <p>• Super Admin has all permissions and cannot be modified, demoted, or restricted.</p>
          <p>• Agent is an upgraded user with campaign creation, recharge, review, and custom reward capabilities.</p>
          <p>• Users keep core earning, withdrawal, and referral features unless individually restricted from Users detail.</p>
          <p>• Template changes take effect after Super Admin saves them.</p>
        </div>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button variant="outline" className="flex-1" onClick={handleReset} disabled={!isSuperAdmin}>
          Reset to Default
        </Button>
        <Button className="flex-1 gap-2" onClick={handleSave} disabled={isSaving || !isSuperAdmin}>
          <Save className="size-4" />
          {isSaving ? "Saving..." : "Save Templates"}
        </Button>
      </div>
    </PageContainer>
  );
}
