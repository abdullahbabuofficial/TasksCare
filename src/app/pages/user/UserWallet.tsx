import { useCallback, useEffect, useMemo, useState } from "react";
import { Wallet as WalletIcon, Download, TrendingUp, TrendingDown, Gift, Activity, RefreshCw, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { WalletCard } from "../../components/WalletCard";
import { TransactionItem } from "../../components/TransactionItem";
import { EmptyState } from "../../components/EmptyState";
import { TransactionItemSkeleton } from "../../components/LoadingSkeletons";
import { Alert, AlertDescription } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListSurface } from "../../components/ui/list-row";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency, formatMoney } from "@/lib/money";
import { buildCsv, downloadCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";
import { fetchWalletFromProfile } from "@/lib/api/remoteData";

const FILTERS = [
  { id: "all", label: "All", icon: Activity },
  { id: "earning", label: "Earnings", icon: TrendingUp },
  { id: "commission", label: "Commission", icon: Gift },
  { id: "withdrawal", label: "Withdrawals", icon: TrendingDown },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

export function UserWallet() {
  const { user, currency, setActiveTab, transactions, isDataLoading, remoteDataEnabled } = useApp();
  const [activeFilter, setActiveFilter] = useState<FilterId>("all");
  const [walletUsd, setWalletUsd] = useState(user.walletUSD);
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState<string | null>(null);

  const refreshWallet = useCallback(async () => {
    setWalletLoading(true);
    setWalletError(null);
    try {
      const wallet = await fetchWalletFromProfile();
      if (!wallet) {
        setWalletError("Could not refresh wallet balance.");
        return;
      }
      setWalletUsd(wallet.usd);
    } catch {
      setWalletError("Could not refresh wallet balance.");
    } finally {
      setWalletLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshWallet();
  }, [refreshWallet]);

  const userTransactions = useMemo(
    () => transactions.filter((t) => t.userId === user.id),
    [transactions, user.id],
  );

  // Incoming, not-yet-cleared funds only. Pending withdrawals are already deducted
  // from walletUsd at request time, so counting them here would double-count.
  const pendingBalance = userTransactions
    .filter((t) => (t.type === "earning" || t.type === "commission") && t.status === "pending")
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const totalEarnedUSD = userTransactions
    .filter((t) => (t.type === "earning" || t.type === "commission") && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);

  const totalCommissionUSD = userTransactions
    .filter((t) => t.type === "commission" && t.status === "approved")
    .reduce((s, t) => s + t.amountUSD, 0);

  const totalWithdrawnUSD = userTransactions
    .filter((t) => t.type === "withdrawal" && (t.status === "approved" || t.status === "completed"))
    .reduce((s, t) => s + t.amountUSD, 0);

  const filteredTx = useMemo(() => {
    if (activeFilter === "all") return userTransactions;
    return userTransactions.filter((t) => t.type === activeFilter);
  }, [activeFilter, userTransactions]);

  const fmt = (usd: number) => formatMoney(usd, currency);

  const handleExport = () => {
    if (userTransactions.length === 0) {
      toast.info("No transactions to export.");
      return;
    }
    const csv = buildCsv(
      ["Date", "Type", "Amount", "Status"],
      userTransactions.map((t) => [t.date, t.type, t.amountUSD, t.status]),
    );
    downloadCsv(`wallet_transactions_${new Date().toISOString().split("T")[0]}.csv`, csv);
    toast.success("Transactions exported successfully");
  };

  return (
    <PageContainer variant="dashboard">
      <h1 className="sr-only">Wallet</h1>
      {walletError && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertDescription className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>{walletError}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refreshWallet()}
              disabled={walletLoading}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <WalletCard
        totalBalance={currency === "USD" ? walletUsd : convertCurrency(walletUsd, "USD", "BDT")}
        availableBalance={
          // walletUsd is already the cleared, withdrawable balance.
          currency === "USD" ? walletUsd : convertCurrency(walletUsd, "USD", "BDT")
        }
        pendingBalance={
          currency === "USD" ? pendingBalance : convertCurrency(pendingBalance, "USD", "BDT")
        }
        currency={currency}
        onWithdraw={() => setActiveTab("withdraw")}
        variant="default"
      />

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <KpiCard label="Earned" value={fmt(totalEarnedUSD)} icon={TrendingUp} accent="success" />
        <KpiCard label="Commission" value={fmt(totalCommissionUSD)} icon={Gift} accent="accent" />
        <div className="col-span-2 sm:col-span-1">
          <KpiCard label="Withdrawn" value={fmt(totalWithdrawnUSD)} icon={TrendingDown} accent="warning" />
        </div>
      </div>

      <div className="space-y-3">
        {/* Section header with utility actions kept clear of pills and FAB */}
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Transactions</h2>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11 md:size-9 shrink-0"
              onClick={() => void refreshWallet()}
              aria-label="Refresh balance"
              title={walletError ? walletError : "Refresh balance"}
              disabled={walletLoading}
            >
              <RefreshCw className={cn("size-4 md:size-3.5", walletLoading && "animate-spin")} aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="size-11 md:size-9 shrink-0"
              onClick={handleExport}
              aria-label="Export CSV"
              title="Export CSV"
            >
              <Download className="size-4 md:size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {/* Full-width scrollable filter pills */}
        <div className="relative">
          <div
            className="flex gap-2 overflow-x-auto pb-1 pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="group"
            aria-label="Filter transactions by type"
          >
            {FILTERS.map((f) => {
              const Icon = f.icon;
              const isActive = activeFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveFilter(f.id)}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:min-h-8 sm:px-3",
                    isActive
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border/60 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  {f.label}
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-background to-transparent sm:hidden"
          />
        </div>

        {remoteDataEnabled && isDataLoading && userTransactions.length === 0 ? (
          <div className="space-y-2.5">
            {Array.from({ length: 4 }).map((_, i) => (
              <TransactionItemSkeleton key={i} />
            ))}
          </div>
        ) : filteredTx.length === 0 ? (
          <EmptyState
            icon={WalletIcon}
            title="No transactions yet"
            description={
              activeFilter === "all"
                ? "Your transaction history will appear here"
                : `No ${activeFilter} transactions yet`
            }
          />
        ) : (
          <ListSurface>
            {filteredTx.map((transaction) => (
              <TransactionItem
                key={transaction.id}
                {...transaction}
                flat
                amount={
                  currency === "USD"
                    ? transaction.amountUSD
                    : convertCurrency(transaction.amountUSD, "USD", "BDT")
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
