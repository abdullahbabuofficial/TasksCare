import { Fragment, useEffect, useState } from "react";
import { Shield, Save, Lock } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Label } from "../../components/ui/label";
import { Icon3D, type Icon3DVariant } from "../../components/ui/icon-3d";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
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
  const [selectedRoleIndex, setSelectedRoleIndex] = useState(0);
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

  const activeMobileRole = roles[selectedRoleIndex] ?? roles[0];

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={Shield}
        title="Role & Capability Templates"
        description="Document intended capabilities per role. Live access is enforced by database row-level security."
      />

      <Card className="gap-0 p-4 sm:p-5">
        <p className="text-sm text-muted-foreground">
          Users and agents are the same account family. Agent is an upgraded user with campaign creation, recharge, review, and custom reward capabilities. Individual restrictions are managed from the Users detail page.
        </p>
        <p className="mt-2 rounded-md bg-muted/60 p-3 text-xs text-muted-foreground">
          <strong>Reference only.</strong> Actual access is enforced by database security policies (row-level security) keyed on each account&apos;s role, not by this grid. These templates document the intended capabilities per role; editing them does not change live permissions.
        </p>
        {!isSuperAdmin && (
          <p className="mt-2 break-words text-sm font-medium text-warning-text">
            Viewing only: templates can be edited only by the Super Admin{superAdminEmail ? ` (${superAdminEmail})` : ""}.
          </p>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {roles.map((role, idx) => (
          <Card key={role.name} className="gap-0 p-3.5 sm:p-4">
            <div className="flex items-center gap-3">
              <Icon3D
                icon={Shield}
                variant={role.variant ?? ROLE_ICON_VARIANTS[idx] ?? "primary"}
                size="lg"
              />
              <div className="min-w-0">
                <p className="truncate font-medium">{role.name}</p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {role.permissions.length} permissions{role.locked ? " · locked" : ""}
                </p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Mobile & Tablet Role Selector + Categorized Permission Cards */}
      <div className="space-y-4 lg:hidden">
        <Card className="gap-0 p-3.5">
          <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Select Role Template
          </p>
          <div role="group" aria-label="Role templates" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {roles.map((role, idx) => {
              const isSelected = idx === selectedRoleIndex;
              return (
                <button
                  key={role.name}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedRoleIndex(idx)}
                  className={`flex min-h-11 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isSelected
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-background text-foreground hover:bg-muted/50"
                  }`}
                >
                  <span className="text-sm font-semibold">{role.name}</span>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {role.permissions.length}/{permissions.length}
                    {role.locked ? " · Locked" : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </Card>

        {activeMobileRole && (
          <div className="space-y-3">
            {categories.map((category) => (
              <Card key={`mobile-cat-${category}`} className="gap-0 overflow-hidden">
                <div className="border-b bg-muted/40 px-4 py-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {category}
                  </h2>
                </div>
                <div className="divide-y">
                  {permissions
                    .filter((p) => p.category === category)
                    .map((permission) => {
                      const switchId = `mobile-perm-${selectedRoleIndex}-${permission.id}`;
                      const checked = activeMobileRole.permissions.includes(permission.id);
                      const disabled = selectedRoleIndex === 0 || !isSuperAdmin;
                      return (
                        <div
                          key={permission.id}
                          className="flex min-h-12 items-center justify-between gap-3 px-4 py-3"
                        >
                          <Label
                            htmlFor={switchId}
                            className={`flex min-w-0 flex-1 items-center gap-2.5 text-sm font-normal ${disabled ? "cursor-default" : "cursor-pointer"}`}
                          >
                            <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span className="break-words">{permission.label}</span>
                          </Label>
                          <Switch
                            id={switchId}
                            aria-label={`${permission.label} for ${activeMobileRole.name}`}
                            checked={checked}
                            disabled={disabled}
                            onCheckedChange={(next) => togglePermission(selectedRoleIndex, permission.id, next)}
                          />
                        </div>
                      );
                    })}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Desktop Matrix Table */}
      <Card className="hidden gap-0 overflow-hidden lg:block">
        <div
          tabIndex={0}
          role="region"
          aria-label="Role capability permissions matrix"
          className="overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <table className="w-full min-w-[640px] border-separate border-spacing-0">
            <thead className="bg-muted">
              <tr>
                <th className="sticky left-0 z-20 border-b border-r border-border/60 border-b-border bg-muted p-4 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Capability</th>
                {roles.map((role) => (
                  <th key={role.name} className="border-b border-border bg-muted p-4 text-center text-xs font-medium uppercase tracking-wide text-muted-foreground">{role.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <Fragment key={category}>
                  <tr className="bg-muted/30">
                    <td colSpan={roles.length + 1} className="border-b border-border p-3 text-sm font-semibold">
                      <span className="sticky left-3 inline-block">{category}</span>
                    </td>
                  </tr>
                  {permissions
                    .filter((p) => p.category === category)
                    .map((permission) => (
                      <tr key={permission.id} className="group transition-colors hover:bg-muted">
                        <td className="sticky left-0 z-10 border-b border-r border-border/60 border-b-border bg-card p-4 transition-colors group-hover:bg-muted">
                          <div className="flex items-center gap-2">
                            <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                            <span className="text-sm">{permission.label}</span>
                          </div>
                        </td>
                        {roles.map((role, roleIndex) => (
                          <td key={`${role.name}-${permission.id}`} className="border-b border-border p-4 text-center">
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

      <Card className="gap-0 p-4 sm:p-6">
        <h2 className="text-base font-medium">Permission Notes</h2>
        <div className="mt-3 space-y-2 text-sm text-muted-foreground">
          <p>• Super Admin has all permissions and cannot be modified, demoted, or restricted.</p>
          <p>• Agent is an upgraded user with campaign creation, recharge, review, and custom reward capabilities.</p>
          <p>• Users keep core earning, withdrawal, and referral features unless individually restricted from Users detail.</p>
          <p>• Template changes take effect after Super Admin saves them.</p>
        </div>
      </Card>

      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <Button variant="outline" className="w-full sm:flex-1" onClick={handleReset} disabled={!isSuperAdmin}>
          Reset to Default
        </Button>
        <Button className="w-full gap-2 sm:flex-1" onClick={handleSave} disabled={isSaving || !isSuperAdmin}>
          <Save className="size-4" />
          {isSaving ? "Saving..." : "Save Templates"}
        </Button>
      </div>
    </PageContainer>
  );
}
