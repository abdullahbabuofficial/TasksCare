import * as React from "react";
import { TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "./utils";
import { Icon3D } from "./icon-3d";

export type KpiAccent = "primary" | "success" | "warning" | "accent" | "destructive" | "muted";

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  accent?: KpiAccent;
  delta?: number;
  hint?: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  accent = "primary",
  delta,
  hint,
  className,
  onClick,
}: KpiCardProps) {
  const interactive = typeof onClick === "function";
  const Component: "button" | "div" = interactive ? "button" : "div";
  const deltaPositive = typeof delta === "number" && delta > 0;
  const deltaNegative = typeof delta === "number" && delta < 0;

  return (
    <Component
      type={interactive ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "flex h-full min-w-0 flex-col gap-1.5 sm:gap-2 rounded-xl border border-border/70 bg-card p-3 sm:p-4 text-left transition-shadow dark:border-white/[0.09]",
        interactive &&
          "group cursor-pointer touch-manipulation hover:shadow-sm focus:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
        className,
      )}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <p className="min-w-0 truncate break-normal text-[11px] font-semibold uppercase leading-tight tracking-[0.04em] text-muted-foreground">
          {label}
        </p>
        {Icon && (
          <Icon3D
            icon={Icon}
            variant={accent}
            size="sm"
            interactive={interactive}
          />
        )}
      </div>
      <p className="truncate text-lg font-semibold tabular-nums sm:text-2xl">{value}</p>
      {(typeof delta === "number" || hint) && (
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
          {typeof delta === "number" && (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                deltaPositive && "bg-success/10 text-success-text",
                deltaNegative && "bg-destructive/10 text-destructive-text",
                !deltaPositive && !deltaNegative && "bg-muted text-muted-foreground",
              )}
            >
              {deltaPositive ? (
                <TrendingUp className="size-2.5" strokeWidth={2} aria-hidden="true" />
              ) : deltaNegative ? (
                <TrendingDown className="size-2.5" strokeWidth={2} aria-hidden="true" />
              ) : null}
              {deltaPositive ? "+" : ""}
              {delta.toFixed(1)}%
            </span>
          )}
          {hint && <span className="truncate">{hint}</span>}
        </div>
      )}
    </Component>
  );
}
