import * as React from "react";
import { TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import { cn } from "./utils";

type KpiAccent = "primary" | "success" | "warning" | "accent" | "destructive" | "muted";

const ACCENT_TINT: Record<KpiAccent, string> = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  accent: "bg-accent/15 text-accent-foreground",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
};

interface KpiCardProps {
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
        "flex flex-col gap-2 rounded-xl border border-border/60 bg-card p-4 text-left transition-shadow",
        interactive && "hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {label}
        </p>
        {Icon && (
          <span
            className={cn(
              "flex size-7 items-center justify-center rounded-lg",
              ACCENT_TINT[accent],
            )}
          >
            <Icon className="size-3.5" strokeWidth={2.25} />
          </span>
        )}
      </div>
      <p className="truncate text-xl font-semibold tabular-nums sm:text-2xl">{value}</p>
      {(typeof delta === "number" || hint) && (
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          {typeof delta === "number" && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                deltaPositive && "bg-success/10 text-success",
                deltaNegative && "bg-destructive/10 text-destructive",
                !deltaPositive && !deltaNegative && "bg-muted text-muted-foreground",
              )}
            >
              {deltaPositive ? (
                <TrendingUp className="size-2.5" />
              ) : deltaNegative ? (
                <TrendingDown className="size-2.5" />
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
