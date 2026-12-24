import { LucideIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Icon3D } from "./ui/icon-3d";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  compact?: boolean;
  headingAs?: "h2" | "h3" | "p";
  bordered?: boolean;
  className?: string;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  secondaryAction,
  compact = false,
  headingAs = "h3",
  bordered = false,
  className,
}: EmptyStateProps) {
  const hasPrimaryAction = Boolean(actionLabel && onAction);
  const hasActions = hasPrimaryAction || Boolean(secondaryAction);
  const Heading = headingAs;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-4 text-center",
        compact ? "py-8" : "py-12",
        bordered && "rounded-xl border border-border/70 bg-card dark:border-white/[0.09]",
        className,
      )}
    >
      <Icon3D
        icon={Icon}
        variant="muted"
        size={compact ? "lg" : "xl"}
        strokeWidth={1.85}
      />
      <Heading
        className={cn(
          compact
            ? "mt-3 text-sm font-semibold text-foreground"
            : "mt-4 text-base font-semibold text-foreground",
        )}
      >
        {title}
      </Heading>
      <p
        className={cn(
          "max-w-sm text-balance text-sm text-muted-foreground",
          compact ? "mt-1" : "mt-2",
        )}
      >
        {description}
      </p>
      {hasActions && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-center gap-2",
            compact ? "mt-4" : "mt-6",
          )}
        >
          {hasPrimaryAction && (
            <Button onClick={onAction} size={compact ? "sm" : "default"}>
              {actionLabel}
            </Button>
          )}
          {secondaryAction && (
            <Button
              variant="outline"
              onClick={secondaryAction.onClick}
              size={compact ? "sm" : "default"}
            >
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
