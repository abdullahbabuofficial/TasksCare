import { Fragment } from "react";
import { Shield, Save, Lock } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Switch } from "../../components/ui/switch";
import { Badge } from "../../components/ui/badge";
import { toast } from "sonner";

export function AdminRoleAccess() {
  const handleSave = () => {
    toast.success("Role permissions saved successfully");
  };

  const handleReset = () => {
    toast.success("Permissions reset to default values");
  };

  const permissions = [
    { id: "view_dashboard", label: "View Dashboard", category: "Dashboard" },
    { id: "manage_users", label: "Manage Users", category: "Users" },
    { id: "ban_users", label: "Ban/Suspend Users", category: "Users" },
    { id: "kyc_approval", label: "KYC Approval", category: "Users" },
    { id: "manage_agents", label: "Manage Agents", category: "Agents" },
    { id: "approve_agents", label: "Approve Agent Requests", category: "Agents" },
    { id: "view_tasks", label: "View All Tasks", category: "Tasks" },
    { id: "create_tasks", label: "Create Tasks", category: "Tasks" },
    { id: "approve_tasks", label: "Approve/Reject Tasks", category: "Tasks" },
    { id: "pause_tasks", label: "Pause/Resume Tasks", category: "Tasks" },
    { id: "review_submissions", label: "Review Submissions", category: "Submissions" },
    { id: "bulk_approve", label: "Bulk Approve/Reject", category: "Submissions" },
    { id: "approve_deposits", label: "Approve Deposits", category: "Finance" },
    { id: "approve_withdrawals", label: "Approve Withdrawals", category: "Finance" },
    { id: "view_transactions", label: "View All Transactions", category: "Finance" },
    { id: "adjust_wallet", label: "Wallet Adjustments", category: "Finance" },
    { id: "manage_referrals", label: "Manage Referral Settings", category: "Settings" },
    { id: "fraud_monitor", label: "Fraud Monitoring", category: "Security" },
    { id: "system_settings", label: "System Settings", category: "Settings" },
    { id: "role_access", label: "Role & Permissions", category: "Settings" },
  ];

  const roles = [
    { name: "Admin", color: "bg-primary", permissions: permissions.map((p) => p.id) },
    {
      name: "Agent",
      color: "bg-secondary",
      permissions: ["view_dashboard", "create_tasks", "view_tasks", "review_submissions"],
    },
    { name: "User", color: "bg-accent", permissions: ["view_dashboard", "view_tasks"] },
  ];

  const categories = Array.from(new Set(permissions.map((p) => p.category)));

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-20 md:pb-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {roles.map((role, idx) => (
          <Card key={idx} className="p-4">
            <div className="flex items-center gap-3">
              <div className={`flex size-12 items-center justify-center rounded-lg ${role.color} text-white`}>
                <Shield className="size-6" />
              </div>
              <div>
                <p className="font-medium">{role.name}</p>
                <p className="text-xs text-muted-foreground">
                  {role.permissions.length} permissions
                </p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b bg-muted/50">
              <tr>
                <th className="p-4 text-left text-sm font-medium">Permission</th>
                <th className="p-4 text-center text-sm font-medium">Admin</th>
                <th className="p-4 text-center text-sm font-medium">Agent</th>
                <th className="p-4 text-center text-sm font-medium">User</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <Fragment key={category}>
                  {/* ✅ Give category header row its own key */}
                  <tr key={`cat-${category}`} className="border-b bg-muted/30">
                    <td colSpan={4} className="p-3 text-sm font-semibold">
                      {category}
                    </td>
                  </tr>
                  {permissions
                    .filter((p) => p.category === category)
                    .map((permission) => (
                      <tr key={`perm-${permission.id}`} className="border-b hover:bg-muted/50">
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <Lock className="size-4 text-muted-foreground" />
                            <span className="text-sm">{permission.label}</span>
                          </div>
                        </td>
                        <td className="p-4 text-center">
                          <Switch
                            checked={roles[0].permissions.includes(permission.id)}
                            disabled
                          />
                        </td>
                        <td className="p-4 text-center">
                          <Switch checked={roles[1].permissions.includes(permission.id)} />
                        </td>
                        <td className="p-4 text-center">
                          <Switch checked={roles[2].permissions.includes(permission.id)} />
                        </td>
                      </tr>
                    ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-4">
          <h3 className="font-medium">Permission Notes</h3>
        </div>
        <div className="space-y-2 text-sm text-muted-foreground">
          <p>• Admin role has all permissions and cannot be modified</p>
          <p>• Agent can only manage their own tasks and submissions</p>
          <p>• Users have limited access to task completion features only</p>
          <p>• Changes take effect immediately after saving</p>
        </div>
      </Card>

      <div className="flex gap-3">
        <Button variant="outline" className="flex-1" onClick={handleReset}>
          Reset to Default
        </Button>
        <Button className="flex-1 gap-2" onClick={handleSave}>
          <Save className="size-4" />
          Save Permissions
        </Button>
      </div>
    </div>
  );
}