import { useState, useEffect } from "react";
import {
  Filter, MoreVertical, Ban, Eye, Mail, Calendar, Wallet,
  DollarSign, Briefcase, CheckCircle, TrendingUp, Download,
  Award, BarChart2, Clock, Phone,
} from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { StatCard } from "../../components/StatCard";
import { TaskCardSkeleton } from "../../components/LoadingSkeletons";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { FilterBar, SearchInput } from "../../components/ui/filter-bar";
import { EmptyState } from "../../components/EmptyState";
import { Progress } from "../../components/ui/progress";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "../../components/ui/dialog";
import { Label } from "../../components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { Separator } from "../../components/ui/separator";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "../../components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import type { User } from "@/lib/models";
import { useApp } from "../../contexts/AppContext";
import { formatCurrency } from "../../components/CurrencyToggle";
import { formatMoney } from "@/lib/money";
import { toast } from "sonner";
import {
  banUserRemote,
  logAdminExportRemote,
  fetchAgentUpgradeRequestsRemote,
  approveAgentUpgradeRemote,
  rejectAgentUpgradeRemote,
} from "@/lib/api/mutationApi";
import { datedCsvName, downloadCsv } from "@/lib/exportCsv";
import {
  fetchAdminOverviewStatsRemote,
  type AdminOverviewStats,
} from "@/lib/api/remoteData";

