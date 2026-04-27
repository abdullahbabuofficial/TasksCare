import { ArrowDownRight, ArrowUpRight, Download } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { WalletCard } from "../../components/WalletCard";
import { TransactionItem } from "../../components/TransactionItem";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";

export function AgentWallet() {
  const { user, currency, setActiveTab, transactions, tasks } = useApp();

  const agentTransactions = transactions.filter((t) => t.userId === user.id);
  const agentTasks = tasks.filter((t) => t.createdBy === user.id);
  const taskBudgetLocked = agentTasks.reduce(
    (sum, task) => sum + task.rewardUSD * (task.totalSlots - task.slotsAvailable),
    0
  );

  // ✅ FIX #21: Dynamically calculated stats
  const totalDepositsUSD = agentTransactions
    .filter(t => t.type === "deposit" && t.status === "approved")
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const taskSpendingUSD = agentTasks.reduce((sum, task) => sum + task.rewardUSD * (task.totalSlots - task.slotsAvailable), 0);
  const availableUSD = user.walletUSD - taskBudgetLocked;

  const fmt = (usd: number) => currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  // ✅ FIX #15: Functional Export
  const handleExport = () => {
    const csvContent = "data:text/csv;charset=utf-8," +
      "Date,Type,Amount USD,Status,Description\n" +
      agentTransactions.map(t => `${t.date},${t.type},${t.amountUSD},${t.status},${t.description}`).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `agent_wallet_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Wallet transactions exported");
  };

  // ✅ FIX #28: Spending tab — task budget transactions
  const spendingItems = agentTasks.map((task, idx) => ({
    id: `spend-${task.id}`,
    type: "withdrawal" as const,
    amountUSD: task.rewardUSD * (task.totalSlots - task.slotsAvailable),
    status: "approved" as const,
    description: `Task budget: ${task.title}`,
    date: task.createdAt,
    userId: user.id,
  }));

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <WalletCard
        totalBalance={currency === "USD" ? user.walletUSD : user.walletBDT}
        availableBalance={currency === "USD" ? availableUSD : convertCurrency(availableUSD, "USD", "BDT")}
        lockedBalance={currency === "USD" ? taskBudgetLocked : convertCurrency(taskBudgetLocked, "USD", "BDT")}
        currency={currency}
        onDeposit={() => setActiveTab("deposit")}
        variant="default"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Total Deposits</p>
              <p className="mt-1 text-xl font-semibold">{fmt(totalDepositsUSD)}</p>
            </div>
            <ArrowDownRight className="size-8 text-success" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Task Spending</p>
              <p className="mt-1 text-xl font-semibold">{fmt(taskSpendingUSD)}</p>
            </div>
            <ArrowUpRight className="size-8 text-warning" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Available</p>
              <p className="mt-1 text-xl font-semibold">{fmt(availableUSD)}</p>
            </div>
            <ArrowDownRight className="size-8 text-primary" />
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-medium">Transaction History</h3>
          <Button variant="outline" size="sm" className="gap-2" aria-label="Export transactions" onClick={handleExport}>
            <Download className="size-3.5" />Export
          </Button>
        </div>

        <Tabs defaultValue="all">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="all">All ({agentTransactions.length})</TabsTrigger>
            <TabsTrigger value="deposits">Deposits ({agentTransactions.filter(t => t.type === "deposit").length})</TabsTrigger>
            <TabsTrigger value="spending">Spending ({spendingItems.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="mt-4 space-y-2">
            {agentTransactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No transactions yet</p>
            ) : agentTransactions.map((transaction) => (
              <TransactionItem key={transaction.id} {...transaction} amount={currency === "USD" ? transaction.amountUSD : convertCurrency(transaction.amountUSD, "USD", "BDT")} currency={currency} />
            ))}
          </TabsContent>

          <TabsContent value="deposits" className="mt-4 space-y-2">
            {agentTransactions.filter(t => t.type === "deposit").length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No deposit history</p>
            ) : agentTransactions.filter(t => t.type === "deposit").map((transaction) => (
              <TransactionItem key={transaction.id} {...transaction} amount={currency === "USD" ? transaction.amountUSD : convertCurrency(transaction.amountUSD, "USD", "BDT")} currency={currency} />
            ))}
          </TabsContent>

          <TabsContent value="spending" className="mt-4 space-y-2">
            {spendingItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No task spending recorded yet</p>
            ) : spendingItems.map((item) => (
              <TransactionItem key={item.id} {...item} amount={currency === "USD" ? item.amountUSD : convertCurrency(item.amountUSD, "USD", "BDT")} currency={currency} />
            ))}
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}
