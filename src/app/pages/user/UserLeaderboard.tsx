import { Medal, Star, TrendingUp, Users, Briefcase, Crown } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../../components/ui/tabs";
import { Badge } from "../../components/ui/badge";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { PageContainer } from "../../components/ui/page-container";
import { KpiCard } from "../../components/ui/kpi-card";
import { ListSurface } from "../../components/ui/list-row";
import { Icon3D, type Icon3DVariant } from "../../components/ui/icon-3d";
import { EmptyState } from "../../components/EmptyState";
import { Skeleton } from "../../components/ui/skeleton";
import { StatCardSkeleton } from "../../components/LoadingSkeletons";
import { useApp } from "../../contexts/AppContext";
import { formatMoney } from "@/lib/money";
import { getLevelTiers } from "@/lib/levels";
import { cn } from "@/lib/utils";

const RANK_ICON: Record<number, typeof Crown> = { 1: Crown, 2: Medal, 3: Star };

const RANK_VARIANT: Record<number, Icon3DVariant> = {
  1: "accent",
  2: "muted",
  3: "warning",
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
        "flex items-center gap-2 px-3 py-3 transition-colors sm:gap-3 sm:px-4",
        isCurrentUser && "bg-primary/[0.06] ring-1 ring-inset ring-primary/15 dark:bg-primary/[0.14] dark:ring-primary/25",
      )}
    >
      <div className="flex min-w-7 w-auto shrink-0 items-center justify-center sm:min-w-8">
        {rank <= 3 && RankIcon ? (
          <Icon3D
            icon={RankIcon}
            variant={RANK_VARIANT[rank]}
            size="sm"
          />
        ) : (
          <span className="text-xs font-semibold tabular-nums text-muted-foreground sm:text-sm">
            #{rank}
          </span>
        )}
      </div>

      <Avatar className="size-8 shrink-0 sm:size-9">
        <AvatarFallback
          className={cn(
            "text-xs font-semibold sm:text-sm",
            isCurrentUser ? "bg-primary text-primary-foreground" : "bg-muted",
          )}
        >
          {name.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>

      <div className="min-w-0 flex-1">
        <p className="flex flex-nowrap items-center gap-1.5 text-sm font-medium">
          <span className="min-w-0 truncate">{name}</span>
          {isCurrentUser && (
            <Badge variant="outline" className="shrink-0 border-primary/40 py-0 text-[11px] text-primary">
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
  const { user, currency, leaderboard, isDataLoading, remoteDataEnabled } = useApp();

  const myEarnerRank = leaderboard.topEarners.findIndex((u) => u.id === user.id) + 1;
  const myReferrerRank = leaderboard.topReferrers.findIndex((u) => u.id === user.id) + 1;
  const myCompleterRank = leaderboard.topCompleters.findIndex((u) => u.id === user.id) + 1;

  const fmt = (usd: number) => formatMoney(usd, currency);

  const isColdLoading =
    remoteDataEnabled &&
    isDataLoading &&
    leaderboard.topEarners.length === 0 &&
    leaderboard.topReferrers.length === 0 &&
    leaderboard.topCompleters.length === 0;

  if (isColdLoading) {
    return (
      <PageContainer variant="dashboard">
        <h1 className="sr-only">Leaderboard</h1>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <div className="col-span-2 sm:col-span-1">
            <StatCardSkeleton />
          </div>
        </div>
        <ListSurface>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3" aria-hidden="true">
              <Skeleton className="size-8 shrink-0 rounded-full" />
              <Skeleton className="size-9 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-3 w-1/4" />
              </div>
              <Skeleton className="h-4 w-14 shrink-0" />
            </div>
          ))}
        </ListSurface>
      </PageContainer>
    );
  }

  return (
    <PageContainer variant="dashboard">
      <h1 className="sr-only">Leaderboard</h1>
      {/* Your rank KPIs are the visual top */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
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
        <div className="col-span-2 sm:col-span-1">
          <KpiCard
            label="Tasks"
            value={myCompleterRank > 0 ? `#${myCompleterRank}` : "—"}
            icon={Briefcase}
            accent="accent"
          />
        </div>
      </div>

      {/* Leaderboard Tabs */}
      <Tabs defaultValue="earners">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="earners" className="gap-1 px-1.5 text-xs whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm">
            <TrendingUp className="size-3.5 shrink-0 sm:size-4" aria-hidden="true" />
            Earners
          </TabsTrigger>
          <TabsTrigger value="referrers" className="gap-1 px-1.5 text-xs whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm">
            <Users className="size-3.5 shrink-0 sm:size-4" aria-hidden="true" />
            Referrers
          </TabsTrigger>
          <TabsTrigger value="completers" className="gap-1 px-1.5 text-xs whitespace-nowrap sm:gap-2 sm:px-3 sm:text-sm">
            <Briefcase className="size-3.5 shrink-0 sm:size-4" aria-hidden="true" />
            Tasks
          </TabsTrigger>
        </TabsList>

        <TabsContent value="earners" className="mt-4">
          {leaderboard.topEarners.length === 0 ? (
            <EmptyState
              compact
              bordered
              icon={TrendingUp}
              title="No earner rankings yet"
              description="Complete approved tasks to climb the top earners board."
            />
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
            <EmptyState
              compact
              bordered
              icon={Users}
              title="No referrer rankings yet"
              description="Invite friends with your referral link to appear on this board."
            />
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
            <EmptyState
              compact
              bordered
              icon={Briefcase}
              title="No task rankings yet"
              description="Approved task completions will populate the leaderboard here."
            />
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

      {/* Level rewards — sourced from the shared level model (src/lib/levels.ts) */}
      <section className="space-y-3" aria-labelledby="level-rewards-heading">
        <div className="flex items-center gap-2">
          <Icon3D icon={Crown} variant="accent" size="xs" />
          <h2 id="level-rewards-heading" className="text-base font-semibold tracking-tight">
            Level rewards
          </h2>
        </div>
        <ListSurface>
          {getLevelTiers().map((tier) => {
            const range = tier.maxTasks >= 999 ? `${tier.minTasks}+` : `${tier.minTasks}–${tier.maxTasks}`;
            return (
              <div key={tier.level} className="flex items-center gap-3 px-4 py-3">
                <div
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-xl",
                    tier.color,
                  )}
                >
                  <span className="text-xs font-bold tabular-nums">L{tier.level}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{tier.label}</p>
                  <p className="text-xs tabular-nums text-muted-foreground">{range} tasks</p>
                </div>
                <Badge variant="outline" className="font-semibold text-success-text">
                  {tier.bonus}
                </Badge>
              </div>
            );
          })}
        </ListSurface>
      </section>
    </PageContainer>
  );
}
