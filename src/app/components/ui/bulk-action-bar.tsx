import * as React from "react";
import { X } from "lucide-react";

import { Button } from "./button";
import { cn } from "./utils";

export interface BulkActionBarProps {
  count: number;
  itemLabel?: string;
  onClear: () => void;
  children: React.ReactNode;
  className?: string;
}

export function BulkActionBar({
  count,
  itemLabel = "selected",
  onClear,
  children,
  className,
}: BulkActionBarProps) {
  if (count <= 0) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Bulk actions"
      className={cn(
        "sticky bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] [@media(max-height:440px)]:bottom-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-card/95 px-3 py-2.5 shadow-md backdrop-blur-md md:static md:bg-primary/5 md:px-3.5 md:shadow-none md:backdrop-blur-none",
        className,
      )}
    >
      <div
        aria-live="polite"
        aria-atomic="true"
        className="flex min-w-0 items-center gap-2 text-sm font-medium text-foreground"
      >
        <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-primary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-foreground">
          {count}
        </span>
        <span className="truncate">{itemLabel}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {children}
        <Button variant="ghost" size="sm" onClick={onClear}>
          <X className="size-3.5" strokeWidth={2} aria-hidden="true" />
          Clear
        </Button>
      </div>
    </div>
  );
}
