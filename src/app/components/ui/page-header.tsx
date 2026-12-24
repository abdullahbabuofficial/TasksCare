import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "./utils";
import { Icon3D } from "./icon-3d";

export type PageHeaderVariant = "default" | "compact" | "hero";

export interface PageHeaderProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  variant?: PageHeaderVariant;
  icon?: LucideIcon;
  className?: string;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  variant = "default",
  icon: Icon,
  className,
}: PageHeaderProps) {
  const isHero = variant === "hero";
  const isCompact = variant === "compact";

  return (
    <header
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between",
        isHero &&
          "relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary to-primary-dark p-4 text-primary-foreground shadow-sm dark:from-[#1d4ed8] dark:via-[#1e40af] dark:to-[#172554] dark:text-white sm:p-6",
        className,
      )}
    >
      <div
        className={cn(
          "flex min-w-0 items-start gap-3",
          isCompact && "items-center gap-2.5",
        )}
      >
        {Icon && (
          <Icon3D
            icon={Icon}
            variant={isHero ? "hero" : "primary"}
            size="md"
            className={isCompact ? "size-9 rounded-[11px]" : "size-10 rounded-[12px]"}
            iconClassName={isCompact ? "size-4" : "size-5"}
          />
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p
              className={cn(
                "text-[11px] font-medium uppercase tracking-wider",
                isHero
                  ? "text-primary-foreground/90 dark:text-white/90"
                  : "text-muted-foreground",
              )}
            >
              {eyebrow}
            </p>
          )}
          <h1
            className={cn(
              "break-words text-xl font-semibold leading-tight tracking-tight sm:text-2xl",
              eyebrow && !isCompact && "mt-0.5",
            )}
          >
            {title}
          </h1>
          {description && (
            <p
              className={cn(
                isCompact ? "mt-0.5 text-xs" : "mt-1 text-sm",
                isHero
                  ? "text-primary-foreground/90 dark:text-white/90"
                  : "text-muted-foreground",
              )}
            >
              {description}
            </p>
          )}
        </div>
      </div>
      {action && <div className="min-w-0 shrink-0">{action}</div>}
    </header>
  );
}
