import React from "react";
import { LucideIcon } from "lucide-react";
import { Card } from "./ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  trend?: {
    value: string;
    positive: boolean;
  };
  iconColor?: string;
  iconBgColor?: string;
  /** Centered KPI style for user dashboards; default keeps compact horizontal layout for admin tables */
  presentation?: "standard" | "kpi";
}

export const StatCard = React.memo(function StatCard({
  icon: Icon,
  label,
  value,
  trend,
  iconColor = "text-primary",
  iconBgColor = "bg-primary/10",
  presentation = "standard",
}: StatCardProps) {
  const trendEl =
    trend && (
      <p
        className={cn(
          "mt-1 text-xs font-medium",
          presentation === "kpi" && "text-center",
          trend.positive ? "text-success" : "text-destructive"
        )}
      >
        {trend.positive ? "+" : ""}
        {trend.value}
      </p>
    );

  if (presentation === "kpi") {
    return (
      <Card className="rounded-2xl border-border/70 bg-card/80 p-5 shadow-sm backdrop-blur-sm transition-all hover:border-primary/20 hover:shadow-md">
        <div className="flex flex-col items-center text-center">
          <div
            className={cn(
              "mb-3 flex size-12 items-center justify-center rounded-2xl shadow-inner",
              iconBgColor
            )}
          >
            <Icon className={cn("size-6", iconColor)} strokeWidth={2} />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-foreground">{value}</p>
          {trendEl}
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
          {trendEl}
        </div>
        <div className={cn("rounded-lg p-2", iconBgColor)}>
          <Icon className={cn("size-5", iconColor)} />
        </div>
      </div>
    </Card>
  );
});
