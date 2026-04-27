import { ArrowUpRight, Wallet as WalletIcon } from "lucide-react";
import { toast } from "sonner";
import { WalletCard } from "../../components/WalletCard";
import { TransactionItem } from "../../components/TransactionItem";
import { EmptyState } from "../../components/EmptyState";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { useApp } from "../../contexts/AppContext";
import { mockTransactions, convertCurrency } from "../../lib/mockData";

export function UserWallet() {
  const { user, currency, setActiveTab } = useApp();

  const userTransactions = mockTransactions.filter((t) => t.userId === user.id);
  const pendingBalance = userTransactions
    .filter((t) => t.status === "pending")
    .reduce((sum, t) => sum + t.amountUSD, 0);

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <WalletCard
        totalBalance={currency === "USD" ? user.walletUSD : user.walletBDT}
        availableBalance={
          currency === "USD"
            ? user.walletUSD - pendingBalance
            : convertCurrency(user.walletUSD - pendingBalance, "USD", "BDT")
        }
        pendingBalance={
          currency === "USD" ? pendingBalance : convertCurrency(pendingBalance, "USD", "BDT")
        }
        currency={currency}
        onWithdraw={() => setActiveTab("withdraw")}
        variant="default"
      />

      <Card className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium">Transaction History</h3>
          <Button variant="outline" size="sm" onClick={() => {
            const csvContent = "data:text/csv;charset=utf-8," +
              "Date,Type,Amount,Status\n" +
              userTransactions.map(t => `${t.date},${t.type},${t.amountUSD},${t.status}`).join("\n");
            const link = document.createElement("a");
            link.setAttribute("href", encodeURI(csvContent));
            link.setAttribute("download", `wallet_transactions_${new Date().toISOString().split('T')[0]}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            toast.success("Transactions exported successfully");
          }}>
            Export
          </Button>
        </div>

        <Tabs defaultValue="all">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="earning">Earning</TabsTrigger>
            <TabsTrigger value="commission">Commission</TabsTrigger>
            <TabsTrigger value="withdrawal">Withdrawal</TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="mt-4 space-y-2">
            {userTransactions.length === 0 ? (
              <EmptyState
                icon={WalletIcon}
                title="No transactions yet"
                description="Your transaction history will appear here"
              />
            ) : (
              userTransactions.map((transaction) => (
                <TransactionItem
                  key={transaction.id}
                  {...transaction}
                  amount={
                    currency === "USD"
                      ? transaction.amountUSD
                      : convertCurrency(transaction.amountUSD, "USD", "BDT")
                  }
                  currency={currency}
                />
              ))
            )}
          </TabsContent>

          <TabsContent value="earning" className="mt-4 space-y-2">
            {userTransactions.filter((t) => t.type === "earning").length === 0 ? (
              <EmptyState
                icon={WalletIcon}
                title="No earnings yet"
                description="Your earning transactions will appear here"
              />
            ) : (
              userTransactions
                .filter((t) => t.type === "earning")
                .map((transaction) => (
                  <TransactionItem
                    key={transaction.id}
                    {...transaction}
                    amount={
                      currency === "USD"
                        ? transaction.amountUSD
                        : convertCurrency(transaction.amountUSD, "USD", "BDT")
                    }
                    currency={currency}
                  />
                ))
            )}
          </TabsContent>

          <TabsContent value="commission" className="mt-4 space-y-2">
            {userTransactions.filter((t) => t.type === "commission").length === 0 ? (
              <EmptyState
                icon={WalletIcon}
                title="No commission yet"
                description="Your referral commission will appear here"
              />
            ) : (
              userTransactions
                .filter((t) => t.type === "commission")
                .map((transaction) => (
                  <TransactionItem
                    key={transaction.id}
                    {...transaction}
                    amount={
                      currency === "USD"
                        ? transaction.amountUSD
                        : convertCurrency(transaction.amountUSD, "USD", "BDT")
                    }
                    currency={currency}
                  />
                ))
            )}
          </TabsContent>

          <TabsContent value="withdrawal" className="mt-4 space-y-2">
            {userTransactions.filter((t) => t.type === "withdrawal").length === 0 ? (
              <EmptyState
                icon={WalletIcon}
                title="No withdrawals yet"
                description="Your withdrawal history will appear here"
              />
            ) : (
              userTransactions
                .filter((t) => t.type === "withdrawal")
                .map((transaction) => (
                  <TransactionItem
                    key={transaction.id}
                    {...transaction}
                    amount={
                      currency === "USD"
                        ? transaction.amountUSD
                        : convertCurrency(transaction.amountUSD, "USD", "BDT")
                    }
                    currency={currency}
                  />
                ))
            )}
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}
