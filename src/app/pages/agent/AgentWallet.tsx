import { ArrowDownRight, ArrowUpRight, Download, Receipt } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { WalletCard } from "../../components/WalletCard";
import { TransactionItem } from "../../components/TransactionItem";
import {
  WalletCardSkeleton,
  StatCardSkeleton,
  TransactionItemSkeleton,
} from "../../components/LoadingSkeletons";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { PageContainer } from "../../components/ui/page-container";
import { EmptyState } from "../../components/EmptyState";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { buildCsv, downloadCsv } from "@/lib/csv";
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
  const {
    user,
    currency,
    setActiveTab,
    transactions,
    tasks,
    submissions,
    remoteDataEnabled,
    isDataLoading,
  } = useApp();

  const agentTransactions = transactions.filter((t) => t.userId === user.id);
  const agentTasks = tasks.filter((t) => t.createdBy === user.id);
  const agentTaskIds = new Set(agentTasks.map((task) => task.id));
  const agentSubmissions = submissions.filter((submission) => agentTaskIds.has(submission.taskId));
  const approvedSubmissions = agentSubmissions.filter((submission) => submission.status === "approved");
  const showInitialLoading =
    remoteDataEnabled &&
    isDataLoading &&
    agentTransactions.length === 0 &&
    agentTasks.length === 0;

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
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  const handleExport = () => {
    const csv = buildCsv(
      ["Date", "Type", "Amount USD", "Status", "Description", "Kind"],
      agentTransactions.map((t) => [
        t.date,
        t.type,
        t.amountUSD,
        t.status,
        t.description,
        transactionKind(t) ?? "",
      ]),
    );
    downloadCsv(`agent_wallet_${new Date().toISOString().split("T")[0]}.csv`, csv);
    toast.success("Wallet transactions exported");
  };

  const depositTransactions = agentTransactions.filter((t) => t.type === "deposit");

  if (showInitialLoading) {
    return (
      <PageContainer variant="dashboard">
        <h1 className="sr-only">Agent Wallet</h1>
        <div className="space-y-4 sm:space-y-6" role="status" aria-label="Loading agent wallet">
          <WalletCardSkeleton />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
            <StatCardSkeleton />
          </div>
          <Card className="gap-0 space-y-2 p-3.5 sm:p-4">
            <TransactionItemSkeleton />
            <TransactionItemSkeleton />
            <TransactionItemSkeleton />
          </Card>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      <h1 className="sr-only">Agent Wallet</h1>
      <WalletCard
        totalBalance={currency === "USD" ? availableUSD : user.walletBDT}
        availableBalance={currency === "USD" ? availableUSD : user.walletBDT}
        lockedBalance={currency === "USD" ? lockedUnspentUSD : convertCurrency(lockedUnspentUSD, "USD", "BDT")}
        currency={currency}
        onDeposit={() => setActiveTab("deposit")}
        variant="default"
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card className="gap-0 p-3 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] leading-tight text-muted-foreground sm:text-xs">Available Wallet</p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums tracking-tight sm:text-xl">{fmt(availableUSD)}</p>
            </div>
            <ArrowDownRight className="size-5 shrink-0 text-primary sm:size-7" aria-hidden="true" />
          </div>
        </Card>
        <Card className="gap-0 p-3 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] leading-tight text-muted-foreground sm:text-xs">Locked Unspent</p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums tracking-tight sm:text-xl">{fmt(lockedUnspentUSD)}</p>
            </div>
            <ArrowUpRight className="size-5 shrink-0 text-warning-text sm:size-7" aria-hidden="true" />
          </div>
        </Card>
        <Card className="gap-0 p-3 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] leading-tight text-muted-foreground sm:text-xs">Approved Payouts</p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums tracking-tight sm:text-xl">{fmt(approvedPayoutsUSD)}</p>
            </div>
            <ArrowUpRight className="size-5 shrink-0 text-info sm:size-7" aria-hidden="true" />
          </div>
        </Card>
        <Card className="gap-0 p-3 sm:p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] leading-tight text-muted-foreground sm:text-xs">Refunded Budget</p>
              <p className="mt-1 truncate text-lg font-semibold tabular-nums tracking-tight sm:text-xl">{fmt(refundedUSD)}</p>
            </div>
            <ArrowDownRight className="size-5 shrink-0 text-success-text sm:size-7" aria-hidden="true" />
          </div>
        </Card>
      </div>

      <Card className="gap-0 p-3.5 sm:p-4">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-medium">Wallet Activity</h2>
            <p className="text-xs text-muted-foreground">
              Real deposits and budget movements. The "Approved Payouts" figure is an estimate from your approved submissions.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full shrink-0 gap-2 sm:w-auto"
            aria-label="Export transactions"
            onClick={handleExport}
          >
            <Download className="size-3.5" aria-hidden="true" />Export
          </Button>
        </div>

        <Tabs defaultValue="all">
          <TabsList variant="scrollable">
            <TabsTrigger value="all">All ({agentTransactions.length})</TabsTrigger>
            <TabsTrigger value="deposits">Deposits ({depositTransactions.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="mt-4 space-y-2">
            {agentTransactions.length === 0 ? (
              <EmptyState
                compact
                icon={Receipt}
                title="No transactions yet"
                description="Deposits, budget reservations, and refunds will appear here."
                actionLabel="Deposit Funds"
                onAction={() => setActiveTab("deposit")}
              />
            ) : agentTransactions.map((transaction) => (
              <TransactionItem key={transaction.id} {...transaction} amount={currency === "USD" ? transaction.amountUSD : convertCurrency(transaction.amountUSD, "USD", "BDT")} currency={currency} />
            ))}
          </TabsContent>

          <TabsContent value="deposits" className="mt-4 space-y-2">
            {depositTransactions.length === 0 ? (
              <EmptyState
                compact
                icon={ArrowDownRight}
                title="No deposit history"
                description="Add funds to your wallet to launch and manage campaigns."
                actionLabel="Deposit Funds"
                onAction={() => setActiveTab("deposit")}
              />
            ) : depositTransactions.map((transaction) => (
              <TransactionItem key={transaction.id} {...transaction} amount={currency === "USD" ? transaction.amountUSD : convertCurrency(transaction.amountUSD, "USD", "BDT")} currency={currency} />
            ))}
            {depositTransactions.length > 0 && (
              <p className="pt-2 text-right text-xs tabular-nums text-muted-foreground">
                Approved total: {fmt(totalDepositsUSD)}
              </p>
            )}
          </TabsContent>
        </Tabs>
      </Card>
    </PageContainer>
  );
}
