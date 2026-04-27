import React from "react";
import { TrendingUp, DollarSign, CheckCircle, Clock } from "lucide-react";
import { Card } from "../../components/ui/card";
import { StatCard } from "../../components/StatCard";
import { TransactionItem } from "../../components/TransactionItem";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { LineChart, Line, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

export function UserEarnings() {
  const { user, currency, transactions } = useApp();

  const earnings = transactions.filter(
    (t) => t.userId === user.id && (t.type === "earning" || t.type === "commission")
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
    const userEarnings = transactions.filter(t => t.userId === user.id && t.type === "earning");
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      const dateStr = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const taskAmt = userEarnings
        .filter(t => t.date?.startsWith(dateStr))
        .reduce((s, t) => s + t.amountUSD, 0);
      const refAmt = transactions
        .filter(t => t.userId === user.id && t.type === "commission" && t.date?.startsWith(dateStr))
        .reduce((s, t) => s + t.amountUSD, 0);
      return { date: label, task: taskAmt, referral: refAmt, amount: taskAmt + refAmt, total: taskAmt + refAmt };
    });
  }, [transactions, user.id]);

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-success to-success-dark p-6 text-white">
          <p className="text-sm opacity-90">Total Earnings</p>
          <p className="mt-2 text-4xl font-semibold tracking-tight">
            {currency === "USD"
              ? `$${totalEarnings.toFixed(2)}`
              : `৳${convertCurrency(totalEarnings, "USD", "BDT").toFixed(0)}`}
          </p>
          <p className="mt-1 text-sm opacity-75">All time earnings from tasks and referrals</p>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={CheckCircle}
          label="Approved"
          value={
            currency === "USD"
              ? `$${approvedEarnings.toFixed(2)}`
              : `৳${convertCurrency(approvedEarnings, "USD", "BDT").toFixed(0)}`
          }
          iconColor="text-success"
          iconBgColor="bg-success/10"
        />
        <StatCard
          icon={Clock}
          label="Pending"
          value={
            currency === "USD"
              ? `$${pendingEarnings.toFixed(2)}`
              : `৳${convertCurrency(pendingEarnings, "USD", "BDT").toFixed(0)}`
          }
          iconColor="text-warning"
          iconBgColor="bg-warning/10"
        />
        <StatCard
          icon={DollarSign}
          label="Referral"
          value={
            currency === "USD"
              ? `$${referralEarnings.toFixed(2)}`
              : `৳${convertCurrency(referralEarnings, "USD", "BDT").toFixed(0)}`
          }
          iconColor="text-accent"
          iconBgColor="bg-accent/10"
        />
      </div>

      <Card className="p-4">
        <h3 className="mb-4 font-medium">Earnings Overview (Last 7 Days)</h3>
        <ResponsiveContainer width="100%" height={250}>
          <AreaChart data={earningsData}>
            <defs>
              <linearGradient id="ue-colorTotal" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
              }}
            />
            <Area
              key="area-total"
              type="monotone"
              dataKey="total"
              name="Total ($)"
              stroke="hsl(var(--primary))"
              strokeWidth={2}
              fillOpacity={1}
              fill="url(#ue-colorTotal)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      <Card className="p-4">
        <h3 className="mb-4 font-medium">Task vs Referral Earnings</h3>
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={earningsData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <Tooltip
              contentStyle={{
                backgroundColor: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "8px",
              }}
            />
            <Bar key="bar-task" dataKey="task" name="Task ($)" fill="hsl(var(--primary))" radius={[8, 8, 0, 0]} />
            <Bar key="bar-referral" dataKey="referral" name="Referral ($)" fill="hsl(var(--accent))" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card className="p-4">
        <h3 className="mb-4 font-medium">Earnings Breakdown</h3>
        <Tabs defaultValue="all">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="tasks">Tasks</TabsTrigger>
            <TabsTrigger value="referrals">Referrals</TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="mt-4 space-y-2">
            {earnings.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No earnings yet</p>
            ) : (
              earnings.map((earning) => (
                <TransactionItem
                  key={earning.id}
                  {...earning}
                  amount={
                    currency === "USD"
                      ? earning.amountUSD
                      : convertCurrency(earning.amountUSD, "USD", "BDT")
                  }
                  currency={currency}
                />
              ))
            )}
          </TabsContent>

          <TabsContent value="tasks" className="mt-4 space-y-2">
            {earnings.filter((e) => e.type === "earning").length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No earnings yet</p>
            ) : (
              earnings
                .filter((e) => e.type === "earning")
                .map((earning) => (
                  <TransactionItem
                    key={earning.id}
                    {...earning}
                    amount={
                      currency === "USD"
                        ? earning.amountUSD
                        : convertCurrency(earning.amountUSD, "USD", "BDT")
                    }
                    currency={currency}
                  />
                ))
            )}
          </TabsContent>

          <TabsContent value="referrals" className="mt-4 space-y-2">
            {earnings.filter((e) => e.type === "commission").length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No earnings yet</p>
            ) : (
              earnings
                .filter((e) => e.type === "commission")
                .map((earning) => (
                  <TransactionItem
                    key={earning.id}
                    {...earning}
                    amount={
                      currency === "USD"
                        ? earning.amountUSD
                        : convertCurrency(earning.amountUSD, "USD", "BDT")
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
