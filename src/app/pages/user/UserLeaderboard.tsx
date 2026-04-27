import { useState } from "react";
import { Trophy, Medal, Star, TrendingUp, Users, Briefcase, Crown } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";

const rankColors = [
  "from-yellow-400 to-yellow-600",   // 1st
  "from-slate-300 to-slate-500",      // 2nd
  "from-amber-500 to-amber-700",      // 3rd
];

const rankIcons = [Crown, Medal, Star];

function LeaderRow({
  rank,
  name,
  value,
  subValue,
  isCurrentUser,
}: {
  rank: number;
  name: string;
  value: string;
  subValue: string;
  isCurrentUser: boolean;
}) {
  const RankIcon = rank <= 3 ? rankIcons[rank - 1] : null;

  return (
      <div
        className={`flex items-start gap-3 rounded-xl p-3 transition-colors sm:items-center ${
        isCurrentUser
          ? "border border-primary/30 bg-primary/5"
          : "hover:bg-muted/50"
      }`}
    >
      {/* Rank */}
      <div className="flex w-8 items-center justify-center shrink-0">
        {rank <= 3 ? (
          <div
            className={`flex size-8 items-center justify-center rounded-full bg-gradient-to-b ${rankColors[rank - 1]} shadow-md`}
          >
            {RankIcon && <RankIcon className="size-4 text-white" />}
          </div>
        ) : (
          <span className="text-sm font-semibold text-muted-foreground">#{rank}</span>
        )}
      </div>

      {/* Avatar + Name */}
      <Avatar className="size-9 shrink-0">
        <AvatarFallback
          className={`text-sm ${isCurrentUser ? "bg-primary text-primary-foreground" : "bg-muted"}`}
        >
          {name.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="flex-1 min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {name}
          {isCurrentUser && (
            <Badge variant="outline" className="py-0 text-xs text-primary border-primary/40">
              You
            </Badge>
          )}
        </p>
        <p className="text-xs text-muted-foreground">{subValue}</p>
      </div>

      {/* Value */}
      <div className="text-right shrink-0">
        <p className="font-semibold text-sm">{value}</p>
      </div>
    </div>
  );
}

export function UserLeaderboard() {
  const { user, currency, leaderboard } = useApp();
  const [period, setPeriod] = useState<"all" | "weekly" | "monthly">("all");

  // Find current user's ranks
  const myEarnerRank = leaderboard.topEarners.findIndex((u) => u.id === user.id) + 1;
  const myReferrerRank = leaderboard.topReferrers.findIndex((u) => u.id === user.id) + 1;
  const myCompleterRank = leaderboard.topCompleters.findIndex((u) => u.id === user.id) + 1;

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      {/* Header Banner */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-br from-yellow-400 via-primary to-secondary p-6 text-white">
          <div className="flex items-center gap-3">
            <div className="flex size-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur">
              <Trophy className="size-8" />
            </div>
            <div>
              <h2 className="font-semibold">Leaderboard</h2>
              <p className="mt-0.5 text-sm opacity-90">Top earners on EarnTask Pro</p>
            </div>
          </div>

          {/* Your Stats */}
          <div className="mt-4 grid gap-3 rounded-xl bg-white/15 p-3 backdrop-blur-sm sm:grid-cols-3">
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-xs opacity-80">Earner Rank</p>
              <p className="mt-0.5 font-semibold">
                {myEarnerRank > 0 ? `#${myEarnerRank}` : "Unranked"}
              </p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-xs opacity-80">Referrer Rank</p>
              <p className="mt-0.5 font-semibold">
                {myReferrerRank > 0 ? `#${myReferrerRank}` : "Unranked"}
              </p>
            </div>
            <div className="rounded-lg bg-white/10 p-3 text-center sm:bg-transparent sm:p-0">
              <p className="text-xs opacity-80">Completer Rank</p>
              <p className="mt-0.5 font-semibold">
                {myCompleterRank > 0 ? `#${myCompleterRank}` : "Unranked"}
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Period Filter */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(["all", "weekly", "monthly"] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`shrink-0 rounded-lg px-4 py-2 text-sm capitalize transition-colors ${
              period === p
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground hover:bg-muted/80"
            }`}
          >
            {p === "all" ? "All Time" : p === "weekly" ? "This Week" : "This Month"}
          </button>
        ))}
      </div>

      {/* Leaderboard Tabs */}
      <Tabs defaultValue="earners">
        <TabsList className="flex h-auto w-full justify-start gap-2 overflow-x-auto rounded-lg bg-muted/50 p-1 md:grid md:grid-cols-3">
          <TabsTrigger value="earners" className="gap-2 whitespace-nowrap">
            <TrendingUp className="size-4" />
            Earners
          </TabsTrigger>
          <TabsTrigger value="referrers" className="gap-2 whitespace-nowrap">
            <Users className="size-4" />
            Referrers
          </TabsTrigger>
          <TabsTrigger value="completers" className="gap-2 whitespace-nowrap">
            <Briefcase className="size-4" />
            Tasks
          </TabsTrigger>
        </TabsList>

        {/* Top Earners */}
        <TabsContent value="earners" className="mt-4">
          <Card className="p-4">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="font-medium">Top Earners</h3>
                <Badge variant="outline" className="text-xs">{leaderboard.topEarners.length} users</Badge>
              </div>
              <div className="space-y-2">
               {leaderboard.topEarners.map((u) => (
                <LeaderRow
                  key={u.id}
                  rank={u.rank}
                  name={u.name}
                  value={
                    currency === "USD"
                      ? `$${(u.totalEarnings ?? 0).toFixed(2)}`
                      : `৳${convertCurrency(u.totalEarnings ?? 0, "USD", "BDT").toFixed(0)}`
                  }
                  subValue={`Level ${u.level ?? 1} • ${u.completedTasks ?? 0} tasks`}
                  isCurrentUser={u.id === user.id}
                />
              ))}
            </div>
          </Card>
        </TabsContent>

        {/* Top Referrers */}
        <TabsContent value="referrers" className="mt-4">
          <Card className="p-4">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="font-medium">Top Referrers</h3>
                <Badge variant="outline" className="text-xs">{leaderboard.topReferrers.length} users</Badge>
              </div>
              <div className="space-y-2">
               {leaderboard.topReferrers.map((u) => (
                <LeaderRow
                  key={u.id}
                  rank={u.rank}
                  name={u.name}
                  value={`${u.totalReferrals ?? 0} referrals`}
                  subValue={
                    currency === "USD"
                      ? `Earned $${(u.totalEarnings ?? 0).toFixed(2)}`
                      : `Earned ৳${convertCurrency(u.totalEarnings ?? 0, "USD", "BDT").toFixed(0)}`
                  }
                  isCurrentUser={u.id === user.id}
                />
              ))}
            </div>
          </Card>
        </TabsContent>

        {/* Top Task Completers */}
        <TabsContent value="completers" className="mt-4">
          <Card className="p-4">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="font-medium">Top Task Completers</h3>
                <Badge variant="outline" className="text-xs">{leaderboard.topCompleters.length} users</Badge>
              </div>
              <div className="space-y-2">
               {leaderboard.topCompleters.map((u) => (
                <LeaderRow
                  key={u.id}
                  rank={u.rank}
                  name={u.name}
                  value={`${u.completedTasks ?? 0} tasks`}
                  subValue={`Level ${u.level ?? 1} • Joined ${u.joinedDate}`}
                  isCurrentUser={u.id === user.id}
                />
              ))}
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Levels & Rewards Card */}
      <Card className="p-4">
        <h3 className="mb-3 font-medium">🏆 Level Rewards</h3>
        <div className="space-y-3">
          {[
            { level: 1, tasks: "0–10", bonus: "+0%", color: "bg-muted" },
            { level: 2, tasks: "11–20", bonus: "+2%", color: "bg-info/10 text-info" },
            { level: 3, tasks: "21–35", bonus: "+5%", color: "bg-secondary/10 text-secondary" },
            { level: 5, tasks: "36–60", bonus: "+8%", color: "bg-primary/10 text-primary" },
            { level: 8, tasks: "61–100", bonus: "+12%", color: "bg-warning/10 text-warning" },
            { level: 10, tasks: "100+", bonus: "+15%", color: "bg-accent/10 text-accent-foreground" },
          ].map((tier) => (
            <div key={tier.level} className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className={`flex size-8 items-center justify-center rounded-lg ${tier.color}`}>
                  <span className="text-xs font-semibold">L{tier.level}</span>
                </div>
                <div>
                  <p className="text-sm font-medium">Level {tier.level}</p>
                  <p className="text-xs text-muted-foreground">{tier.tasks} tasks completed</p>
                </div>
              </div>
              <Badge variant="outline" className="font-semibold text-success">
                {tier.bonus} bonus
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