export function AdminAgents() {
  const { currency, profiles, tasks, transactions } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilter, setShowFilter] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<User | null>(null);
  const [suspendTarget, setSuspendTarget] = useState<User | null>(null);
  const [approveTarget, setApproveTarget] = useState<{ id: string; userId: string; name: string } | null>(null);
  const [declineTarget, setDeclineTarget] = useState<{ id: string; name: string } | null>(null);
  const [filters, setFilters] = useState({ status: "all", kycStatus: "all" });
  const [upgradeRequests, setUpgradeRequests] = useState<Array<{ id: string; user_id: string; business_name: string; contact_number: string; email: string; created_at: string; profiles?: { full_name?: string; email?: string } | null }>>([]);
  const [upgradeLoading, setUpgradeLoading] = useState(false);
  const [upgradeError, setUpgradeError] = useState(false);
  const [overviewStats, setOverviewStats] = useState<AdminOverviewStats | null>(null);

  useEffect(() => {
    setUpgradeLoading(true);
    setUpgradeError(false);
    fetchAgentUpgradeRequestsRemote()
      .then((data) => setUpgradeRequests(Array.isArray(data) ? data : []))
      .catch(() => setUpgradeError(true))
      .finally(() => setUpgradeLoading(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const overview = await fetchAdminOverviewStatsRemote();
      if (cancelled) return;
      if (overview) setOverviewStats(overview);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const getAgentMetrics = (agentId: string) => {
    const agentTasks = tasks.filter((task) => task.createdBy === agentId);
    const activeTasks = agentTasks.filter((task) => task.status === "available").length;
    const deposits = transactions.filter((transaction) => transaction.userId === agentId && transaction.type === "deposit");
    const totalDeposited = deposits.reduce((sum, transaction) => sum + transaction.amountUSD, 0);
    const totalSlots = agentTasks.reduce((sum, task) => sum + task.totalSlots, 0);
    const filledSlots = agentTasks.reduce((sum, task) => sum + (task.totalSlots - task.slotsAvailable), 0);
    const totalPayout = agentTasks.reduce((sum, task) => sum + task.rewardUSD * (task.totalSlots - task.slotsAvailable), 0);
    const successRate = totalSlots > 0 ? Math.round((filledSlots / totalSlots) * 100) : 0;
    return { tasks: agentTasks.length, activeTasks, totalDeposited, totalSlots, filledSlots, totalPayout, successRate };
  };

  const agents = profiles.filter((profile) => profile.role === "agent");
  const filteredAgents = agents.filter((agent) => {
    const matchesSearch =
      agent.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      agent.email.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filters.status === "all" || agent.status === filters.status;
    const matchesKYC = filters.kycStatus === "all" || agent.kycStatus === filters.kycStatus;
    return matchesSearch && matchesStatus && matchesKYC;
  });

  const totalDeposited = overviewStats?.lifetimeDepositsUsd ?? transactions
    .filter((t) => t.type === "deposit" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);
  const totalAgents = overviewStats?.totalAgents ?? agents.length;
  const activeAgents = agents.filter((a) => a.status === "active").length;
  const totalActiveTasks = tasks.filter((task) => task.status === "available").length;

  const exportAgents = () => {
    downloadCsv(
      datedCsvName("admin_agents"),
      filteredAgents.map((agent) => {
        const metrics = getAgentMetrics(agent.id);
        return {
          id: agent.id,
          name: agent.name,
          email: agent.email,
          status: agent.status,
          kycStatus: agent.kycStatus,
          walletUSD: agent.walletUSD,
          walletBDT: agent.walletBDT,
          tasks: metrics.tasks,
          activeTasks: metrics.activeTasks,
          totalDepositedUSD: metrics.totalDeposited,
          totalSlots: metrics.totalSlots,
          filledSlots: metrics.filledSlots,
          totalPayoutUSD: metrics.totalPayout,
          successRate: metrics.successRate,
          joinedDate: agent.joinedDate,
        };
      }),
    );
    void logAdminExportRemote("admin_agents", filteredAgents.length, {
      statusFilter: filters.status,
      kycFilter: filters.kycStatus,
    });
    toast.success(`Exported ${filteredAgents.length} agent record${filteredAgents.length === 1 ? "" : "s"}`);
  };

  const handleViewAgent = (agentId: string) => {
    const agent = agents.find((profile) => profile.id === agentId);
    if (agent) setSelectedAgent(agent);
  };

  const handleConfirmSuspend = async () => {
    if (!suspendTarget) return;
    try {
      await banUserRemote(suspendTarget.id);
      toast.success(`Agent ${suspendTarget.name} suspended successfully`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to suspend agent");
    } finally {
      setSuspendTarget(null);
    }
  };

  const handleApproveUpgrade = async () => {
    if (!approveTarget) return;
    try {
      await approveAgentUpgradeRemote(approveTarget.id, approveTarget.userId);
      toast.success(`Agent upgrade approved for ${approveTarget.name}`);
      setUpgradeRequests((prev) => prev.filter((r) => r.id !== approveTarget.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to approve upgrade");
    } finally {
      setApproveTarget(null);
    }
  };

  const handleDeclineUpgrade = async () => {
    if (!declineTarget) return;
    try {
      await rejectAgentUpgradeRemote(declineTarget.id);
      toast.success(`Agent upgrade declined for ${declineTarget.name}`);
      setUpgradeRequests((prev) => prev.filter((r) => r.id !== declineTarget.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to decline upgrade");
    } finally {
      setDeclineTarget(null);
    }
  };

  const handleApplyFilters = () => { setShowFilter(false); toast.success("Filters applied"); };
  const handleResetFilters = () => { setFilters({ status: "all", kycStatus: "all" }); };

  return (
    <PageContainer variant="dashboard">
      <PageHeader
        eyebrow="Admin"
        icon={Award}
        title="Agent Management"
        description="Monitor agents, tasks, deposits & performance"
        action={(
          <Button size="sm" variant="outline" onClick={exportAgents}>
            <Download className="size-4" />
            Export
          </Button>
        )}
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 tabular-nums">
        <StatCard icon={Award} label="Total Agents" value={totalAgents.toString()} iconColor="text-success-text" iconBgColor="bg-success/10" />
        <StatCard icon={CheckCircle} label="Active Agents" value={activeAgents.toString()} iconColor="text-success-text" iconBgColor="bg-success/10" />
        <StatCard icon={Briefcase} label="Active Tasks" value={totalActiveTasks.toString()} iconColor="text-primary" iconBgColor="bg-primary/10" />
        <StatCard icon={DollarSign} label="Total Deposits" value={formatMoney(totalDeposited, currency)} iconColor="text-warning-text" iconBgColor="bg-warning/10" />
      </div>

      {/* Search & Filter */}
      <FilterBar>
        <SearchInput
          placeholder="Search agents by name or email..."
          value={searchQuery}
          onValueChange={setSearchQuery}
        />
        <Button variant="outline" className="shrink-0" onClick={() => setShowFilter(true)}>
          <Filter className="size-4" />
          Filter
        </Button>
      </FilterBar>

      {/* Tabs: Agents / Upgrade Requests */}
      <Tabs defaultValue="agents">
        <TabsList variant="scrollable">
          <TabsTrigger value="agents">Agent Roster ({agents.length})</TabsTrigger>
          <TabsTrigger value="upgrades">
            Upgrade Requests
            {upgradeRequests.length > 0 && (
              <Badge className="ml-2 border-0 bg-warning text-xs tabular-nums text-warning-foreground">{upgradeRequests.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Agent Roster Tab */}
        <TabsContent value="agents" className="mt-4">
          {/* Desktop Table */}
          <div className="hidden lg:block">
            <Card className="gap-0 overflow-hidden">
              <div
                tabIndex={0}
                role="region"
                aria-label="Agents table"
                className="overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <table className="w-full min-w-[820px] border-separate border-spacing-0">
                  <thead className="bg-muted">
                    <tr>
                      <th className="border-b border-border bg-muted px-2.5 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Agent</th>
                      <th className="border-b border-border bg-muted px-2.5 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Balance</th>
                      <th className="border-b border-border bg-muted px-2.5 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Deposited</th>
                      <th className="border-b border-border bg-muted px-2.5 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Tasks</th>
                      <th className="border-b border-border bg-muted px-2.5 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Fill Rate</th>
                      <th className="border-b border-border bg-muted px-2.5 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Status</th>
                      <th className="border-b border-border bg-muted px-2.5 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Joined</th>
                      <th className="sticky right-0 z-10 w-16 border-b border-l border-border/60 border-b-border bg-muted px-3 py-3 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAgents.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-2">
                          <EmptyState
                            icon={Award}
                            title="No agents found"
                            description="Try adjusting your search or filter criteria."
                          />
                        </td>
                      </tr>
                    ) : (
                      filteredAgents.map((agent) => {
                        const m = getAgentMetrics(agent.id);
                        return (
                          <tr key={agent.id} className="group transition-colors hover:bg-muted">
                            <td className="border-b border-border px-2.5 py-3 group-last:border-b-0">
                              <div className="flex items-center gap-2.5">
                                <Avatar className="size-9 shrink-0">
                                  <AvatarFallback className="bg-primary/10 text-primary">{agent.name.charAt(0)}</AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <p className="truncate font-medium">{agent.name}</p>
                                  <p className="truncate text-xs text-muted-foreground">{agent.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="whitespace-nowrap border-b border-border px-2.5 py-3 text-sm font-medium tabular-nums group-last:border-b-0">
                              {formatCurrency(currency === "USD" ? agent.walletUSD : agent.walletBDT, currency)}
                            </td>
                            <td className="whitespace-nowrap border-b border-border px-2.5 py-3 text-sm font-medium tabular-nums text-success-text group-last:border-b-0">{formatMoney(m.totalDeposited, currency)}</td>
                            <td className="whitespace-nowrap border-b border-border px-2.5 py-3 text-sm tabular-nums group-last:border-b-0">
                              <span className="font-medium">{m.activeTasks}</span>
                              <span className="text-muted-foreground">/{m.tasks}</span>
                            </td>
                            <td className="border-b border-border px-2.5 py-3 group-last:border-b-0">
                              <div className="flex items-center gap-2">
                                <Progress value={m.successRate} className="h-1.5 w-16" />
                                <span className="text-xs tabular-nums text-muted-foreground">{m.successRate}%</span>
                              </div>
                            </td>
                            <td className="border-b border-border px-2.5 py-3 group-last:border-b-0">
                              <Badge variant="outline" className={agent.status === "active" ? "bg-success/10 text-success-text border-success/30" : "bg-destructive/10 text-destructive-text border-destructive/30"}>
                                {agent.status}
                              </Badge>
                            </td>
                            <td className="whitespace-nowrap border-b border-border px-2.5 py-3 text-sm tabular-nums text-muted-foreground group-last:border-b-0">{agent.joinedDate}</td>
                            <td className="sticky right-0 z-10 border-b border-l border-border/60 border-b-border bg-card px-3 py-3 text-right transition-colors group-hover:bg-muted group-last:border-b-0">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon-sm" aria-label="Agent actions"><MoreVertical className="size-4" /></Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => handleViewAgent(agent.id)}>
                                    <Eye className="mr-2 size-4" />View Details
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem className="text-destructive-text" onClick={() => setSuspendTarget(agent)}>
                                    <Ban className="mr-2 size-4" />Suspend Agent
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="space-y-3 lg:hidden">
            {filteredAgents.length === 0 ? (
              <Card className="gap-0 p-4">
                <EmptyState
                  icon={Award}
                  title="No agents found"
                  description="Try adjusting your search or filter criteria."
                />
              </Card>
            ) : (
              filteredAgents.map((agent) => {
                const m = getAgentMetrics(agent.id);
                return (
                  <Card key={agent.id} className="gap-0 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="shrink-0">
                          <AvatarFallback className="bg-primary/10 text-primary">{agent.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate font-medium">{agent.name}</p>
                          <p className="truncate text-xs text-muted-foreground">{agent.email}</p>
                        </div>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label="Agent actions" className="shrink-0"><MoreVertical className="size-4" /></Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleViewAgent(agent.id)}><Eye className="mr-2 size-4" />View Details</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive-text" onClick={() => setSuspendTarget(agent)}><Ban className="mr-2 size-4" />Suspend</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4 tabular-nums">
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="text-sm font-semibold">{formatCurrency(currency === "USD" ? agent.walletUSD : agent.walletBDT, currency)}</p>
                        <p className="text-xs text-muted-foreground">Balance</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="text-sm font-semibold text-success-text">{formatMoney(m.totalDeposited, currency)}</p>
                        <p className="text-xs text-muted-foreground">Deposited</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="text-sm font-semibold">{m.activeTasks}/{m.tasks}</p>
                        <p className="text-xs text-muted-foreground">Live Tasks</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="text-sm font-semibold">{m.successRate}%</p>
                        <p className="text-xs text-muted-foreground">Fill Rate</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <Badge variant="outline" className={agent.status === "active" ? "bg-success/10 text-success-text border-success/30" : "bg-destructive/10 text-destructive-text border-destructive/30"}>
                        {agent.status}
                      </Badge>
                      <span className="ml-auto text-xs tabular-nums text-muted-foreground">{agent.joinedDate}</span>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </TabsContent>

        {/* Upgrade Requests Tab */}
        <TabsContent value="upgrades" className="mt-4 space-y-3">
          {upgradeLoading && (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <TaskCardSkeleton key={i} />
              ))}
            </div>
          )}
          {!upgradeLoading && upgradeError && (
            <div className="flex flex-col items-center gap-3 py-4 text-center">
              <p className="text-sm text-destructive-text">Failed to load upgrade requests.</p>
              <Button size="sm" variant="outline" onClick={() => {
                setUpgradeLoading(true);
                setUpgradeError(false);
                fetchAgentUpgradeRequestsRemote()
                  .then((data) => setUpgradeRequests(Array.isArray(data) ? data : []))
                  .catch(() => setUpgradeError(true))
                  .finally(() => setUpgradeLoading(false));
              }}>Retry</Button>
            </div>
          )}
          {!upgradeLoading && !upgradeError && upgradeRequests.map((request) => {
            const displayName = request.profiles?.full_name ?? request.email;
            return (
              <Card key={request.id} className="gap-0 border-l-4 border-l-warning p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning/10 font-semibold text-warning-text">
                      {displayName.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{displayName}</p>
                        <Badge variant="outline" className="border-warning/30 text-xs text-warning-text">New Request</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{request.business_name}</p>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Clock className="size-3 shrink-0" />{new Date(request.created_at).toLocaleDateString()}</span>
                        <span className="flex min-w-0 items-center gap-1 break-all"><Mail className="size-3 shrink-0" />{request.email}</span>
                        <span className="flex items-center gap-1"><Phone className="size-3 shrink-0" />{request.contact_number}</span>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 lg:flex lg:shrink-0 lg:flex-col">
                    <Button size="sm" variant="success" onClick={() => setApproveTarget({ id: request.id, userId: request.user_id, name: displayName })}>
                      <CheckCircle className="size-3.5" />Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive-outline"
                      onClick={() => setDeclineTarget({ id: request.id, name: displayName })}
                    >
                      <Ban className="size-3.5" />Decline
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
          {!upgradeLoading && !upgradeError && upgradeRequests.length === 0 && (
            <Card className="gap-0 p-4">
              <EmptyState
                icon={CheckCircle}
                title="No pending upgrade requests"
                description="New agent upgrade applications will appear here."
              />
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Approve Upgrade Confirm */}
      <ConfirmDialog
        open={approveTarget !== null}
        onOpenChange={(o) => { if (!o) setApproveTarget(null); }}
        title="Approve Agent Upgrade?"
        description={`${approveTarget?.name} will be granted full agent access including task creation, deposits, and reviews. Make sure their KYC is verified.`}
        confirmLabel="Approve Agent"
        onConfirm={handleApproveUpgrade}
      />

      {/* Decline Upgrade Confirm */}
      <ConfirmDialog
        open={declineTarget !== null}
        onOpenChange={(open) => { if (!open) setDeclineTarget(null); }}
        title="Decline Agent Upgrade?"
        description={`${declineTarget?.name}'s upgrade request will be marked as rejected. Their current user access will not change.`}
        confirmLabel="Decline Request"
        variant="destructive"
        onConfirm={handleDeclineUpgrade}
      />

      {/* Suspend Confirm */}
      <ConfirmDialog
        open={suspendTarget !== null}
        onOpenChange={(open) => { if (!open) setSuspendTarget(null); }}
        title={`Suspend ${suspendTarget?.name}?`}
        description={`Suspending ${suspendTarget?.name} will pause all their active tasks and block account access.`}
        confirmLabel="Suspend Agent"
        variant="destructive"
        onConfirm={handleConfirmSuspend}
      />

      {/* Filter Dialog */}
      <Dialog open={showFilter} onOpenChange={setShowFilter}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Filter Agents</DialogTitle>
            <DialogDescription>Filter agents by status and verification</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label htmlFor="agent-filter-status">Account Status</Label>
              <Select value={filters.status} onValueChange={(val) => setFilters({ ...filters, status: val })}>
                <SelectTrigger id="agent-filter-status" aria-label="Filter by account status" className="mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="agent-filter-kyc">KYC Status</Label>
              <Select value={filters.kycStatus} onValueChange={(val) => setFilters({ ...filters, kycStatus: val })}>
                <SelectTrigger id="agent-filter-kyc" aria-label="Filter by KYC status" className="mt-2"><SelectValue /></SelectTrigger>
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

      {/* Agent Detail Dialog */}
      <Dialog open={selectedAgent !== null} onOpenChange={() => setSelectedAgent(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Agent Profile</DialogTitle>
            <DialogDescription>Performance details and transaction history</DialogDescription>
          </DialogHeader>
          {selectedAgent && (() => {
            const m = getAgentMetrics(selectedAgent.id);
            return (
              <div className="space-y-5">
                <div className="flex items-center gap-4">
                  <Avatar className="size-16">
                    <AvatarFallback className="text-xl bg-primary/10 text-primary">{selectedAgent.name.charAt(0)}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold">{selectedAgent.name}</h3>
                    <p className="truncate text-sm text-muted-foreground">{selectedAgent.email}</p>
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className={selectedAgent.status === "active" ? "bg-success/10 text-success-text border-success/30" : "bg-destructive/10 text-destructive-text border-destructive/30"}>
                        {selectedAgent.status}
                      </Badge>
                      <Badge variant="outline">Agent</Badge>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Balances */}
                <div className="grid gap-3 sm:grid-cols-2 tabular-nums">
                  <div className="rounded-xl border p-3">
                    <div className="flex items-center gap-2 text-muted-foreground mb-1"><Wallet className="size-4" /><p className="text-xs">USD Balance</p></div>
                    <p className="text-xl font-semibold">${selectedAgent.walletUSD.toFixed(2)}</p>
                  </div>
                  <div className="rounded-xl border p-3">
                    <div className="flex items-center gap-2 text-muted-foreground mb-1"><DollarSign className="size-4" /><p className="text-xs">BDT Balance</p></div>
                    <p className="text-xl font-semibold">৳{selectedAgent.walletBDT.toFixed(0)}</p>
                  </div>
                </div>

                {/* Performance */}
                <div>
                  <Label className="text-sm font-medium">Performance Metrics</Label>
                  <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
                    {[
                      { label: "Tasks Created", val: m.tasks, icon: Briefcase, color: "text-primary" },
                      { label: "Active Tasks", val: m.activeTasks, icon: TrendingUp, color: "text-success-text" },
                      { label: "Total Deposited", val: formatMoney(m.totalDeposited, currency), icon: DollarSign, color: "text-warning-text" },
                      { label: "Task Payouts", val: formatMoney(m.totalPayout, currency), icon: BarChart2, color: "text-foreground" },
                    ].map((item, i) => {
                      const Icon = item.icon;
                      return (
                        <div key={`perf-${i}-${item.label}`} className="rounded-xl bg-muted/50 p-3 text-center">
                          <Icon className={`mx-auto size-4 mb-1 ${item.color}`} />
                          <p className={`font-semibold ${item.color}`}>{item.val}</p>
                          <p className="text-xs text-muted-foreground">{item.label}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Task Fill Rate */}
                <Card className="gap-0 p-4">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium">Task Fill Rate</p>
                    <span className="text-sm font-semibold tabular-nums text-success-text">{m.successRate}%</span>
                  </div>
                  <Progress value={m.successRate} className="h-2" />
                  <p className="mt-2 text-xs tabular-nums text-muted-foreground">
                    {m.filledSlots} of {m.totalSlots} slots filled across {m.tasks} tasks
                  </p>
                </Card>

	                {/* Account Details */}
	                <div>
	                  <Label className="text-sm font-medium">Upgraded User Account</Label>
	                  <div className="mt-2 space-y-2">
                    {[
                      { icon: Mail, label: "Email", val: selectedAgent.email },
                      { icon: Calendar, label: "Member Since", val: selectedAgent.joinedDate },
                    ].map((item, i) => {
                      const Icon = item.icon;
                      return (
                        <div key={`account-${i}-${item.label}`} className="flex flex-col gap-1.5 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                          <div className="flex shrink-0 items-center gap-2"><Icon className="size-4 text-muted-foreground" /><span className="text-sm">{item.label}</span></div>
                          <span className="min-w-0 break-all text-sm text-muted-foreground sm:text-right">{item.val}</span>
                        </div>
                      );
                    })}
	                  </div>
	                </div>

	                {/* Agent Capability Controls */}
	                <div>
	                  <Label className="text-sm font-medium">Agent Business Controls</Label>
	                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
	                    <div className="rounded-lg border p-3">
	                      <p className="text-xs text-muted-foreground">Custom Commission</p>
	                      <p className="mt-1 text-sm font-medium">
	                        {typeof selectedAgent.platformSettings?.customCommissionPct === "number"
	                          ? `${selectedAgent.platformSettings.customCommissionPct}%`
	                          : "Default platform rate"}
	                      </p>
	                    </div>
	                    <div className="rounded-lg border p-3">
	                      <p className="text-xs text-muted-foreground">External Salary / Rewards</p>
	                      <p className="mt-1 text-sm font-medium">
	                        {selectedAgent.platformSettings?.externalSalaryNote || "Not configured"}
	                      </p>
	                    </div>
	                    <div className="rounded-lg border p-3">
	                      <p className="text-xs text-muted-foreground">Campaign Budget Limit</p>
	                      <p className="mt-1 text-sm font-medium">
	                        {typeof selectedAgent.platformSettings?.campaignBudgetLimitUsd === "number"
	                          ? formatMoney(selectedAgent.platformSettings.campaignBudgetLimitUsd, currency)
	                          : "No custom limit"}
	                      </p>
	                    </div>
	                    <div className="rounded-lg border p-3">
	                      <p className="text-xs text-muted-foreground">Recharge / Deposit Status</p>
	                      <p className="mt-1 text-sm font-medium">
	                        {transactions.some((transaction) => transaction.userId === selectedAgent.id && transaction.type === "deposit")
	                          ? "Recharge history available"
	                          : "No recharge yet"}
	                      </p>
	                    </div>
	                  </div>
	                  <p className="mt-2 text-xs text-muted-foreground">
	                    Agents are upgraded users. These fields are ready for custom commission, salary, rewards, and task-budget policy controls.
	                  </p>
	                </div>

	                {/* Tasks Created */}
                <div>
                  <Label className="text-sm font-medium">Recent Tasks Created</Label>
                  <div className="mt-2 space-y-2">
                    {tasks.filter((task) => task.createdBy === selectedAgent.id).slice(0, 4).map((task) => {
                      const fillPct = task.totalSlots > 0 ? Math.round(((task.totalSlots - task.slotsAvailable) / task.totalSlots) * 100) : 0;
                      return (
                        <div key={task.id} className="rounded-lg border p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium">{task.title}</p>
                            <span className="shrink-0 text-sm font-semibold tabular-nums text-success-text">{formatMoney(task.rewardUSD, currency)}</span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <Progress value={fillPct} className="h-1.5 flex-1" />
                            <span className="text-xs tabular-nums text-muted-foreground whitespace-nowrap">{fillPct}% filled</span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                            <span className="capitalize">{task.type.replace("_", " ")}</span>
                            <Badge variant="outline" className="text-xs capitalize">{task.status}</Badge>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Deposit History */}
                <div>
                  <Label className="text-sm font-medium">Deposit History</Label>
                  <div className="mt-2 space-y-2">
                    {transactions.filter((transaction) => transaction.userId === selectedAgent.id && transaction.type === "deposit").slice(0, 3).map((tx) => (
                      <div key={tx.id} className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-sm font-medium">{tx.description}</p>
                          <p className="text-xs text-muted-foreground">{tx.date}</p>
                        </div>
                        <div className="text-left sm:text-right">
                          <p className="font-semibold tabular-nums text-success-text">{formatMoney(tx.amountUSD, currency)}</p>
                          <Badge variant="outline" className="mt-1 text-xs capitalize">{tx.status}</Badge>
                        </div>
                      </div>
                    ))}
                    {transactions.filter((transaction) => transaction.userId === selectedAgent.id && transaction.type === "deposit").length === 0 && (
                      <p className="py-4 text-center text-sm text-muted-foreground">No deposits yet</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSelectedAgent(null)}>Close</Button>
            {selectedAgent && selectedAgent.status === "active" && (
              <Button variant="destructive" onClick={() => { setSuspendTarget(selectedAgent); setSelectedAgent(null); }}>
                <Ban className="size-4 mr-2" />Suspend Agent
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
