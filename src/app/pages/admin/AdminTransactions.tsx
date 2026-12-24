import { useEffect, useState } from "react";
import {
  BarChart2, DollarSign, ArrowUpRight, ArrowDownRight,
  Gift, Eye, X, Download,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { PageContainer } from "../../components/ui/page-container";
import { PageHeader } from "../../components/ui/page-header";
import { IconActionButton } from "../../components/ui/icon-action-button";
import { FilterBar, SearchInput } from "../../components/ui/filter-bar";
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from "../../components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../../components/ui/select";
import { StatCard } from "../../components/StatCard";
import { EmptyState } from "../../components/EmptyState";
import { ChartTooltip } from "@/app/components/ui/chart-tooltip";
import { StatCardSkeleton, TransactionItemSkeleton } from "../../components/LoadingSkeletons";
import { Skeleton } from "../../components/ui/skeleton";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { convertCurrency } from "@/lib/money";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import { datedCsvName, downloadCsv } from "@/lib/exportCsv";
import { logAdminExportRemote } from "@/lib/api/mutationApi";
import {
  fetchAdminDailyVolumeRemote,
  fetchAdminOverviewStatsRemote,
  type AdminOverviewStats,
  type DailyVolumeRow,
} from "@/lib/api/remoteData";

const typeConfig: Record<string, { icon: LucideIcon; label: string; color: string; bg: string; sign: string }> = {
  deposit: { icon: ArrowDownRight, label: "Deposit", color: "text-success-text", bg: "bg-success/10", sign: "+" },
  withdrawal: { icon: ArrowUpRight, label: "Withdrawal", color: "text-warning-text", bg: "bg-warning/10", sign: "-" },
  earning: { icon: DollarSign, label: "Earning", color: "text-primary", bg: "bg-primary/10", sign: "+" },
  commission: { icon: Gift, label: "Commission", color: "text-accent-text", bg: "bg-accent/10", sign: "+" },
};

const statusConfig: Record<string, { label: string; color: string }> = {
  approved: { label: "Approved", color: "bg-success/10 text-success-text border-success/30" },
  pending: { label: "Pending", color: "bg-warning/10 text-warning-text border-warning/30" },
  processing: { label: "Processing", color: "bg-info/10 text-info border-info/30" },
  completed: { label: "Completed", color: "bg-success/10 text-success-text border-success/30" },
  rejected: { label: "Rejected", color: "bg-destructive/10 text-destructive-text border-destructive/30" },
  failed: { label: "Failed", color: "bg-destructive/10 text-destructive-text border-destructive/30" },
};


export function AdminTransactions() {
  const { currency, transactions, profiles, isDataLoading, remoteDataEnabled } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedTx, setSelectedTx] = useState<(typeof transactions[number] & { userName: string; userAvatar: string }) | null>(null);
  const [overviewStats, setOverviewStats] = useState<AdminOverviewStats | null>(null);
  const [dailyVolume, setDailyVolume] = useState<DailyVolumeRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [overview, rows] = await Promise.all([
        fetchAdminOverviewStatsRemote(),
        fetchAdminDailyVolumeRemote(30),
      ]);
      if (cancelled) return;
      if (overview) setOverviewStats(overview);
      if (rows) setDailyVolume(rows);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  // Build volume chart from real transaction data (last 7 distinct dates)
  const last7Dates = [...new Set(transactions.map((t) => t.date))].sort().slice(-7);
  const volumeChartData = dailyVolume.length > 0
    ? dailyVolume.slice(-7).map((row) => ({
      date: new Date(row.statDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      deposits: row.depositVolumeUsd,
      withdrawals: row.withdrawalVolumeUsd,
      earnings: row.earningVolumeUsd,
      commissions: 0,
    }))
    : last7Dates.map((date) => {
      const dayTxs = transactions.filter((t) => t.date === date);
      return {
        date,
        deposits: dayTxs.filter((t) => t.type === "deposit").reduce((s, t) => s + t.amountUSD, 0),
        withdrawals: dayTxs.filter((t) => t.type === "withdrawal").reduce((s, t) => s + t.amountUSD, 0),
        earnings: dayTxs.filter((t) => t.type === "earning").reduce((s, t) => s + t.amountUSD, 0),
        commissions: dayTxs.filter((t) => t.type === "commission").reduce((s, t) => s + t.amountUSD, 0),
      };
    });

  // Stats (lifetime totals from overviewStats RPC)
  const totalDepositsUSD = overviewStats?.lifetimeDepositsUsd ?? transactions.filter((t) => t.type === "deposit").reduce((s, t) => s + t.amountUSD, 0);
  const totalWithdrawalsUSD = overviewStats?.lifetimeWithdrawalsUsd ?? transactions.filter((t) => t.type === "withdrawal").reduce((s, t) => s + t.amountUSD, 0);
  const totalPayoutsUSD = overviewStats?.lifetimeEarningsUsd ?? transactions.filter((t) => t.type === "earning" && t.status === "approved").reduce((s, t) => s + t.amountUSD, 0);
  const totalCommissionsUSD = transactions.filter((t) => t.type === "commission" && t.status === "approved").reduce((s, t) => s + t.amountUSD, 0);

  const hasFilters = Boolean(searchQuery || typeFilter !== "all" || statusFilter !== "all");

  const filteredTx = transactions.filter((t) => {
    const matchesSearch = t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (profiles.find((profile) => profile.id === t.userId)?.name.toLowerCase().includes(searchQuery.toLowerCase()) ?? false);
    const matchesType = typeFilter === "all" || t.type === typeFilter;
    const matchesStatus = statusFilter === "all" || t.status === statusFilter;
    return matchesSearch && matchesType && matchesStatus;
  });

  const handleExport = () => {
    try {
      downloadCsv(
        datedCsvName("admin_transactions"),
        filteredTx.map((t) => {
          const user = profiles.find((profile) => profile.id === t.userId);
          return {
            id: t.id,
            user_id: t.userId,
            user_name: user?.name ?? "Unknown",
            type: t.type,
            amount_usd: t.amountUSD,
            status: t.status,
            date: t.date,
            description: t.description,
          };
        }),
      );
      void logAdminExportRemote("admin_transactions", filteredTx.length, {
        typeFilter,
        statusFilter,
      });
      toast.success(`Exported ${filteredTx.length} transactions`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    }
  };

  const TxRow = ({ tx }: { tx: unknown }) => {
    const txData = tx as typeof transactions[number];
    const user = profiles.find((profile) => profile.id === txData.userId);
    const tc = typeConfig[txData.type] ?? typeConfig.earning;
    const sc = statusConfig[txData.status] ?? statusConfig.pending;
    const Icon = tc.icon;
    return (
      <tr
        className="group cursor-pointer transition-colors hover:bg-muted"
        onClick={() => setSelectedTx({ ...txData, userName: user?.name ?? "Unknown", userAvatar: user?.name?.charAt(0) ?? "U" })}
      >
        <td className="border-b border-border p-3 group-last:border-b-0">
          <div className="flex items-center gap-3">
            <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${tc.bg}`}>
              <Icon className={`size-4 ${tc.color}`} />
            </div>
            <div>
              <p className="text-sm font-medium">{tc.label}</p>
              <p className="text-xs text-muted-foreground line-clamp-1 max-w-[180px]">{txData.description}</p>
            </div>
          </div>
        </td>
        <td className="border-b border-border p-3 group-last:border-b-0">
          <div className="flex items-center gap-2">
            <Avatar className="size-7"><AvatarFallback className="text-xs">{user?.name?.charAt(0) ?? "U"}</AvatarFallback></Avatar>
            <span className="text-sm">{user?.name ?? "Unknown"}</span>
          </div>
        </td>
        <td className="border-b border-border p-3 group-last:border-b-0">
          <span className={`text-sm font-semibold tabular-nums ${tc.color}`}>
            {tc.sign}{fmt(txData.amountUSD)}
          </span>
        </td>
        <td className="border-b border-border p-3 group-last:border-b-0">
          <Badge variant="outline" className={`text-xs ${sc.color}`}>{sc.label}</Badge>
        </td>
        <td className="whitespace-nowrap border-b border-border p-3 text-sm tabular-nums text-muted-foreground group-last:border-b-0">{txData.date}</td>
        <td className="sticky right-0 z-10 border-b border-l border-border/60 border-b-border bg-card p-3 text-right transition-colors group-hover:bg-muted group-last:border-b-0">
          <IconActionButton
            label="View transaction"
            size="icon-sm"
            variant="ghost"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedTx({ ...txData, userName: user?.name ?? "Unknown", userAvatar: user?.name?.charAt(0) ?? "U" });
            }}
          >
            <Eye className="size-4" aria-hidden="true" />
          </IconActionButton>
        </td>
      </tr>
    );
  };

  const TxCard = ({ tx }: { tx: unknown }) => {
    const txData = tx as typeof transactions[number];
    const user = profiles.find((profile) => profile.id === txData.userId);
    const tc = typeConfig[txData.type] ?? typeConfig.earning;
    const sc = statusConfig[txData.status] ?? statusConfig.pending;
    const Icon = tc.icon;
    const openDetails = () =>
      setSelectedTx({ ...txData, userName: user?.name ?? "Unknown", userAvatar: user?.name?.charAt(0) ?? "U" });
    return (
      <Card
        role="button"
        tabIndex={0}
        aria-label={`View ${tc.label} transaction for ${user?.name ?? "Unknown"}`}
        className="gap-0 p-4 cursor-pointer hover:shadow-sm transition-shadow focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        onClick={openDetails}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openDetails();
          }
        }}
      >
        <div className="flex items-start gap-3">
          <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tc.bg}`}>
            <Icon className={`size-5 ${tc.color}`} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium">{tc.label}</p>
                  <Badge variant="outline" className={`py-0 text-xs ${sc.color}`}>{sc.label}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{txData.description}</p>
                <p className="text-xs text-muted-foreground mt-1">{user?.name ?? "Unknown"} • {txData.date}</p>
              </div>
              <p className={`shrink-0 font-semibold tabular-nums sm:ml-3 ${tc.color}`}>{tc.sign}{fmt(txData.amountUSD)}</p>
            </div>
          </div>
        </div>
      </Card>
    );
  };

  if (remoteDataEnabled && isDataLoading && transactions.length === 0 && !overviewStats) {
    return (
      <PageContainer variant="dashboard">
        <PageHeader
          variant="default"
          icon={BarChart2}
          eyebrow="Admin"
          title="Transaction Ledger"
          description="Complete platform transaction history"
        />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <Card className="gap-3 p-4">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-56 w-full rounded-xl" />
        </Card>
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <TransactionItemSkeleton key={i} />
          ))}
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      {/* Header */}
      <PageHeader
        variant="default"
        icon={BarChart2}
        eyebrow="Admin"
        title="Transaction Ledger"
        description="Complete platform transaction history"
        action={
          <Button size="sm" variant="outline" onClick={handleExport} className="w-full gap-2 sm:w-auto">
            <Download className="size-4" aria-hidden="true" /> Export CSV
          </Button>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon={ArrowDownRight} label="Total Deposits" value={fmt(totalDepositsUSD)} iconColor="text-success-text" iconBgColor="bg-success/10" />
        <StatCard icon={ArrowUpRight} label="Total Withdrawals" value={fmt(totalWithdrawalsUSD)} iconColor="text-warning-text" iconBgColor="bg-warning/10" />
        <StatCard icon={DollarSign} label="Task Payouts" value={fmt(totalPayoutsUSD)} iconColor="text-primary" iconBgColor="bg-primary/10" />
        <StatCard icon={Gift} label="Commissions" value={fmt(totalCommissionsUSD)} iconColor="text-accent-text" iconBgColor="bg-accent/10" />
      </div>

      {/* Volume Chart */}
      <Card className="gap-0 p-4">
        <h2 className="mb-4 text-base font-medium">Transaction Volume (Last 7 Days)</h2>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={volumeChartData}>
            <defs>
              <linearGradient id="tx-dep" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--success)" stopOpacity={0.2} />
                <stop offset="95%" stopColor="var(--success)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="tx-wd" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--warning)" stopOpacity={0.2} />
                <stop offset="95%" stopColor="var(--warning)" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="tx-earn" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.2} />
                <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} />
            <YAxis
              width={40}
              stroke="var(--muted-foreground)"
              fontSize={11}
              tickFormatter={(v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`)}
            />
            <Tooltip content={<ChartTooltip prefix="$" />} />
            <Legend />
            <Area key="area-dep" type="monotone" dataKey="deposits" name="Deposits ($)" stroke="var(--success)" strokeWidth={2} fill="url(#tx-dep)" />
            <Area key="area-wd" type="monotone" dataKey="withdrawals" name="Withdrawals ($)" stroke="var(--warning)" strokeWidth={2} fill="url(#tx-wd)" />
            <Area key="area-earn" type="monotone" dataKey="earnings" name="Payouts ($)" stroke="var(--primary)" strokeWidth={2} fill="url(#tx-earn)" />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      {/* Filters */}
      <FilterBar className="sm:flex-wrap">
        <SearchInput
          value={searchQuery}
          onValueChange={setSearchQuery}
          placeholder="Search by user or description..."
          className="min-w-[200px]"
        />
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger aria-label="Filter by transaction type" className="w-full sm:w-36"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="deposit">Deposits</SelectItem>
            <SelectItem value="withdrawal">Withdrawals</SelectItem>
            <SelectItem value="earning">Earnings</SelectItem>
            <SelectItem value="commission">Commissions</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger aria-label="Filter by transaction status" className="w-full sm:w-32"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="processing">Processing</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
        {hasFilters && (
          <Button
            variant="outline"
            className="w-full gap-2 sm:w-auto"
            onClick={() => { setSearchQuery(""); setTypeFilter("all"); setStatusFilter("all"); toast.info("Filters cleared"); }}
          >
            <X className="size-4" aria-hidden="true" />
            Clear filters
          </Button>
        )}
      </FilterBar>

      {/* Results */}
      <p className="text-sm text-muted-foreground tabular-nums">{filteredTx.length} transactions found</p>

      {/* Desktop Table */}
      <div className="hidden lg:block">
        <Card className="gap-0 overflow-hidden">
          <div
            tabIndex={0}
            role="region"
            aria-label="Transactions table"
            className="overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <table className="w-full min-w-[760px] border-separate border-spacing-0">
              <thead className="bg-muted">
                <tr>
                  <th className="border-b border-border bg-muted px-3 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Transaction</th>
                  <th className="border-b border-border bg-muted px-3 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">User</th>
                  <th className="border-b border-border bg-muted px-3 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Amount</th>
                  <th className="border-b border-border bg-muted px-3 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Status</th>
                  <th className="border-b border-border bg-muted px-3 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">Date</th>
                  <th className="sticky right-0 z-10 w-16 border-b border-l border-border/60 border-b-border bg-muted px-3 py-3 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">View</th>
                </tr>
              </thead>
              <tbody>
                {filteredTx.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-2">
                      <EmptyState
                        compact
                        icon={BarChart2}
                        title={hasFilters ? "No transactions match your filters" : "No transactions yet"}
                        description={
                          hasFilters
                            ? "Try broadening your search or resetting the active filters."
                            : "Platform deposits, withdrawals, earnings, and commissions will appear here."
                        }
                        actionLabel={hasFilters ? "Clear filters" : undefined}
                        onAction={
                          hasFilters
                            ? () => {
                                setSearchQuery("");
                                setTypeFilter("all");
                                setStatusFilter("all");
                              }
                            : undefined
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  filteredTx.map((tx) => <TxRow key={tx.id} tx={tx} />)
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Mobile & Tablet Cards */}
      <div className="space-y-2 lg:hidden">
        {filteredTx.length === 0 ? (
          <Card className="gap-0 p-4">
            <EmptyState
              compact
              icon={BarChart2}
              title={hasFilters ? "No transactions match your filters" : "No transactions yet"}
              description={
                hasFilters
                  ? "Try broadening your search or resetting the active filters."
                  : "Platform deposits, withdrawals, earnings, and commissions will appear here."
              }
              actionLabel={hasFilters ? "Clear filters" : undefined}
              onAction={
                hasFilters
                  ? () => {
                      setSearchQuery("");
                      setTypeFilter("all");
                      setStatusFilter("all");
                    }
                  : undefined
              }
            />
          </Card>
        ) : (
          filteredTx.map((tx) => <TxCard key={tx.id} tx={tx} />)
        )}
      </div>

      {/* Transaction Detail Dialog */}
      <Dialog open={selectedTx !== null} onOpenChange={() => setSelectedTx(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Transaction Details</DialogTitle>
            <DialogDescription>Full transaction record</DialogDescription>
          </DialogHeader>
          {selectedTx && (() => {
            const tc = typeConfig[selectedTx.type] ?? typeConfig.earning;
            const sc = statusConfig[selectedTx.status] ?? statusConfig.pending;
            const Icon = tc.icon;
            return (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className={`flex size-12 items-center justify-center rounded-xl ${tc.bg}`}>
                    <Icon className={`size-6 ${tc.color}`} />
                  </div>
                  <div>
                    <p className="font-semibold">{tc.label}</p>
                    <p className="text-sm text-muted-foreground">{selectedTx.date}</p>
                  </div>
                  <Badge variant="outline" className={`ml-auto ${sc.color}`}>{sc.label}</Badge>
                </div>
                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Amount (USD)</p>
                    <p className={`font-semibold tabular-nums ${tc.color}`}>{tc.sign}${selectedTx.amountUSD.toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Amount (BDT)</p>
                    <p className="font-semibold tabular-nums">{tc.sign}৳{convertCurrency(selectedTx.amountUSD, "USD", "BDT").toFixed(0)}</p>
                  </div>
                  <div className="min-w-0 rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">User</p>
                    <p className="break-words font-medium">{selectedTx.userName}</p>
                  </div>
                  <div className="min-w-0 rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Transaction ID</p>
                    <p className="break-all font-mono text-xs">{selectedTx.id}</p>
                  </div>
                </div>
                <div className="min-w-0 rounded-lg border p-3 text-sm">
                  <p className="text-xs text-muted-foreground mb-1">Description</p>
                  <p className="break-words">{selectedTx.description}</p>
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedTx(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
