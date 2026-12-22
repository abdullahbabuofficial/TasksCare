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
  className,
}: EmptyStateProps) {
  const hasPrimaryAction = Boolean(actionLabel && onAction);
  const hasActions = hasPrimaryAction || Boolean(secondaryAction);

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-4 text-center",
        compact ? "py-8" : "py-12",
        className,
      )}
    >
      <Icon3D
        icon={Icon}
        variant="muted"
        size={compact ? "lg" : "xl"}
        strokeWidth={1.85}
      />
      <h3 className={cn("font-medium", compact ? "mt-4 text-sm" : "mt-5")}>
        {title}
      </h3>
      <p
        className={cn(
          "max-w-sm text-sm text-muted-foreground",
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
