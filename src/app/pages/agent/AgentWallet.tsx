import { ArrowDownRight, ArrowUpRight, Download } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { WalletCard } from "../../components/WalletCard";
import { TransactionItem } from "../../components/TransactionItem";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { toast } from "sonner";

function transactionKind(transaction: { meta?: Record<string, unknown> }) {
  return typeof transaction.meta?.kind === "string" ? transaction.meta.kind : null;
}

function isFinalMoneyStatus(status: string) {
  return status === "approved" || status === "completed";
}

function isTaskHoldingUnspentBudget(task: {
  status: string;
  slotsAvailable: number;
  expiresAt: string;
  createdAt: string;
}) {
  const expiresAt = task.expiresAt?.trim();
  const expiresAtMs = expiresAt && expiresAt !== task.createdAt ? Date.parse(expiresAt) : Number.NaN;
  const isExpired = Number.isFinite(expiresAtMs) && expiresAtMs <= Date.now();
  return (
    ["available", "pending_review", "paused"].includes(task.status) &&
    task.slotsAvailable > 0 &&
    !isExpired
  );
}

export function AgentWallet() {
  const { user, currency, setActiveTab, transactions, tasks, submissions } = useApp();

  const agentTransactions = transactions.filter((t) => t.userId === user.id);
  const agentTasks = tasks.filter((t) => t.createdBy === user.id);
  const agentTaskIds = new Set(agentTasks.map((task) => task.id));
  const agentSubmissions = submissions.filter((submission) => agentTaskIds.has(submission.taskId));
  const approvedSubmissions = agentSubmissions.filter((submission) => submission.status === "approved");

  const lockedUnspentUSD = agentTasks
    .filter(isTaskHoldingUnspentBudget)
    .reduce((sum, task) => sum + task.rewardUSD * task.slotsAvailable, 0);
  const approvedPayoutsUSD = approvedSubmissions.reduce((sum, submission) => sum + submission.rewardUSD, 0);
  const refundedUSD = agentTransactions
    .filter((t) => transactionKind(t) === "task_budget_refund" && isFinalMoneyStatus(t.status))
    .reduce((sum, t) => sum + t.amountUSD, 0);
  const availableUSD = user.walletUSD;

  const totalDepositsUSD = agentTransactions
    .filter((t) => t.type === "deposit" && isFinalMoneyStatus(t.status))
    .reduce((sum, t) => sum + t.amountUSD, 0);

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `à§³${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  const handleExport = () => {
    const csvContent = "data:text/csv;charset=utf-8," +
      "Date,Type,Amount USD,Status,Description,Kind\n" +
      agentTransactions
        .map((t) => `${t.date},${t.type},${t.amountUSD},${t.status},${t.description},${transactionKind(t) ?? ""}`)
        .join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `agent_wallet_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Wallet transactions exported");
  };

  const payoutItems = approvedSubmissions.map((submission) => ({
    id: `payout-${submission.id}`,
    type: "withdrawal" as const,
    amountUSD: submission.rewardUSD,
    status: "completed" as const,
    description: `Approved payout estimate: ${submission.taskTitle}`,
    date: submission.submittedAt,
    userId: user.id,
  }));

  const depositTransactions = agentTransactions.filter((t) => t.type === "deposit");

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <WalletCard
        totalBalance={currency === "USD" ? availableUSD : user.walletBDT}
        availableBalance={currency === "USD" ? availableUSD : user.walletBDT}
        lockedBalance={currency === "USD" ? lockedUnspentUSD : convertCurrency(lockedUnspentUSD, "USD", "BDT")}
        currency={currency}
        onDeposit={() => setActiveTab("deposit")}
        variant="default"
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Available Wallet</p>
              <p className="mt-1 text-xl font-semibold">{fmt(availableUSD)}</p>
            </div>
            <ArrowDownRight className="size-8 text-primary" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Locked Unspent</p>
              <p className="mt-1 text-xl font-semibold">{fmt(lockedUnspentUSD)}</p>
            </div>
            <ArrowUpRight className="size-8 text-warning" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Approved Payouts</p>
              <p className="mt-1 text-xl font-semibold">{fmt(approvedPayoutsUSD)}</p>
            </div>
            <ArrowUpRight className="size-8 text-info" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Refunded Budget</p>
              <p className="mt-1 text-xl font-semibold">{fmt(refundedUSD)}</p>
            </div>
            <ArrowDownRight className="size-8 text-success" />
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-medium">Wallet Activity</h3>
            <p className="text-xs text-muted-foreground">
              Approved payouts are estimated from approved submissions until a finance aggregate is available.
            </p>
          </div>
          <Button variant="outline" size="sm" className="gap-2" aria-label="Export transactions" onClick={handleExport}>
            <Download className="size-3.5" />Export
          </Button>
        </div>

        <Tabs defaultValue="all">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="all">All ({agentTransactions.length})</TabsTrigger>
            <TabsTrigger value="deposits">Deposits ({depositTransactions.length})</TabsTrigger>
            <TabsTrigger value="payouts">Payouts ({payoutItems.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="mt-4 space-y-2">
            {agentTransactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No transactions yet</p>
            ) : agentTransactions.map((transaction) => (
              <TransactionItem key={transaction.id} {...transaction} amount={currency === "USD" ? transaction.amountUSD : convertCurrency(transaction.amountUSD, "USD", "BDT")} currency={currency} />
            ))}
          </TabsContent>

          <TabsContent value="deposits" className="mt-4 space-y-2">
            {depositTransactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No deposit history</p>
            ) : depositTransactions.map((transaction) => (
              <TransactionItem key={transaction.id} {...transaction} amount={currency === "USD" ? transaction.amountUSD : convertCurrency(transaction.amountUSD, "USD", "BDT")} currency={currency} />
            ))}
            {depositTransactions.length > 0 && (
              <p className="pt-2 text-right text-xs text-muted-foreground">
                Approved total: {fmt(totalDepositsUSD)}
              </p>
            )}
          </TabsContent>

          <TabsContent value="payouts" className="mt-4 space-y-2">
            {payoutItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No approved payouts yet</p>
            ) : payoutItems.map((item) => (
              <TransactionItem key={item.id} {...item} amount={currency === "USD" ? item.amountUSD : convertCurrency(item.amountUSD, "USD", "BDT")} currency={currency} />
            ))}
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}
