import React, { useState } from "react";
import { CheckCircle, Clock, TrendingUp, Users, Sparkles } from "lucide-react";
import { TransactionItem } from "../../components/TransactionItem";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListSurface } from "../../components/ui/list-row";
import { Card } from "../../components/ui/card";
import { FilterChip, FilterChipGroup } from "../../components/ui/filter-chip";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency, formatMoney } from "@/lib/money";
import { StatCardSkeleton } from "../../components/LoadingSkeletons";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "earning", label: "Tasks" },
  { id: "commission", label: "Referrals" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

export function UserEarnings() {
  const { user, currency, transactions, isDataLoading, remoteDataEnabled } = useApp();
  const [activeFilter, setActiveFilter] = useState<FilterId>("all");

  const earnings = transactions.filter(
    (t) => t.userId === user.id && (t.type === "earning" || t.type === "commission"),
  );

  const totalEarnings = earnings.reduce((sum, t) => sum + t.amountUSD, 0);
  const approvedEarnings = earnings
    .filter((t) => t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const pendingEarnings = earnings
    .filter((t) => t.status === "pending")
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const referralEarnings = earnings
    .filter((t) => t.type === "commission" && t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const earningsData = React.useMemo(() => {
    const userEarnings = transactions.filter((t) => t.userId === user.id && t.type === "earning");
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const dateStr = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const taskAmt = userEarnings
        .filter((t) => t.createdAt?.startsWith(dateStr))
        .reduce((s, t) => s + t.amountUSD, 0);
      const refAmt = transactions
        .filter((t) => t.userId === user.id && t.type === "commission" && t.createdAt?.startsWith(dateStr))
        .reduce((s, t) => s + t.amountUSD, 0);
      return { date: label, task: taskAmt, referral: refAmt, total: taskAmt + refAmt };
    });
  }, [transactions, user.id]);

  const fmt = (usd: number) => formatMoney(usd, currency);

  const filteredEarnings =
    activeFilter === "all" ? earnings : earnings.filter((e) => e.type === activeFilter);

  const formatChartTick = (usd: number) => {
    const val = currency === "USD" ? usd : convertCurrency(usd, "USD", "BDT");
    const sym = currency === "USD" ? "$" : "৳";
    const abs = Math.abs(val);
    if (abs >= 1_000_000) {
      return `${sym}${Number((val / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1))}M`;
    }
    if (abs >= 1_000) {
      return `${sym}${Number((val / 1_000).toFixed(abs >= 10_000 ? 0 : 1))}k`;
    }
    return `${sym}${Number(val.toFixed(abs > 0 && abs < 10 ? 1 : 0))}`;
  };

  // Initial-load skeleton only (don't flash during background refreshes).
  if (remoteDataEnabled && isDataLoading && transactions.length === 0) {
    return (
      <PageContainer variant="dashboard">
        <h1 className="sr-only">Earnings</h1>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
        <div className="h-64 w-full animate-pulse rounded-xl bg-muted" />
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      <h1 className="sr-only">Earnings</h1>
      {/* Hero earnings card is the visual top */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card className="gap-0 rounded-2xl border-border/60 bg-gradient-to-br from-success/15 via-card to-card p-4 sm:p-5 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-success/20 text-success-text sm:size-9">
              <TrendingUp className="size-4" strokeWidth={2.25} aria-hidden="true" />
            </span>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Total
            </p>
          </div>
          <p className="mt-2.5 truncate text-xl font-semibold tabular-nums tracking-tight text-success-text sm:mt-3 sm:text-3xl">
            {fmt(totalEarnings)}
          </p>
        </Card>
        <KpiCard label="Approved" value={fmt(approvedEarnings)} icon={CheckCircle} accent="success" />
        <KpiCard label="Pending" value={fmt(pendingEarnings)} icon={Clock} accent="warning" />
        <KpiCard label="Referrals" value={fmt(referralEarnings)} icon={Users} accent="accent" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        <Card className="gap-0 rounded-xl border-border/60 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <TrendingUp className="size-4 text-success-text" aria-hidden="true" />
            <h2 className="text-sm font-semibold">7 days</h2>
          </div>
          <div className="mt-4">
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={earningsData} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="ue-colorTotal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  width={48}
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatChartTick}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                  formatter={(value: number) => fmt(value)}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total"
                  stroke="var(--chart-1)"
                  strokeWidth={2}
                  fill="url(#ue-colorTotal)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="gap-0 rounded-xl border-border/60 p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-accent-text" aria-hidden="true" />
            <h2 className="text-sm font-semibold">Tasks vs Referrals</h2>
          </div>
          <div className="mt-4">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={earningsData} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="date" stroke="var(--muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  width={48}
                  stroke="var(--muted-foreground)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatChartTick}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: "10px",
                    fontSize: "12px",
                  }}
                  formatter={(value: number) => fmt(value)}
                />
                <Bar dataKey="task" name="Task" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                <Bar dataKey="referral" name="Referral" fill="var(--chart-3)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Breakdown list */}
      <div className="space-y-3">
        <FilterChipGroup label="Filter earnings by type">
          {FILTERS.map((f) => (
            <FilterChip
              key={f.id}
              active={activeFilter === f.id}
              label={f.label}
              onClick={() => setActiveFilter(f.id)}
            />
          ))}
        </FilterChipGroup>

        {filteredEarnings.length === 0 ? (
          <Card className="gap-0 p-6 text-center sm:p-8">
            <Sparkles className="mx-auto size-8 text-muted-foreground/60" />
            <p className="mt-3 text-sm font-medium text-muted-foreground">No earnings yet</p>
          </Card>
        ) : (
          <ListSurface>
            {filteredEarnings.map((earning) => (
              <TransactionItem
                key={earning.id}
                {...earning}
                flat
                amount={
                  currency === "USD"
                    ? earning.amountUSD
                    : convertCurrency(earning.amountUSD, "USD", "BDT")
                }
                currency={currency}
              />
            ))}
          </ListSurface>
        )}
      </div>
    </PageContainer>
  );
}
