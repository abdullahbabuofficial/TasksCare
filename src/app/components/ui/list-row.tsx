import * as React from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "./utils";
import { Icon3D } from "./icon-3d";

export type ListRowAccent = "primary" | "success" | "warning" | "accent" | "destructive" | "muted" | "info";

export interface ListRowProps {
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
        "group relative flex min-h-[60px] w-full items-center gap-3 px-3.5 py-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl sm:px-4",
        "after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-border/60 last:after:hidden",
        interactive &&
          "cursor-pointer touch-manipulation hover:bg-muted/40 focus:outline-none focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50",
        className,
      )}
    >
      {iconNode ?? (
        Icon && (
          <Icon3D
            icon={Icon}
            variant={accent}
            size="md"
            interactive={interactive}
          />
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
            <ChevronRight
              className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              strokeWidth={2}
              aria-hidden="true"
            />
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
        "overflow-hidden rounded-xl border border-border/70 bg-card dark:border-white/[0.09]",
        "[&>*]:relative [&>*:not(:last-child)]:after:pointer-events-none [&>*:not(:last-child)]:after:absolute [&>*:not(:last-child)]:after:inset-x-0 [&>*:not(:last-child)]:after:bottom-0 [&>*:not(:last-child)]:after:h-px [&>*:not(:last-child)]:after:bg-border/60 [&>*:not(:last-child)]:after:content-['']",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
