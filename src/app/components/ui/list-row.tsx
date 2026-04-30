import * as React from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "./utils";

type ListRowAccent = "primary" | "success" | "warning" | "accent" | "destructive" | "muted" | "info";

const ACCENT_TINT: Record<ListRowAccent, string> = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  accent: "bg-accent/15 text-accent-foreground",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
  info: "bg-info/10 text-info",
};

interface ListRowProps {
  icon?: LucideIcon;
  iconNode?: React.ReactNode;
  accent?: ListRowAccent;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  meta?: React.ReactNode;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  onClick?: () => void;
  className?: string;
}

export function ListRow({
  icon: Icon,
  iconNode,
  accent = "primary",
  title,
  subtitle,
  meta,
  trailing,
  showChevron,
  onClick,
  className,
}: ListRowProps) {
  const interactive = typeof onClick === "function";
  const Component: "button" | "div" = interactive ? "button" : "div";

  return (
    <Component
      type={interactive ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl",
        interactive && "hover:bg-muted/40 focus:outline-none focus-visible:bg-muted/40",
        className,
      )}
    >
      {iconNode ?? (
        Icon && (
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-lg",
              ACCENT_TINT[accent],
            )}
          >
            <Icon className="size-4" strokeWidth={2.25} />
          </span>
        )
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{title}</p>
        </div>
        {subtitle && (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {subtitle}
          </p>
        )}
      </div>
      {(meta || trailing || showChevron) && (
        <div className="flex shrink-0 items-center gap-2">
          {meta && (
            <div className="text-right text-xs text-muted-foreground">{meta}</div>
          )}
          {trailing}
          {showChevron && (
            <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          )}
        </div>
      )}
    </Component>
  );
}

type ListSurfaceProps = React.HTMLAttributes<HTMLDivElement>;

export function ListSurface({ className, children, ...rest }: ListSurfaceProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border/60 bg-card divide-y divide-border/60",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
