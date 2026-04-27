import { useState } from "react";
import { TrendingUp, Briefcase, CheckCircle, XCircle, Download, Calendar } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { StatCard } from "../../components/StatCard";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts";
import { toast } from "sonner";

export function AgentReports() {
  const { currency, user, tasks, transactions, submissions } = useApp();
  const [dateRange, setDateRange] = useState("7d");

  // ✅ FIX #23: Dynamic stats calculated from real data
  const agentTasks = tasks.filter((task) => task.createdBy === user.id);
  const agentTransactions = transactions.filter((t) => t.userId === user.id);
  const activeTasks = agentTasks.filter(t => t.status === "available").length;
  const totalSpendingUSD = agentTasks.reduce((sum, t) => sum + t.rewardUSD * (t.totalSlots - t.slotsAvailable), 0);
  const totalCompleted = agentTasks.reduce((sum, t) => sum + (t.totalSlots - t.slotsAvailable), 0);
  const fmt = (usd: number) => currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;
  const agentTaskIds = new Set(agentTasks.map((task) => task.id));
  const agentSubmissions = submissions.filter((submission) => agentTaskIds.has(submission.taskId));
  const approvedCount = agentSubmissions.filter((submission) => submission.status === "approved").length;
  const pendingCount = agentSubmissions.filter((submission) => submission.status === "pending").length;
  const rejectedCount = agentSubmissions.filter((submission) => submission.status === "rejected").length;

  const daysToShow = dateRange === "30d" ? 30 : 7;

  const performanceData = Array.from({ length: daysToShow }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (daysToShow - 1 - i));
    const dateStr = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const spent = agentTransactions
      .filter(t => t.date?.startsWith(dateStr))
      .reduce((s, t) => s + t.amountUSD, 0);
    const completed = agentTasks.filter(t => t.createdAt?.startsWith(dateStr)).length;
    return { date: label, spent, completed };
  });

  const typeCounts = agentTasks.reduce((acc, t) => {
    acc[t.type] = (acc[t.type] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  const taskTypeData = agentTasks.length > 0
    ? Object.entries(typeCounts).map(([name, value]) => ({
      name: name.replace(/_/g, " "),
      value,
      color: "hsl(var(--primary))",
    }))
    : [{ name: "No tasks", value: 1, color: "hsl(var(--muted))" }];

  const handleDateRange = (range: string) => {
    setDateRange(range);
    toast.info(`Date range changed to ${range === "7d" ? "Last 7 days" : "Last 30 days"}`);
  };

  // ✅ FIX #16: Functional export
  const handleExport = () => {
    const csvContent = "data:text/csv;charset=utf-8,Date,Task,Slots Completed,Budget\n" +
      agentTasks.map(t => `${t.createdAt},${t.title},${t.totalSlots - t.slotsAvailable},${t.rewardUSD * (t.totalSlots - t.slotsAvailable)}`).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `agent_report_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Report exported successfully");
  };

  const submissionData = [
    { status: "Approved", count: approvedCount, color: "hsl(var(--success))" },
    { status: "Pending", count: pendingCount, color: "hsl(var(--warning))" },
    { status: "Rejected", count: rejectedCount, color: "hsl(var(--destructive))" },
  ];

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold">Agent Reports</h2>
          <p className="text-sm text-muted-foreground">Performance analytics and insights</p>
        </div>
        <div className="flex gap-2">
          {/* ✅ FIX #16: Functional date filter */}
          <Button variant={dateRange === "7d" ? "default" : "outline"} size="sm" className="gap-2" onClick={() => handleDateRange("7d")}>
            <Calendar className="size-3.5" />7 Days
          </Button>
          <Button variant={dateRange === "30d" ? "default" : "outline"} size="sm" onClick={() => handleDateRange("30d")}>30 Days</Button>
          <Button variant="outline" size="sm" className="gap-2" onClick={handleExport}>
            <Download className="size-3.5" />Export
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={TrendingUp} label="Total Spending" value={fmt(totalSpendingUSD)} trend={{ value: "12%", positive: true }} iconColor="text-primary" iconBgColor="bg-primary/10" />
        <StatCard icon={Briefcase} label="Active Tasks" value={activeTasks.toString()} iconColor="text-info" iconBgColor="bg-info/10" />
        <StatCard icon={CheckCircle} label="Completed" value={totalCompleted.toString()} trend={{ value: "today", positive: true }} iconColor="text-success" iconBgColor="bg-success/10" />
        <StatCard icon={XCircle} label="Rejected" value={rejectedCount.toString()} iconColor="text-destructive" iconBgColor="bg-destructive/10" />
      </div>

      <Card className="p-4">
        <h3 className="mb-4 font-medium">Performance Overview</h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={performanceData}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
            <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
            <Legend />
            <Line key="line-spent" type="monotone" dataKey="spent" stroke="hsl(var(--primary))" strokeWidth={2} name="Spent ($)" />
            <Line key="line-completed" type="monotone" dataKey="completed" stroke="hsl(var(--success))" strokeWidth={2} name="Completed" />
          </LineChart>
        </ResponsiveContainer>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-4">
          <h3 className="mb-4 font-medium">Task Distribution</h3>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie data={taskTypeData} cx="50%" cy="50%" labelLine={false} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} outerRadius={80} dataKey="value">
                {taskTypeData.map((entry, index) => <Cell key={`ar-cell-type-${index}`} fill={entry.color} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </Card>

        <Card className="p-4">
          <h3 className="mb-4 font-medium">Submission Status</h3>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={submissionData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="status" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px" }} />
              <Bar key="bar-count" dataKey="count" name="Submissions" radius={[8, 8, 0, 0]}>
                {submissionData.map((entry, index) => <Cell key={`ar-cell-sub-${index}`} fill={entry.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
    </div>
  );
}
