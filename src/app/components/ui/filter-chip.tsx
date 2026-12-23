import * as React from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "./utils";

export interface FilterChipProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed"> {
  active: boolean;
  label?: React.ReactNode;
  icon?: LucideIcon;
  count?: number;
}

const FilterChip = React.forwardRef<HTMLButtonElement, FilterChipProps>(
  (
    {
      active,
      label,
      children,
      icon: Icon,
      count,
      className,
      type = "button",
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        aria-pressed={active}
        className={cn(
          "relative inline-flex h-8 [@media(pointer:coarse)]:h-auto [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:py-2 shrink-0 cursor-pointer touch-manipulation items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors [@media(pointer:fine)]:before:absolute [@media(pointer:fine)]:before:-inset-y-1.5 [@media(pointer:fine)]:before:inset-x-0 [@media(pointer:fine)]:before:content-['']",
          "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
          active
            ? "border-primary bg-primary text-primary-foreground shadow-xs"
            : "border-border/60 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
          className,
        )}
        {...props}
      >
        {Icon && (
          <Icon className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
        )}
        <span>{children ?? label}</span>
        {typeof count === "number" && (
          <span
            className={cn(
              "inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums",
              active
                ? "bg-primary-foreground/20 text-primary-foreground"
                : "bg-muted text-muted-foreground",
            )}
          >
            {count}
          </span>
        )}
      </button>
    );
  },
);

FilterChip.displayName = "FilterChip";

export interface FilterChipGroupProps {
  label: string;
  children: React.ReactNode;
  className?: string;
}

function FilterChipGroup({
  label,
  children,
  className,
}: FilterChipGroupProps) {
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const [canScrollRight, setCanScrollRight] = React.useState(false);

  React.useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    const update = () => {
      setCanScrollRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 2);
    };

    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    observer?.observe(el);

    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, [children]);

  return (
    <div className={cn("relative min-w-0", className)}>
      <div
        ref={scrollerRef}
        role="group"
        aria-label={label}
        className="flex gap-1.5 overflow-x-auto py-1.5 pl-0.5 pr-1 [scrollbar-width:none] sm:gap-2 sm:pr-0 [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      {canScrollRight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-background to-transparent sm:hidden"
        />
      )}
    </div>
  );
}

export { FilterChip, FilterChipGroup };
