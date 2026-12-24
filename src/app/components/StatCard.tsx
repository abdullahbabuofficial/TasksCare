import React from "react";
import { LucideIcon } from "lucide-react";
import { Card } from "./ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: string | number;
  subtitle?: string;
  trend?: {
    value: string;
    positive: boolean;
  };
  iconColor?: string;
  iconBgColor?: string;
  /** Centered KPI style for user dashboards; default keeps compact horizontal layout for admin tables */
  presentation?: "standard" | "kpi";
}

const iconTextColorMap: Record<string, string> = {
  "text-success": "text-success-text",
  "text-warning": "text-warning-text",
  "text-destructive": "text-destructive-text",
  "text-accent": "text-accent-text",
  "text-accent-foreground": "text-accent-text",
};

export const StatCard = React.memo(function StatCard({
  icon: Icon,
  label,
  value,
  subtitle,
  trend,
  iconColor = "text-primary",
  iconBgColor = "bg-primary/10",
  presentation = "standard",
}: StatCardProps) {
  const resolvedIconColor = iconTextColorMap[iconColor] ?? iconColor;

  const subtitleEl =
    subtitle && (
      <p
        className={cn(
          "mt-1 truncate text-xs text-muted-foreground",
          presentation === "kpi" && "max-w-full text-center",
        )}
      >
        {subtitle}
      </p>
    );

  const trendEl =
    trend && (
      <p
        className={cn(
          "mt-1 text-xs font-medium",
          presentation === "kpi" && "text-center",
          trend.positive ? "text-success-text" : "text-destructive-text"
        )}
      >
        {trend.positive ? "+" : ""}
        {trend.value}
      </p>
    );

  if (presentation === "kpi") {
    return (
      <Card className="h-full gap-0 rounded-xl border-border/70 bg-card p-3 shadow-xs transition-all hover:border-primary/20 hover:shadow-sm sm:p-4 dark:border-white/[0.09]">
        <div className="flex min-w-0 flex-col items-center text-center">
          <div
            className={cn(
              "mb-2 flex size-9 items-center justify-center rounded-[11px] shadow-inner sm:size-11 sm:rounded-[13px]",
              iconBgColor
            )}
          >
            <Icon className={cn("size-4 sm:size-5", resolvedIconColor)} strokeWidth={2} aria-hidden="true" />
          </div>
          <p className="max-w-full truncate break-normal text-[11px] font-semibold uppercase leading-tight tracking-[0.04em] text-muted-foreground">
            {label}
          </p>
          <p className="mt-1 max-w-full truncate text-lg font-bold tabular-nums tracking-tight text-foreground sm:text-xl">{value}</p>
          {subtitleEl}
          {trendEl}
        </div>
      </Card>
    );
  }

  return (
    <Card className="h-full gap-0 border-border/70 p-3 sm:p-4 dark:border-white/[0.09]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs leading-tight text-muted-foreground">{label}</p>
          <p className="mt-1.5 truncate text-xl font-semibold tabular-nums tracking-tight sm:mt-2 sm:text-2xl">{value}</p>
          {subtitleEl}
          {trendEl}
        </div>
        <div className={cn("shrink-0 rounded-lg p-2", iconBgColor)}>
          <Icon className={cn("size-5", resolvedIconColor)} strokeWidth={2} aria-hidden="true" />
        </div>
      </div>
    </Card>
  );
});
