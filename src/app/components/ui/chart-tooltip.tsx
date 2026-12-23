import * as React from "react";
import { cn } from "./utils";

export interface ChartTooltipPayloadItem {
  name?: string | number;
  value?: number | string | ReadonlyArray<number | string>;
  dataKey?: string | number;
  payload?: Record<string, unknown>;
}

export interface ChartTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<ChartTooltipPayloadItem>;
  label?: string | number;
  prefix?: string;
  suffix?: string;
  valueFormatter?: (value: number, name: string) => string;
  labelFormatter?: (label: string | number) => React.ReactNode;
  className?: string;
}

/**
 * Shared CSP-safe Recharts tooltip (no inline style attributes).
 * Usage: `<Tooltip content={<ChartTooltip prefix="$" />} />`
 */
export function ChartTooltip({
  active,
  payload,
  label,
  prefix = "",
  suffix = "",
  valueFormatter,
  labelFormatter,
  className,
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        "rounded-xl border border-border/80 bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md dark:border-white/[0.12]",
        className,
      )}
    >
      {label != null && label !== "" && (
        <p className="mb-1 font-medium text-muted-foreground">
          {labelFormatter ? labelFormatter(label) : label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const entryName = String(entry.name ?? entry.dataKey ?? "");
          const rawValue = entry.value;
          const numValue =
            typeof rawValue === "number"
              ? rawValue
              : typeof rawValue === "string" &&
                  rawValue.trim() !== "" &&
                  Number.isFinite(Number(rawValue))
                ? Number(rawValue)
                : null;
          const formattedValue =
            numValue !== null
              ? valueFormatter
                ? valueFormatter(numValue, entryName)
                : `${prefix}${numValue.toLocaleString()}${suffix}`
              : `${prefix}${String(rawValue ?? "")}${suffix}`;

          return (
            <div
              key={`${entryName}-${idx}`}
              className="flex items-center justify-between gap-4"
            >
              {entryName && (
                <span className="truncate text-muted-foreground">
                  {entryName}
                </span>
              )}
              <span className="font-semibold tabular-nums text-popover-foreground">
                {formattedValue}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
