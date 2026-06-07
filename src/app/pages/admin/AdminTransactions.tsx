import { useEffect, useState } from "react";
import {
  Search, BarChart2, DollarSign, ArrowUpRight, ArrowDownRight,
  Gift, Eye, RefreshCw, Download,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import {
  Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from "../../components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "../../components/ui/select";
import { StatCard } from "../../components/StatCard";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { convertCurrency } from "@/lib/money";
import { useApp } from "../../contexts/AppContext";
import { toast } from "sonner";
import { datedCsvName, downloadCsv } from "@/lib/exportCsv";
import { logAdminExportRemote } from "@/lib/api/mutationApi";
import { fetchAdminDailyVolumeRemote, type DailyVolumeRow } from "@/lib/api/remoteData";

const typeConfig: Record<string, { icon: LucideIcon; label: string; color: string; bg: string; sign: string }> = {
  deposit: { icon: ArrowDownRight, label: "Deposit", color: "text-success", bg: "bg-success/10", sign: "+" },
  withdrawal: { icon: ArrowUpRight, label: "Withdrawal", color: "text-warning", bg: "bg-warning/10", sign: "-" },
  earning: { icon: DollarSign, label: "Earning", color: "text-primary", bg: "bg-primary/10", sign: "+" },
  commission: { icon: Gift, label: "Commission", color: "text-accent-foreground", bg: "bg-accent/10", sign: "+" },
};

const statusConfig: Record<string, { label: string; color: string }> = {
  approved: { label: "Approved", color: "bg-success/10 text-success border-success/30" },
  pending: { label: "Pending", color: "bg-warning/10 text-warning border-warning/30" },
  processing: { label: "Processing", color: "bg-info/10 text-info border-info/30" },
  completed: { label: "Completed", color: "bg-success/10 text-success border-success/30" },
  rejected: { label: "Rejected", color: "bg-destructive/10 text-destructive border-destructive/30" },
  failed: { label: "Failed", color: "bg-destructive/10 text-destructive border-destructive/30" },
};


export function AdminTransactions() {
  const { currency, transactions, profiles } = useApp();
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedTx, setSelectedTx] = useState<(typeof transactions[number] & { userName: string; userAvatar: string }) | null>(null);
  const [dailyVolume, setDailyVolume] = useState<DailyVolumeRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const rows = await fetchAdminDailyVolumeRemote(3650);
      if (!cancelled && rows) setDailyVolume(rows);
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

  // Stats
  const totalVolumeUSD = dailyVolume.length > 0
    ? dailyVolume.reduce((s, row) => s + row.depositVolumeUsd + row.withdrawalVolumeUsd + row.earningVolumeUsd, 0)
    : transactions.reduce((s, t) => s + t.amountUSD, 0);
  const totalDepositsUSD = dailyVolume.length > 0
    ? dailyVolume.reduce((s, row) => s + row.depositVolumeUsd, 0)
    : transactions.filter((t) => t.type === "deposit").reduce((s, t) => s + t.amountUSD, 0);
  const totalWithdrawalsUSD = dailyVolume.length > 0
    ? dailyVolume.reduce((s, row) => s + row.withdrawalVolumeUsd, 0)
    : transactions.filter((t) => t.type === "withdrawal").reduce((s, t) => s + t.amountUSD, 0);
  const totalPayoutsUSD = dailyVolume.length > 0
    ? dailyVolume.reduce((s, row) => s + row.earningVolumeUsd, 0)
    : transactions.filter((t) => t.type === "earning" && t.status === "approved").reduce((s, t) => s + t.amountUSD, 0);
  const totalCommissionsUSD = transactions.filter((t) => t.type === "commission" && t.status === "approved").reduce((s, t) => s + t.amountUSD, 0);
  const pendingCount = transactions.filter((t) => t.status === "pending" || t.status === "processing").length;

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
        className="border-b transition-colors hover:bg-muted/50 cursor-pointer"
        onClick={() => setSelectedTx({ ...txData, userName: user?.name ?? "Unknown", userAvatar: user?.name?.charAt(0) ?? "U" })}
      >
        <td className="p-3">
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
        <td className="p-3">
          <div className="flex items-center gap-2">
            <Avatar className="size-7"><AvatarFallback className="text-xs">{user?.name?.charAt(0) ?? "U"}</AvatarFallback></Avatar>
            <span className="text-sm">{user?.name ?? "Unknown"}</span>
          </div>
        </td>
        <td className="p-3">
          <span className={`text-sm font-semibold ${tc.color}`}>
            {tc.sign}{fmt(txData.amountUSD)}
          </span>
        </td>
        <td className="p-3">
          <Badge variant="outline" className={`text-xs ${sc.color}`}>{sc.label}</Badge>
        </td>
        <td className="p-3 text-sm text-muted-foreground whitespace-nowrap">{txData.date}</td>
        <td className="p-3">
          <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSelectedTx({ ...txData, userName: user?.name ?? "Unknown", userAvatar: user?.name?.charAt(0) ?? "U" }); }}>
            <Eye className="size-3.5" />
          </Button>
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
    return (
      <Card
        className="p-4 cursor-pointer hover:shadow-sm transition-shadow"
        onClick={() => setSelectedTx({ ...txData, userName: user?.name ?? "Unknown", userAvatar: user?.name?.charAt(0) ?? "U" })}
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
              <p className={`font-semibold shrink-0 sm:ml-3 ${tc.color}`}>{tc.sign}{fmt(txData.amountUSD)}</p>
            </div>
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-secondary p-5 text-white">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-12 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
                <BarChart2 className="size-6" />
              </div>
              <div>
                <h2 className="font-semibold">Transaction Ledger</h2>
                <p className="text-sm opacity-90">Complete platform transaction history</p>
              </div>
            </div>
            <Button onClick={handleExport} variant="outline" size="sm" className="w-full gap-2 border-white/30 bg-white/10 text-white hover:bg-white/20 sm:w-auto">
              <Download className="size-4" /> Export CSV
            </Button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm xl:grid-cols-4">
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-lg font-semibold">{transactions.length}</p>
              <p className="text-xs opacity-80">Total Tx</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-lg font-semibold">{fmt(totalVolumeUSD)}</p>
              <p className="text-xs opacity-80">Total Volume</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-lg font-semibold">{pendingCount}</p>
              <p className="text-xs opacity-80">Pending</p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center xl:bg-transparent xl:p-0">
              <p className="text-lg font-semibold">{fmt(totalPayoutsUSD)}</p>
              <p className="text-xs opacity-80">Task Payouts</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={ArrowDownRight} label="Total Deposits" value={fmt(totalDepositsUSD)} iconColor="text-success" iconBgColor="bg-success/10" />
        <StatCard icon={ArrowUpRight} label="Total Withdrawals" value={fmt(totalWithdrawalsUSD)} iconColor="text-warning" iconBgColor="bg-warning/10" />
        <StatCard icon={DollarSign} label="Task Payouts" value={fmt(totalPayoutsUSD)} iconColor="text-primary" iconBgColor="bg-primary/10" />
        <StatCard icon={Gift} label="Commissions" value={fmt(totalCommissionsUSD)} iconColor="text-accent-foreground" iconBgColor="bg-accent/10" />
      </div>

      {/* Volume Chart */}
      <Card className="p-4">
        <h3 className="mb-4 font-medium">Transaction Volume (Last 7 Days)</h3>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={volumeChartData}>
            <defs>
              <linearGradient id="tx-dep" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--success))" stopOpacity={0.2} />
                <stop offset="95%" stopColor="hsl(var(--success))" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="tx-wd" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--warning))" stopOpacity={0.2} />
                <stop offset="95%" stopColor="hsl(var(--warning))" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="tx-earn" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
            <Tooltip
              contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }}
              formatter={(value: number) => [`$${value}`, undefined]}
            />
            <Legend />
            <Area key="area-dep" type="monotone" dataKey="deposits" name="Deposits ($)" stroke="hsl(var(--success))" strokeWidth={2} fill="url(#tx-dep)" />
            <Area key="area-wd" type="monotone" dataKey="withdrawals" name="Withdrawals ($)" stroke="hsl(var(--warning))" strokeWidth={2} fill="url(#tx-wd)" />
            <Area key="area-earn" type="monotone" dataKey="earnings" name="Payouts ($)" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#tx-earn)" />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      {/* Filters */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by user or description..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-9" />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-full sm:w-36"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="deposit">Deposits</SelectItem>
            <SelectItem value="withdrawal">Withdrawals</SelectItem>
            <SelectItem value="earning">Earnings</SelectItem>
            <SelectItem value="commission">Commissions</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-32"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="processing">Processing</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" className="w-full sm:w-10" onClick={() => { setSearchQuery(""); setTypeFilter("all"); setStatusFilter("all"); toast.info("Filters cleared"); }}>
          <RefreshCw className="size-4" />
        </Button>
      </div>

      {/* Results */}
      <p className="text-sm text-muted-foreground">{filteredTx.length} transactions found</p>

      {/* Desktop Table */}
      <div className="hidden md:block">
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="p-3 text-left text-sm font-medium">Transaction</th>
                  <th className="p-3 text-left text-sm font-medium">User</th>
                  <th className="p-3 text-left text-sm font-medium">Amount</th>
                  <th className="p-3 text-left text-sm font-medium">Status</th>
                  <th className="p-3 text-left text-sm font-medium">Date</th>
                  <th className="p-3 text-left text-sm font-medium">View</th>
                </tr>
              </thead>
              <tbody>
                {filteredTx.length === 0 ? (
                  <tr><td colSpan={6} className="py-10 text-center text-sm text-muted-foreground">No transactions match your filters</td></tr>
                ) : (
                  filteredTx.map((tx) => <TxRow key={tx.id} tx={tx} />)
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Mobile Cards */}
      <div className="space-y-2 md:hidden">
        {filteredTx.length === 0 ? (
          <Card className="p-8 text-center">
            <BarChart2 className="mx-auto size-10 text-muted-foreground" />
            <p className="mt-3 text-sm text-muted-foreground">No transactions match your filters</p>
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
                    <p className={`font-semibold ${tc.color}`}>{tc.sign}${selectedTx.amountUSD.toFixed(2)}</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Amount (BDT)</p>
                    <p className="font-semibold">{tc.sign}৳{convertCurrency(selectedTx.amountUSD, "USD", "BDT").toFixed(0)}</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">User</p>
                    <p className="font-medium">{selectedTx.userName}</p>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">Transaction ID</p>
                    <p className="font-mono text-xs">{selectedTx.id}</p>
                  </div>
                </div>
                <div className="rounded-lg border p-3 text-sm">
                  <p className="text-xs text-muted-foreground mb-1">Description</p>
                  <p>{selectedTx.description}</p>
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedTx(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
