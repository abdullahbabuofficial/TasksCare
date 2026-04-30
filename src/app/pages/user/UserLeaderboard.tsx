import { Medal, Star, TrendingUp, Users, Briefcase, Crown } from "lucide-react";
import { Card } from "../../components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListSurface } from "../../components/ui/list-row";
import { useApp } from "../../contexts/AppContext";
import { convertCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";

const RANK_ICON: Record<number, typeof Crown> = { 1: Crown, 2: Medal, 3: Star };

const RANK_RING_CLASS: Record<number, string> = {
  1: "bg-gradient-to-br from-warning to-accent text-warning-foreground",
  2: "bg-gradient-to-br from-muted-foreground/40 to-muted-foreground/60 text-foreground",
  3: "bg-gradient-to-br from-warning/70 to-warning text-warning-foreground",
};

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
  const RankIcon = rank <= 3 ? RANK_ICON[rank] : null;

  return (
    <div
      className={cn(
        "flex items-center gap-3 px-4 py-3 transition-colors",
        isCurrentUser && "bg-primary/5",
      )}
    >
      <div className="flex w-8 shrink-0 items-center justify-center">
        {rank <= 3 && RankIcon ? (
          <div
            className={cn(
              "flex size-8 items-center justify-center rounded-full shadow-sm",
              RANK_RING_CLASS[rank],
            )}
          >
            <RankIcon className="size-4" />
          </div>
        ) : (
          <span className="text-sm font-semibold tabular-nums text-muted-foreground">
            #{rank}
          </span>
        )}
      </div>

      <Avatar className="size-9 shrink-0">
        <AvatarFallback
          className={cn(
            "text-sm font-semibold",
            isCurrentUser ? "bg-primary text-primary-foreground" : "bg-muted",
          )}
        >
          {name.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <span className="truncate">{name}</span>
          {isCurrentUser && (
            <Badge variant="outline" className="border-primary/40 py-0 text-[10px] text-primary">
              You
            </Badge>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">{subValue}</p>
      </div>

      <p className="shrink-0 text-sm font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function UserLeaderboard() {
  const { user, currency, leaderboard } = useApp();

  const myEarnerRank = leaderboard.topEarners.findIndex((u) => u.id === user.id) + 1;
  const myReferrerRank = leaderboard.topReferrers.findIndex((u) => u.id === user.id) + 1;
  const myCompleterRank = leaderboard.topCompleters.findIndex((u) => u.id === user.id) + 1;

  const fmt = (usd: number) =>
    currency === "USD" ? `$${usd.toFixed(2)}` : `৳${convertCurrency(usd, "USD", "BDT").toFixed(0)}`;

  return (
    <PageContainer variant="dashboard">
      {/* Your rank KPIs are the visual top */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <KpiCard
          label="Earner"
          value={myEarnerRank > 0 ? `#${myEarnerRank}` : "—"}
          icon={TrendingUp}
          accent="success"
        />
        <KpiCard
          label="Referrer"
          value={myReferrerRank > 0 ? `#${myReferrerRank}` : "—"}
          icon={Users}
          accent="primary"
        />
        <KpiCard
          label="Tasks"
          value={myCompleterRank > 0 ? `#${myCompleterRank}` : "—"}
          icon={Briefcase}
          accent="accent"
        />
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

        <TabsContent value="earners" className="mt-4">
          {leaderboard.topEarners.length === 0 ? (
            <Card className="p-6 text-center text-sm text-muted-foreground">No data yet</Card>
          ) : (
            <ListSurface>
              {leaderboard.topEarners.map((u) => (
                <LeaderRow
                  key={u.id}
                  rank={u.rank}
                  name={u.name}
                  value={fmt(u.totalEarnings ?? 0)}
                  subValue={`Lv ${u.level ?? 1} · ${u.completedTasks ?? 0}`}
                  isCurrentUser={u.id === user.id}
                />
              ))}
            </ListSurface>
          )}
        </TabsContent>

        <TabsContent value="referrers" className="mt-4">
          {leaderboard.topReferrers.length === 0 ? (
            <Card className="p-6 text-center text-sm text-muted-foreground">No data yet</Card>
          ) : (
            <ListSurface>
              {leaderboard.topReferrers.map((u) => (
                <LeaderRow
                  key={u.id}
                  rank={u.rank}
                  name={u.name}
                  value={`${u.totalReferrals ?? 0} refs`}
                  subValue={fmt(u.totalEarnings ?? 0)}
                  isCurrentUser={u.id === user.id}
                />
              ))}
            </ListSurface>
          )}
        </TabsContent>

        <TabsContent value="completers" className="mt-4">
          {leaderboard.topCompleters.length === 0 ? (
            <Card className="p-6 text-center text-sm text-muted-foreground">No data yet</Card>
          ) : (
            <ListSurface>
              {leaderboard.topCompleters.map((u) => (
                <LeaderRow
                  key={u.id}
                  rank={u.rank}
                  name={u.name}
                  value={`${u.completedTasks ?? 0}`}
                  subValue={`Lv ${u.level ?? 1}`}
                  isCurrentUser={u.id === user.id}
                />
              ))}
            </ListSurface>
          )}
        </TabsContent>
      </Tabs>

      {/* Level rewards — visual grid, no header text */}
      <ListSurface>
        {[
          { level: 1, tasks: "0–10", bonus: "+0%", color: "bg-muted text-muted-foreground" },
          { level: 2, tasks: "11–20", bonus: "+2%", color: "bg-info/10 text-info" },
          { level: 3, tasks: "21–35", bonus: "+5%", color: "bg-secondary/10 text-secondary" },
          { level: 5, tasks: "36–60", bonus: "+8%", color: "bg-primary/10 text-primary" },
          { level: 8, tasks: "61–100", bonus: "+12%", color: "bg-warning/10 text-warning" },
          { level: 10, tasks: "100+", bonus: "+15%", color: "bg-accent/15 text-accent-foreground" },
        ].map((tier) => (
          <div key={tier.level} className="flex items-center gap-3 px-4 py-3">
            <div
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                tier.color,
              )}
            >
              <span className="text-xs font-bold">L{tier.level}</span>
            </div>
            <p className="min-w-0 flex-1 text-sm font-medium tabular-nums text-muted-foreground">
              {tier.tasks}
            </p>
            <Badge variant="outline" className="font-semibold text-success">
              {tier.bonus}
            </Badge>
          </div>
        ))}
      </ListSurface>
    </PageContainer>
  );
}
