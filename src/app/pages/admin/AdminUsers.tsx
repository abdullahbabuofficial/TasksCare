import { useEffect, useState } from "react";
import {
  Search, Filter, MoreVertical, Ban, Eye, Mail, Calendar, Wallet,
  DollarSign, Users, CheckCircle, Clock, Download,
  RefreshCw, UserX, UserCheck, ChevronRight, ScanLine, Lock,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Checkbox } from "../../components/ui/checkbox";
import { StatCard } from "../../components/StatCard";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "../../components/ui/dialog";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Separator } from "../../components/ui/separator";
import { Switch } from "../../components/ui/switch";
import { Textarea } from "../../components/ui/textarea";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import type { User } from "@/lib/models";
import { useApp } from "../../contexts/AppContext";
import { formatCurrency } from "../../components/CurrencyToggle";
import { toast } from "sonner";
import { adminResetPasswordRemote, banUserRemote, logAdminExportRemote, unbanUserRemote, updateUserAccessControlsRemote } from "@/lib/api/mutationApi";
import { datedCsvName, downloadCsv } from "@/lib/exportCsv";
import { fetchAdminOverviewStatsRemote, type AdminOverviewStats } from "@/lib/api/remoteData";

export function AdminUsers() {
  const { currency, setActiveTab, profiles, transactions, submissions, tasks, refreshData } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilter, setShowFilter] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<User | null>(null);
  const [reactivateTarget, setReactivateTarget] = useState<User | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<string | null>(null);
  const [filters, setFilters] = useState({ status: "all", kycStatus: "all", level: "all" });
  const [restrictionNote, setRestrictionNote] = useState("");
  const [isSavingAccess, setIsSavingAccess] = useState(false);
  // Password-reset dialog state
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetPwd, setResetPwd] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [overviewStats, setOverviewStats] = useState<AdminOverviewStats | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stats = await fetchAdminOverviewStatsRemote();
      if (!cancelled && stats) setOverviewStats(stats);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    if (resetPwd.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    setResetBusy(true);
    try {
      await adminResetPasswordRemote(resetTarget.email, resetPwd);
      toast.success(`Password reset for ${resetTarget.email}`, {
        description: "Share the new password with the user securely. They should change it on next login.",
      });
      setResetTarget(null);
      setResetPwd("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to reset password");
    } finally {
      setResetBusy(false);
    }
  };

  const users = profiles.filter((profile) => profile.role === "user");
  const filteredUsers = users.filter((user) => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filters.status === "all" || user.status === filters.status;
    const matchesKYC = filters.kycStatus === "all" || user.kycStatus === filters.kycStatus;
    return matchesSearch && matchesStatus && matchesKYC;
  });

  // Stats
  const totalUsers = overviewStats?.totalUsers ?? users.length;
  const activeCount = overviewStats?.activeUsers30d ?? users.filter((u) => u.status === "active").length;
  const kycPending = overviewStats?.kycPending ?? users.filter((u) => u.kycStatus === "pending").length;
  const suspendedCount = users.filter((u) => u.status === "suspended").length;
  const getUserApprovedEarnings = (userId: string) =>
    transactions
      .filter((transaction) => transaction.userId === userId && (transaction.type === "earning" || transaction.type === "commission") && transaction.status === "approved")
      .reduce((sum, transaction) => sum + transaction.amountUSD, 0);

  const getCompletedTasks = (userId: string) =>
    transactions.filter((transaction) => transaction.userId === userId && transaction.type === "earning" && transaction.status === "approved").length;

  const avgEarnings = users.reduce((sum, profile) => sum + getUserApprovedEarnings(profile.id), 0) / Math.max(1, users.length);
  const referrerFor = (user: User) =>
    user.referredBy ? profiles.find((profile) => profile.id === user.referredBy) : undefined;
  const referralCountFor = (userId: string) =>
    profiles.filter((profile) => profile.referredBy === userId).length;
  const selectedReferrer = selectedUser ? referrerFor(selectedUser) : undefined;
  const selectedReferralCount = selectedUser ? referralCountFor(selectedUser.id) : 0;
  const emptyValue = "Not provided";

  const handleViewUser = (userId: string) => {
    const user = users.find((profile) => profile.id === userId);
    if (user) {
      setSelectedUser(user);
      setRestrictionNote(user.accessRestrictionNote ?? "");
    }
  };

  const handleSelectAll = (checked: boolean) => {
    setSelectedIds(checked ? filteredUsers.map((u) => u.id) : []);
  };
  const handleSelectUser = (id: string, checked: boolean) => {
    setSelectedIds(checked ? [...selectedIds, id] : selectedIds.filter((i) => i !== id));
  };

  const exportUsers = (scope: "filtered" | "selected" | "all") => {
    const source =
      scope === "selected"
        ? users.filter((user) => selectedIds.includes(user.id))
        : scope === "all"
          ? users
          : filteredUsers;

    downloadCsv(
      datedCsvName(`admin_users_${scope}`),
      source.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
	        status: user.status,
	        withdrawalsDisabled: Boolean(user.withdrawalsDisabled),
	        tasksDisabled: Boolean(user.tasksDisabled),
	        accessRestrictionNote: user.accessRestrictionNote,
	        kycStatus: user.kycStatus,
        walletUSD: user.walletUSD,
        walletBDT: user.walletBDT,
        approvedEarningsUSD: getUserApprovedEarnings(user.id),
        completedTasks: getCompletedTasks(user.id),
        referralCode: user.referralCode,
        referredBy: user.referredByEmail ?? user.referredByName ?? user.referredBy,
        totalReferrals: referralCountFor(user.id),
        joinedDate: user.joinedDate,
        phone: user.phone,
        address: user.address,
      })),
    );
    void logAdminExportRemote("admin_users", source.length, { scope });
    toast.success(`Exported ${source.length} user record${source.length === 1 ? "" : "s"}`);
  };

  const handleBulkConfirm = async () => {
    if (bulkAction === "suspend" || bulkAction === "activate") {
      const fn = bulkAction === "suspend" ? banUserRemote : unbanUserRemote;
      const verb = bulkAction === "suspend" ? "suspended" : "activated";
      const results = await Promise.allSettled(selectedIds.map((id) => fn(id)));
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const failed = results.length - ok;
      if (ok > 0) toast.success(`${ok} user${ok === 1 ? "" : "s"} ${verb}`);
      if (failed > 0) toast.error(`${failed} user${failed === 1 ? "" : "s"} could not be ${verb}`);
      refreshData();
    } else if (bulkAction === "export") {
      exportUsers("selected");
    }
    setSelectedIds([]);
    setBulkAction(null);
  };

  const handleConfirmSuspend = async () => {
    if (!suspendTarget) return;
    try {
      await banUserRemote(suspendTarget.id);
      toast.success(`User ${suspendTarget.name} suspended`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to suspend user");
    } finally {
      setSuspendTarget(null);
    }
  };

  const handleConfirmReactivate = async () => {
    if (!reactivateTarget) return;
    try {
      await unbanUserRemote(reactivateTarget.id);
      toast.success(`${reactivateTarget.name} reactivated`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reactivate user");
    } finally {
      setReactivateTarget(null);
    }
  };

  const handleUpdateAccess = async (
    user: User,
    patch: { status?: "active" | "suspended"; withdrawalsDisabled?: boolean; tasksDisabled?: boolean },
  ) => {
    setIsSavingAccess(true);
    try {
      await updateUserAccessControlsRemote(user.id, {
        ...patch,
        note: restrictionNote.trim() || undefined,
      });
      setSelectedUser({
        ...user,
        status: patch.status ?? user.status,
        withdrawalsDisabled: patch.withdrawalsDisabled ?? user.withdrawalsDisabled,
        tasksDisabled: patch.tasksDisabled ?? user.tasksDisabled,
        accessRestrictionNote: restrictionNote.trim() || undefined,
      });
      refreshData();
      toast.success("Access controls updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update access controls");
    } finally {
      setIsSavingAccess(false);
    }
  };

  const handleApplyFilters = () => { setShowFilter(false); toast.success("Filters applied"); };
  const handleResetFilters = () => { setFilters({ status: "all", kycStatus: "all", level: "all" }); };

  const kycClass = (s: string) =>
    s === "approved" ? "bg-success/10 text-success border-success/30"
      : s === "pending" ? "bg-warning/10 text-warning border-warning/30"
        : "bg-destructive/10 text-destructive border-destructive/30";

  return (
    <div className="space-y-5 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-secondary p-5 text-white">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <Users className="size-6" />
              </div>
              <div>
                <h2 className="font-semibold">User Management</h2>
                <p className="text-sm opacity-90">Manage accounts, KYC, balances & access</p>
              </div>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1.5 border-white/20 bg-white/10 text-white hover:bg-white/20 sm:w-auto"
                onClick={() => exportUsers("filtered")}
              >
                <Download className="size-4" />Export
              </Button>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm xl:grid-cols-4">
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-xl font-semibold">{totalUsers}</p>
              <p className="text-xs opacity-80">Total Users</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-xl font-semibold">{activeCount}</p>
              <p className="text-xs opacity-80">Active</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-xl font-semibold">{kycPending}</p>
              <p className="text-xs opacity-80">KYC Pending</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-xl font-semibold">${avgEarnings.toFixed(1)}</p>
              <p className="text-xs opacity-80">Avg Earnings</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} label="Total Users" value={totalUsers.toString()} trend={{ value: "12%", positive: true }} iconColor="text-primary" iconBgColor="bg-primary/10" />
        <StatCard icon={CheckCircle} label="Active" value={activeCount.toString()} iconColor="text-success" iconBgColor="bg-success/10" />
        <StatCard icon={Clock} label="KYC Pending" value={kycPending.toString()} iconColor="text-warning" iconBgColor="bg-warning/10" />
        <StatCard icon={UserX} label="Suspended" value={suspendedCount.toString()} iconColor="text-destructive" iconBgColor="bg-destructive/10" />
      </div>

      {/* KYC Pending Alert */}
      {kycPending > 0 && (
        <Card
          className="flex cursor-pointer items-center gap-3 border-warning/40 bg-warning/5 p-4 transition-colors hover:bg-warning/10"
          onClick={() => setActiveTab("kyc-review")}
        >
          <ScanLine className="size-5 text-warning shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-warning">{kycPending} KYC application{kycPending > 1 ? "s" : ""} pending review</p>
            <p className="text-xs text-muted-foreground">Review and verify identity documents</p>
          </div>
          <ChevronRight className="size-4 text-muted-foreground shrink-0" />
        </Card>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search users by name or email..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
        </div>
        <Button variant="outline" size="icon" className="w-full sm:w-10" onClick={() => setShowFilter(true)} aria-label="Filter users">
          <Filter className="size-4" />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="w-full sm:w-10"
          onClick={() => {
            refreshData();
            toast.success("Refreshing users");
          }}
          aria-label="Refresh user list"
        >
          <RefreshCw className="size-4" />
        </Button>
      </div>

      {/* Bulk Actions Bar */}
      {selectedIds.length > 0 && (
        <Card className="flex flex-col gap-3 border-primary/30 bg-primary/5 p-3 lg:flex-row lg:items-center">
          <p className="text-sm font-medium">{selectedIds.length} selected</p>
          <div className="flex flex-wrap gap-2 lg:ml-2">
            <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => setBulkAction("activate")}>
              <UserCheck className="size-3.5" />Activate
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs text-destructive hover:text-destructive" onClick={() => setBulkAction("suspend")}>
              <Ban className="size-3.5" />Suspend
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => setBulkAction("export")}>
              <Download className="size-3.5" />Export
            </Button>
          </div>
          <Button size="sm" variant="ghost" className="text-xs lg:ml-auto" onClick={() => setSelectedIds([])}>
            Clear
          </Button>
        </Card>
      )}

      {/* Desktop Table */}
      <div className="hidden md:block">
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px]">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="p-3 w-10">
                    <Checkbox
                      checked={selectedIds.length === filteredUsers.length && filteredUsers.length > 0}
                      onCheckedChange={handleSelectAll}
                    />
                  </th>
                  <th className="p-3 text-left text-sm font-medium">User</th>
                  <th className="p-3 text-left text-sm font-medium">Wallet</th>
                  <th className="p-3 text-left text-sm font-medium">Earnings</th>
                  <th className="p-3 text-left text-sm font-medium">Tasks</th>
                  <th className="p-3 text-left text-sm font-medium">Status</th>
                  <th className="p-3 text-left text-sm font-medium">KYC</th>
                  <th className="p-3 text-left text-sm font-medium">Level</th>
                  <th className="p-3 text-left text-sm font-medium">Joined</th>
                  <th className="p-3 text-left text-sm font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => (
                  <tr
                    key={user.id}
                    className={`border-b transition-colors hover:bg-muted/50 ${selectedIds.includes(user.id) ? "bg-primary/5" : ""}`}
                  >
                    <td className="p-3">
                      <Checkbox
                        checked={selectedIds.includes(user.id)}
                        onCheckedChange={(c) => handleSelectUser(user.id, !!c)}
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <Avatar className="size-8">
                          <AvatarFallback className="bg-primary/10 text-primary">{user.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-medium">{user.name}</p>
                          <p className="text-xs text-muted-foreground">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 text-sm font-medium">
                      {formatCurrency(currency === "USD" ? user.walletUSD : user.walletBDT, currency)}
                    </td>
                    <td className="p-3 text-sm text-success font-medium">
                      ${getUserApprovedEarnings(user.id).toFixed(2)}
                    </td>
                    <td className="p-3 text-sm">{getCompletedTasks(user.id)}</td>
                    <td className="p-3">
	                    <Badge variant="outline" className={user.status === "active" ? "bg-success/10 text-success border-success/30" : "bg-destructive/10 text-destructive border-destructive/30"}>
	                      {user.status}
	                    </Badge>
	                    {user.withdrawalsDisabled && <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">Withdrawals blocked</Badge>}
	                    {user.tasksDisabled && <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">Tasks blocked</Badge>}
	                  </td>
                    <td className="p-3">
                      <Badge variant="outline" className={kycClass(user.kycStatus)}>{user.kycStatus}</Badge>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <div className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                          {user.level ?? 1}
                        </div>
                      </div>
                    </td>
                    <td className="p-3 text-sm text-muted-foreground">{user.joinedDate}</td>
                    <td className="p-3">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label="More options"><MoreVertical className="size-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleViewUser(user.id)}>
                            <Eye className="mr-2 size-4" />View Profile
                          </DropdownMenuItem>
                          {user.kycStatus === "pending" && (
                            <DropdownMenuItem onClick={() => setActiveTab("kyc-review")}>
                              <ScanLine className="mr-2 size-4" />Review KYC
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => { setResetTarget(user); setResetPwd(""); }}>
                            <Lock className="mr-2 size-4" />Reset password
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {user.status === "active" ? (
                            <DropdownMenuItem className="text-destructive" onClick={() => setSuspendTarget(user)}>
                              <Ban className="mr-2 size-4" />Suspend User
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem className="text-success" onClick={() => setReactivateTarget(user)}>
                              <UserCheck className="mr-2 size-4" />Reactivate
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 border-t px-4 py-3 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>Showing {filteredUsers.length} of {users.length} users</span>
            <Button variant="ghost" size="sm" onClick={() => exportUsers("all")}>
              <Download className="size-3.5 mr-1.5" />Export All
            </Button>
          </div>
        </Card>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-3 md:hidden">
        {filteredUsers.map((user) => (
          <Card key={user.id} className={`p-4 ${selectedIds.includes(user.id) ? "border-primary/40 bg-primary/5" : ""}`}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-3">
                <Checkbox
                  checked={selectedIds.includes(user.id)}
                  onCheckedChange={(c) => handleSelectUser(user.id, !!c)}
                />
                <Avatar>
                  <AvatarFallback className="bg-primary/10 text-primary">{user.name.charAt(0)}</AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-medium">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                </div>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon"><MoreVertical className="size-4" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => handleViewUser(user.id)}><Eye className="mr-2 size-4" />View Profile</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => { setResetTarget(user); setResetPwd(""); }}>
                    <Lock className="mr-2 size-4" />Reset password
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {user.status === "active" ? (
                    <DropdownMenuItem className="text-destructive" onClick={() => setSuspendTarget(user)}>
                      <Ban className="mr-2 size-4" />Suspend
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem className="text-success" onClick={() => setReactivateTarget(user)}>
                      <UserCheck className="mr-2 size-4" />Reactivate
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-3">
              <div className="rounded-lg bg-muted/50 p-2">
                <p className="text-sm font-semibold">{formatCurrency(currency === "USD" ? user.walletUSD : user.walletBDT, currency)}</p>
                <p className="text-xs text-muted-foreground">Balance</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-2">
                <p className="text-sm font-semibold text-success">${getUserApprovedEarnings(user.id).toFixed(1)}</p>
                <p className="text-xs text-muted-foreground">Earned</p>
              </div>
              <div className="rounded-lg bg-muted/50 p-2">
                <p className="text-sm font-semibold">{getCompletedTasks(user.id)}</p>
                <p className="text-xs text-muted-foreground">Tasks</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
	              <Badge variant="outline" className={user.status === "active" ? "bg-success/10 text-success border-success/30" : "bg-destructive/10 text-destructive border-destructive/30"}>
	                {user.status}
	              </Badge>
	              {user.withdrawalsDisabled && <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">Withdrawals blocked</Badge>}
	              {user.tasksDisabled && <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">Tasks blocked</Badge>}
	              <Badge variant="outline" className={kycClass(user.kycStatus)}>{user.kycStatus}</Badge>
              <span className="ml-auto text-xs text-muted-foreground">Lv.{user.level}</span>
            </div>
          </Card>
        ))}
      </div>

      {/* Bulk Action Confirm */}
      <ConfirmDialog
        open={bulkAction !== null}
        onOpenChange={(o) => { if (!o) setBulkAction(null); }}
        title={`Bulk ${bulkAction ? bulkAction.charAt(0).toUpperCase() + bulkAction.slice(1) : ""}?`}
        description={`This will apply "${bulkAction}" to ${selectedIds.length} selected users. Continue?`}
        confirmLabel="Confirm"
        variant={bulkAction === "suspend" ? "destructive" : "default"}
        onConfirm={handleBulkConfirm}
      />

      {/* Suspend Confirm */}
      <ConfirmDialog
        open={suspendTarget !== null}
        onOpenChange={(open) => { if (!open) setSuspendTarget(null); }}
        title={`Suspend ${suspendTarget?.name}?`}
        description={`This will suspend ${suspendTarget?.name}'s account. They will lose access until manually reinstated.`}
        confirmLabel="Suspend User"
        variant="destructive"
        onConfirm={handleConfirmSuspend}
      />

      {/* Reactivate Confirm */}
      <ConfirmDialog
        open={reactivateTarget !== null}
        onOpenChange={(open) => { if (!open) setReactivateTarget(null); }}
        title={`Reactivate ${reactivateTarget?.name}?`}
        description={`This will restore ${reactivateTarget?.name}'s account access.`}
        confirmLabel="Reactivate User"
        onConfirm={handleConfirmReactivate}
      />

      {/* Filter Dialog */}
      <Dialog open={showFilter} onOpenChange={setShowFilter}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Filter Users</DialogTitle>
            <DialogDescription>Filter users by status and KYC verification</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Account Status</Label>
              <Select value={filters.status} onValueChange={(val) => setFilters({ ...filters, status: val })}>
                <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>KYC Status</Label>
              <Select value={filters.kycStatus} onValueChange={(val) => setFilters({ ...filters, kycStatus: val })}>
                <SelectTrigger className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All KYC Statuses</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleResetFilters}>Reset</Button>
            <Button onClick={handleApplyFilters}>Apply Filters</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* User Detail Dialog */}
      <Dialog open={selectedUser !== null} onOpenChange={() => setSelectedUser(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>User Profile</DialogTitle>
            <DialogDescription>Full account details and transaction history</DialogDescription>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-5">
              {/* Avatar + Info */}
              <div className="flex items-center gap-4">
                <Avatar className="size-16">
                  <AvatarFallback className="text-xl bg-primary/10 text-primary">{selectedUser.name.charAt(0)}</AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <h3 className="font-semibold">{selectedUser.name}</h3>
                  <p className="text-sm text-muted-foreground">{selectedUser.email}</p>
                  <div className="mt-2 flex items-center gap-2 flex-wrap">
	                    <Badge variant="outline" className={selectedUser.status === "active" ? "bg-success/10 text-success border-success/30" : "bg-destructive/10 text-destructive border-destructive/30"}>
	                      {selectedUser.status}
	                    </Badge>
	                    {selectedUser.withdrawalsDisabled && <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">Withdrawals blocked</Badge>}
	                    {selectedUser.tasksDisabled && <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">Tasks blocked</Badge>}
	                    <Badge variant="outline" className={kycClass(selectedUser.kycStatus)}>{selectedUser.kycStatus} KYC</Badge>
                    <Badge variant="outline">Level {selectedUser.level}</Badge>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Wallet Balances */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1"><Wallet className="size-4" /><p className="text-xs">USD Balance</p></div>
                  <p className="text-xl font-semibold">${selectedUser.walletUSD.toFixed(2)}</p>
                </div>
                <div className="rounded-xl border p-3">
                  <div className="flex items-center gap-2 text-muted-foreground mb-1"><DollarSign className="size-4" /><p className="text-xs">BDT Balance</p></div>
                  <p className="text-xl font-semibold">৳{selectedUser.walletBDT.toFixed(0)}</p>
                </div>
              </div>

              {/* Performance Stats */}
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { label: "Total Earned", val: `$${getUserApprovedEarnings(selectedUser.id).toFixed(2)}`, color: "text-success" },
                  { label: "Completed Tasks", val: getCompletedTasks(selectedUser.id), color: "text-primary" },
                  { label: "Referrals", val: selectedUser.totalReferrals ?? selectedReferralCount, color: "text-secondary" },
                ].map((s, i) => (
                  <div key={`stat-${i}-${s.label}`} className="rounded-xl bg-muted/50 p-3 text-center">
                    <p className={`font-semibold ${s.color}`}>{s.val}</p>
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                  </div>
                ))}
              </div>

	              {/* Account Info */}
              <div>
                <Label className="text-sm font-medium">Account Details</Label>
                <div className="mt-2 space-y-2">
                  {[
                    { icon: Mail, label: "Email", val: selectedUser.email },
                    { icon: Mail, label: "Phone", val: selectedUser.phone ?? emptyValue },
                    { icon: Calendar, label: "Member Since", val: selectedUser.joinedDate },
                    { icon: Users, label: "Referral Code", val: selectedUser.referralCode ?? emptyValue },
                    {
                      icon: Users,
                      label: "Referred By",
                      val: selectedUser.referredBy
                        ? selectedReferrer
                          ? `${selectedReferrer.name} (${selectedReferrer.email || selectedReferrer.id})`
                          : selectedUser.referredBy
                        : "Direct signup",
                    },
                    { icon: Calendar, label: "Address", val: selectedUser.address ?? emptyValue },
                  ].map((item, i) => {
                    const Icon = item.icon;
                    return (
                      <div key={`detail-${i}-${item.label}`} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-2"><Icon className="size-4 text-muted-foreground" /><span className="text-sm">{item.label}</span></div>
                        <span className="text-sm text-muted-foreground">{item.val}</span>
                      </div>
                    );
                  })}
                </div>
	              </div>

	              {/* Upgrade / Agent Status */}
	              <div>
	                <Label className="text-sm font-medium">Upgrade / Agent Status</Label>
	                <div className="mt-2 rounded-lg border p-3">
	                  <p className="text-sm font-medium">
	                    {selectedUser.role === "agent" ? "Upgraded Agent" : "Normal User"}
	                  </p>
	                  <p className="mt-1 text-xs text-muted-foreground">
	                    Agents are upgraded users with campaign creation, recharge, review, and custom reward capabilities.
	                  </p>
	                </div>
	              </div>

	              {/* Access Controls */}
	              <div>
	                <Label className="text-sm font-medium">Access Controls</Label>
	                <div className="mt-2 space-y-3 rounded-lg border p-3">
	                  <div className="flex items-center justify-between gap-3">
	                    <div className="flex items-center gap-2">
	                      <Lock className="size-4 text-muted-foreground" />
	                      <div>
	                        <p className="text-sm font-medium">Suspend login</p>
	                        <p className="text-xs text-muted-foreground">Suspended users are signed out and cannot use the app.</p>
	                      </div>
	                    </div>
	                    <Switch
	                      checked={selectedUser.status === "suspended"}
	                      disabled={isSavingAccess}
	                      onCheckedChange={(checked) => void handleUpdateAccess(selectedUser, { status: checked ? "suspended" : "active" })}
	                    />
	                  </div>
	                  <div className="flex items-center justify-between gap-3">
	                    <div>
	                      <p className="text-sm font-medium">Disable withdrawals</p>
	                      <p className="text-xs text-muted-foreground">User can log in and do tasks, but cannot request withdrawals.</p>
	                    </div>
	                    <Switch
	                      checked={Boolean(selectedUser.withdrawalsDisabled)}
	                      disabled={isSavingAccess}
	                      onCheckedChange={(checked) => void handleUpdateAccess(selectedUser, { withdrawalsDisabled: checked })}
	                    />
	                  </div>
	                  <div className="flex items-center justify-between gap-3">
	                    <div>
	                      <p className="text-sm font-medium">Disable task picking</p>
	                      <p className="text-xs text-muted-foreground">User can keep login and wallet access, but cannot pick or submit tasks.</p>
	                    </div>
	                    <Switch
	                      checked={Boolean(selectedUser.tasksDisabled)}
	                      disabled={isSavingAccess}
	                      onCheckedChange={(checked) => void handleUpdateAccess(selectedUser, { tasksDisabled: checked })}
	                    />
	                  </div>
	                  <div>
	                    <Label className="text-xs text-muted-foreground">Restriction note</Label>
	                    <Textarea
	                      value={restrictionNote}
	                      onChange={(event) => setRestrictionNote(event.target.value)}
	                      placeholder="Internal reason for access restrictions..."
	                      className="mt-2"
	                      rows={3}
	                    />
	                  </div>
	                </div>
	              </div>

	              {/* KYC Info */}
              <div>
                <Label className="text-sm font-medium">KYC Information</Label>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Status</p>
                    <Badge variant="outline" className={`mt-2 ${kycClass(selectedUser.kycStatus)}`}>
                      {selectedUser.kycStatus}
                    </Badge>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Rejection Reason</p>
                    <p className="mt-2 text-sm">{selectedUser.kycRejectionReason ?? emptyValue}</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Document Photo</p>
                    {selectedUser.kycNidUrl ? (
                      <a className="mt-2 inline-flex text-sm font-medium text-primary hover:underline" href={selectedUser.kycNidUrl} target="_blank" rel="noreferrer">
                        Open document
                      </a>
                    ) : (
                      <p className="mt-2 text-sm">{emptyValue}</p>
                    )}
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Selfie Photo</p>
                    {selectedUser.kycSelfieUrl ? (
                      <a className="mt-2 inline-flex text-sm font-medium text-primary hover:underline" href={selectedUser.kycSelfieUrl} target="_blank" rel="noreferrer">
                        Open selfie
                      </a>
                    ) : (
                      <p className="mt-2 text-sm">{emptyValue}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Working History — submissions this user has made */}
              {(() => {
                const userSubs = submissions
                  .filter((sub) => sub.userId === selectedUser.id)
                  .slice(0, 8);
                if (userSubs.length === 0) {
                  return (
                    <div>
                      <Label className="text-sm font-medium">Working History</Label>
                      <p className="mt-2 rounded-lg border p-3 text-sm text-muted-foreground">
                        This user has not submitted any task proofs yet.
                      </p>
                    </div>
                  );
                }
                const approved = userSubs.filter((s) => s.status === "approved").length;
                const pending = userSubs.filter((s) => s.status === "pending").length;
                const rejected = userSubs.filter((s) => s.status === "rejected").length;
                return (
                  <div>
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium">Working History</Label>
                      <div className="flex gap-2 text-xs">
                        <Badge variant="outline" className="bg-success/10 text-success border-success/30">{approved} approved</Badge>
                        <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">{pending} pending</Badge>
                        <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">{rejected} rejected</Badge>
                      </div>
                    </div>
                    <div className="mt-2 space-y-2">
                      {userSubs.map((sub) => {
                        const parentTask = tasks.find((t) => t.id === sub.taskId);
                        return (
                          <div key={sub.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-medium truncate">{sub.taskTitle || parentTask?.title || "Task"}</p>
                                <Badge variant="outline" className={`text-xs capitalize ${
                                  sub.status === "approved" ? "bg-success/10 text-success border-success/30" :
                                  sub.status === "pending" ? "bg-warning/10 text-warning border-warning/30" :
                                  "bg-destructive/10 text-destructive border-destructive/30"
                                }`}>{sub.status}</Badge>
                              </div>
                              <p className="text-xs text-muted-foreground">Submitted {sub.submittedAt}</p>
                              {sub.rejectionReason && (
                                <p className="mt-1 text-xs text-destructive">Reason: {sub.rejectionReason}</p>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-semibold text-success">+${sub.rewardUSD.toFixed(2)}</p>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="mt-1 h-auto px-2 py-1 text-xs"
                                onClick={() => { setSelectedUser(null); setActiveTab("submissions"); }}
                              >
                                Open in Submissions
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Recent Transactions */}
              <div>
                <Label className="text-sm font-medium">Recent Transactions</Label>
                <div className="mt-2 space-y-2">
                  {transactions.filter((transaction) => transaction.userId === selectedUser.id).slice(0, 4).map((tx) => (
                    <div key={tx.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-medium capitalize">{tx.type}</p>
                        <p className="text-xs text-muted-foreground truncate max-w-[200px]">{tx.description}</p>
                        <p className="text-xs text-muted-foreground">{tx.date}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className={`font-semibold ${tx.type === "withdrawal" ? "text-destructive" : "text-success"}`}>
                          {tx.type === "withdrawal" ? "-" : "+"}${tx.amountUSD.toFixed(2)}
                        </p>
                        <Badge variant="outline" className="mt-1 text-xs capitalize">{tx.status}</Badge>
                      </div>
                    </div>
                  ))}
                  {transactions.filter((transaction) => transaction.userId === selectedUser.id).length === 0 && (
                    <p className="py-4 text-center text-sm text-muted-foreground">No transactions yet</p>
                  )}
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSelectedUser(null)}>Close</Button>
            {selectedUser && (
              <Button
                variant="outline"
                onClick={() => {
                  const target = selectedUser;
                  setSelectedUser(null);
                  setResetTarget(target);
                  setResetPwd("");
                }}
              >
                <Lock className="size-4 mr-2" />Reset password
              </Button>
            )}
            {selectedUser && selectedUser.status === "active" && (
              <Button variant="destructive" onClick={() => { setSuspendTarget(selectedUser); setSelectedUser(null); }}>
                <Ban className="size-4 mr-2" />Suspend User
              </Button>
            )}
            {selectedUser && selectedUser.status === "suspended" && (
              <Button
                className="bg-success text-success-foreground hover:bg-success/90"
                onClick={() => { setReactivateTarget(selectedUser); setSelectedUser(null); }}
              >
                <UserCheck className="size-4 mr-2" />Reactivate
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Admin password reset */}
      <Dialog
        open={resetTarget !== null}
        onOpenChange={(o) => {
          if (!o && !resetBusy) {
            setResetTarget(null);
            setResetPwd("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset password</DialogTitle>
            <DialogDescription>
              Set a new password for <span className="font-medium">{resetTarget?.email}</span>. The user
              will be able to sign in with this password immediately. Share it through a secure
              channel and ask them to change it after their next login.
            </DialogDescription>
          </DialogHeader>
          <div>
            <Label htmlFor="reset-pwd">New password (min 8 characters)</Label>
            <Input
              id="reset-pwd"
              type="text"
              value={resetPwd}
              onChange={(e) => setResetPwd(e.target.value)}
              autoComplete="new-password"
              className="mt-2 font-mono"
              placeholder="Type or paste a temporary password"
            />
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              This action is logged in audit_logs and only available to admins.
            </p>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setResetTarget(null);
                setResetPwd("");
              }}
              disabled={resetBusy}
            >
              Cancel
            </Button>
            <Button onClick={() => void handleResetPassword()} disabled={resetBusy || resetPwd.length < 8}>
              {resetBusy ? (
                <RefreshCw className="mr-1 size-3.5 animate-spin" />
              ) : (
                <Lock className="mr-1 size-3.5" />
              )}
              Reset password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
