import { useState } from "react";
import {
  CheckCircle, DollarSign, UserPlus, ArrowUpRight, Gift,
  Clock, Filter, Download, Calendar, Briefcase, Star, TrendingUp,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Badge } from "../../components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { StatCard } from "../../components/StatCard";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../components/ui/select";
import { useApp } from "../../contexts/AppContext";
import { mockTransactions, mockReferrals, convertCurrency } from "../../lib/mockData";
import { toast } from "sonner";

type ActivityType = "all" | "tasks" | "referrals" | "financial";

interface ActivityEntry {
  id: string;
  type: "task_completed" | "task_submitted" | "commission" | "withdrawal" | "referral_joined" | "level_up" | "deposit";
  title: string;
  description: string;
  amount?: number;
  currency?: "USD" | "BDT";
  date: string;
  time: string;
  status: "approved" | "pending" | "completed" | "processing";
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
}

export function UserActivity() {
  const { user, currency } = useApp();
  const [period, setPeriod] = useState("7d");
  const [filterType, setFilterType] = useState<ActivityType>("all");

  const userTransactions = mockTransactions.filter((t) => t.userId === user.id);
  const userReferrals = mockReferrals.filter((r) => r.referrerId === user.id);

  // Build activity entries from real data
  const activityEntries: ActivityEntry[] = [
    ...userTransactions.map((t) => ({
      id: t.id,
      type: t.type === "earning"
        ? (t.status === "approved" ? "task_completed" : "task_submitted")
        : t.type === "commission" ? "commission"
        : t.type === "withdrawal" ? "withdrawal"
        : "deposit",
      title: t.type === "earning"
        ? (t.status === "approved" ? "Task Completed" : "Task Submitted")
        : t.type === "commission" ? "Referral Commission"
        : t.type === "withdrawal" ? "Withdrawal Request"
        : "Deposit",
      description: t.description,
      amount: t.amountUSD,
      date: t.date.split(" ")[0],
      time: t.date.split(" ").slice(1).join(" "),
      status: t.status as any,
      icon: t.type === "earning" ? CheckCircle
        : t.type === "commission" ? Gift
        : t.type === "withdrawal" ? ArrowUpRight
        : DollarSign,
      iconBg: t.type === "earning" ? "bg-success/10"
        : t.type === "commission" ? "bg-accent/10"
        : t.type === "withdrawal" ? "bg-warning/10"
        : "bg-primary/10",
      iconColor: t.type === "earning" ? "text-success"
        : t.type === "commission" ? "text-accent-foreground"
        : t.type === "withdrawal" ? "text-warning"
        : "text-primary",
    } as ActivityEntry)),

    // Referral joined events
    ...userReferrals.map((r) => ({
      id: `ref-${r.id}`,
      type: "referral_joined" as const,
      title: "New Referral Joined",
      description: `${r.userName} joined via your referral link`,
      date: r.joinedDate,
      time: "12:00 PM",
      status: "completed" as const,
      icon: UserPlus,
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
    } as ActivityEntry)),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const filtered = activityEntries.filter((e) => {
    if (filterType === "tasks") return e.type === "task_completed" || e.type === "task_submitted";
    if (filterType === "referrals") return e.type === "referral_joined" || e.type === "commission";
    if (filterType === "financial") return e.type === "withdrawal" || e.type === "deposit";
    return true;
  });

  // Stats
  const tasksDoneCount = userTransactions.filter((t) => t.type === "earning" && t.status === "approved").length;
  const totalEarned = userTransactions.filter((t) => t.status === "approved" && (t.type === "earning" || t.type === "commission")).reduce((s, t) => s + t.amountUSD, 0);
  const totalWithdrawn = userTransactions.filter((t) => t.type === "withdrawal" && (t.status === "approved" || t.status === "completed")).reduce((s, t) => s + t.amountUSD, 0);
  const commissionsEarned = userTransactions.filter((t) => t.type === "commission" && t.status === "approved").reduce((s, t) => s + t.amountUSD, 0);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "approved": case "completed": return "bg-success/10 text-success";
      case "pending": return "bg-warning/10 text-warning";
      case "processing": return "bg-info/10 text-info";
      default: return "bg-muted text-muted-foreground";
    }
  };

  // Group entries by date
  const groupedByDate: Record<string, ActivityEntry[]> = {};
  filtered.forEach((entry) => {
    const dateKey = entry.date;
    if (!groupedByDate[dateKey]) groupedByDate[dateKey] = [];
    groupedByDate[dateKey].push(entry);
  });
  const sortedDates = Object.keys(groupedByDate).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

  const formatDate = (dateStr: string) => {
    const today = new Date().toISOString().split("T")[0];
    const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
    if (dateStr === today) return "Today";
    if (dateStr === yesterday) return "Yesterday";
    return new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  const handleExport = () => {
    const csv = "data:text/csv;charset=utf-8,Date,Type,Description,Amount,Status\n" +
      activityEntries.map((e) => `${e.date},${e.type},${e.description},${e.amount || ""},${e.status}`).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csv));
    link.setAttribute("download", `activity_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Activity exported successfully");
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-primary to-secondary p-6 text-white">
          <div className="flex items-center gap-3">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
              <Clock className="size-8" />
            </div>
            <div>
              <h2 className="font-semibold">Activity Timeline</h2>
              <p className="mt-0.5 text-sm opacity-90">Your complete task & earning history</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm sm:grid-cols-4">
            <div className="text-center">
              <p className="text-lg font-semibold">{tasksDoneCount}</p>
              <p className="text-xs opacity-80">Tasks Done</p>
            </div>
            <div className="text-center border-x border-white/20">
              <p className="text-lg font-semibold">
                {currency === "USD" ? `$${totalEarned.toFixed(2)}` : `৳${convertCurrency(totalEarned, "USD", "BDT").toFixed(0)}`}
              </p>
              <p className="text-xs opacity-80">Total Earned</p>
            </div>
            <div className="text-center sm:border-x border-white/20">
              <p className="text-lg font-semibold">
                {currency === "USD" ? `$${commissionsEarned.toFixed(2)}` : `৳${convertCurrency(commissionsEarned, "USD", "BDT").toFixed(0)}`}
              </p>
              <p className="text-xs opacity-80">Commissions</p>
            </div>
            <div className="text-center">
              <p className="text-lg font-semibold">
                {currency === "USD" ? `$${totalWithdrawn.toFixed(2)}` : `৳${convertCurrency(totalWithdrawn, "USD", "BDT").toFixed(0)}`}
              </p>
              <p className="text-xs opacity-80">Withdrawn</p>
            </div>
          </div>
        </div>
      </Card>

      {/* Quick Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          icon={Briefcase}
          label="This Month's Tasks"
          value={tasksDoneCount.toString()}
          trend={{ value: "+12%", positive: true }}
          iconColor="text-primary"
          iconBgColor="bg-primary/10"
        />
        <StatCard
          icon={TrendingUp}
          label="Avg Daily Earnings"
          value={
            currency === "USD"
              ? `$${(totalEarned / 30).toFixed(2)}`
              : `৳${convertCurrency(totalEarned / 30, "USD", "BDT").toFixed(0)}`
          }
          iconColor="text-success"
          iconBgColor="bg-success/10"
        />
        <StatCard
          icon={Star}
          label="Current Level"
          value={`Level ${user.level ?? 1}`}
          iconColor="text-accent-foreground"
          iconBgColor="bg-accent/10"
        />
      </div>

      {/* Filters Row */}
      <div className="flex items-center gap-3 flex-wrap">
        <Select value={period} onValueChange={setPeriod}>
          <SelectTrigger className="w-36">
            <Calendar className="mr-2 size-4" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7d">Last 7 Days</SelectItem>
            <SelectItem value="30d">Last 30 Days</SelectItem>
            <SelectItem value="all">All Time</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filterType} onValueChange={(v) => setFilterType(v as ActivityType)}>
          <SelectTrigger className="w-36">
            <Filter className="mr-2 size-4" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="tasks">Tasks Only</SelectItem>
            <SelectItem value="referrals">Referrals</SelectItem>
            <SelectItem value="financial">Financial</SelectItem>
          </SelectContent>
        </Select>

        <Button variant="outline" size="sm" className="ml-auto gap-2" onClick={handleExport}>
          <Download className="size-4" />
          Export
        </Button>
      </div>

      {/* Timeline */}
      {filtered.length === 0 ? (
        <Card className="p-8 text-center">
          <Clock className="mx-auto size-12 text-muted-foreground" />
          <p className="mt-4 font-medium">No activity found</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Your task completions, earnings, and referrals will appear here
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          {sortedDates.map((date) => (
            <div key={date}>
              {/* Date Header */}
              <div className="mb-3 flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="rounded-full border bg-card px-3 py-0.5 text-xs font-medium text-muted-foreground">
                  {formatDate(date)}
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>

              {/* Activity Cards for this date */}
              <div className="space-y-3">
                {groupedByDate[date].map((entry, idx) => {
                  const Icon = entry.icon;
                  return (
                    <Card key={`${entry.id}-${idx}`} className="p-4">
                      <div className="flex items-start gap-3">
                        {/* Timeline line indicator */}
                        <div className="relative flex flex-col items-center">
                          <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${entry.iconBg}`}>
                            <Icon className={`size-5 ${entry.iconColor}`} />
                          </div>
                          {idx < groupedByDate[date].length - 1 && (
                            <div className="absolute top-10 h-full w-px bg-border" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-medium">{entry.title}</p>
                                <Badge
                                  variant="outline"
                                  className={`py-0 text-xs capitalize ${getStatusColor(entry.status)}`}
                                >
                                  {entry.status}
                                </Badge>
                              </div>
                              <p className="mt-0.5 text-sm text-muted-foreground truncate">
                                {entry.description}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">{entry.time}</p>
                            </div>
                            {entry.amount !== undefined && (
                              <div className="text-right shrink-0">
                                <p className={`font-semibold ${entry.type === "withdrawal" ? "text-destructive" : "text-success"}`}>
                                  {entry.type === "withdrawal" ? "-" : "+"}
                                  {currency === "USD"
                                    ? `$${entry.amount.toFixed(2)}`
                                    : `৳${convertCurrency(entry.amount, "USD", "BDT").toFixed(0)}`}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Milestone Card */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-r from-accent/20 to-warning/20 p-4">
          <h3 className="font-medium">🏆 Your Milestones</h3>
        </div>
        <div className="p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { label: "First Task Completed", achieved: tasksDoneCount >= 1, date: "2026-04-20", icon: "🎯" },
              { label: "5 Tasks Completed", achieved: tasksDoneCount >= 5, date: tasksDoneCount >= 5 ? "2026-04-22" : null, icon: "⭐" },
              { label: "First Referral", achieved: userReferrals.length >= 1, date: userReferrals[0]?.joinedDate, icon: "👥" },
              { label: "First Withdrawal", achieved: userTransactions.some((t) => t.type === "withdrawal"), date: "2026-04-24", icon: "💳" },
              { label: "10 Tasks Completed", achieved: tasksDoneCount >= 10, date: tasksDoneCount >= 10 ? "2026-04-23" : null, icon: "🔥" },
              { label: "$10 Total Earned", achieved: totalEarned >= 10, date: totalEarned >= 10 ? "2026-04-25" : null, icon: "💰" },
            ].map((milestone) => (
              <div
                key={milestone.label}
                className={`flex items-center gap-3 rounded-lg border p-3 ${milestone.achieved ? "border-success/30 bg-success/5" : "opacity-50"}`}
              >
                <span className="text-2xl">{milestone.icon}</span>
                <div className="flex-1">
                  <p className={`text-sm font-medium ${milestone.achieved ? "" : "text-muted-foreground"}`}>
                    {milestone.label}
                  </p>
                  {milestone.achieved && milestone.date && (
                    <p className="text-xs text-muted-foreground">{milestone.date}</p>
                  )}
                </div>
                {milestone.achieved ? (
                  <CheckCircle className="size-5 text-success" />
                ) : (
                  <Clock className="size-5 text-muted-foreground" />
                )}
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
