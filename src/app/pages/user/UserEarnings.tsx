import { TrendingUp, DollarSign, CheckCircle, Clock } from "lucide-react";
import { Card } from "../../components/ui/card";
import { StatCard } from "../../components/StatCard";
import { TransactionItem } from "../../components/TransactionItem";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { useApp } from "../../contexts/AppContext";
import { mockTransactions, convertCurrency } from "../../lib/mockData";
import { LineChart, Line, AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

export function UserEarnings() {
  const { user, currency } = useApp();

  const earnings = mockTransactions.filter(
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

  const earningsData = [
    { date: "Apr 20", task: 1.5, referral: 0.2, total: 1.7 },
    { date: "Apr 21", task: 2.0, referral: 0.3, total: 2.3 },
    { date: "Apr 22", task: 3.5, referral: 0.5, total: 4.0 },
    { date: "Apr 23", task: 2.8, referral: 0.4, total: 3.2 },
    { date: "Apr 24", task: 4.2, referral: 0.6, total: 4.8 },
    { date: "Apr 25", task: 3.0, referral: 0.3, total: 3.3 },
    { date: "Apr 26", task: 2.3, referral: 0.2, total: 2.5 },
  ];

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
            {earnings.map((earning) => (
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
            ))}
          </TabsContent>

          <TabsContent value="tasks" className="mt-4 space-y-2">
            {earnings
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
              ))}
          </TabsContent>

          <TabsContent value="referrals" className="mt-4 space-y-2">
            {earnings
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
              ))}
          </TabsContent>
        </Tabs>
      </Card>
    </div>
  );
}