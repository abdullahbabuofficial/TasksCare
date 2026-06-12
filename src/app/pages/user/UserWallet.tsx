import { useCallback, useEffect, useMemo, useState } from "react";
import { Wallet as WalletIcon, Download, TrendingUp, TrendingDown, Gift, Activity, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { WalletCard } from "../../components/WalletCard";
import { TransactionItem } from "../../components/TransactionItem";
import { EmptyState } from "../../components/EmptyState";
import { Button } from "../../components/ui/button";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListSurface } from "../../components/ui/list-row";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency, formatMoney } from "@/lib/money";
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
  const { user, currency, setActiveTab, transactions } = useApp();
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
    const csvContent =
      "data:text/csv;charset=utf-8," +
      "Date,Type,Amount,Status\n" +
      userTransactions.map((t) => `${t.date},${t.type},${t.amountUSD},${t.status}`).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `wallet_transactions_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Transactions exported successfully");
  };

  return (
    <PageContainer variant="dashboard">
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
        <KpiCard label="Withdrawn" value={fmt(totalWithdrawnUSD)} icon={TrendingDown} accent="warning" />
      </div>

      <div className="space-y-3">
        {/* Filter pills + export icon, no headline */}
        <div className="flex items-center gap-2">
          <div className="flex flex-1 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {FILTERS.map((f) => {
              const Icon = f.icon;
              const isActive = activeFilter === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setActiveFilter(f.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                    isActive
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border/60 bg-card text-muted-foreground hover:bg-muted/40",
                  )}
                >
                  <Icon className="size-3.5" />
                  {f.label}
                </button>
              );
            })}
          </div>
          <Button
            variant="outline"
            size="icon"
            className="size-9 shrink-0"
            onClick={() => void refreshWallet()}
            aria-label="Refresh balance"
            title={walletError ? walletError : "Refresh balance"}
            disabled={walletLoading}
          >
            <RefreshCw className={cn("size-3.5", walletLoading && "animate-spin")} />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-9 shrink-0"
            onClick={handleExport}
            aria-label="Export CSV"
            title="Export CSV"
          >
            <Download className="size-3.5" />
          </Button>
        </div>

        {filteredTx.length === 0 ? (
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
