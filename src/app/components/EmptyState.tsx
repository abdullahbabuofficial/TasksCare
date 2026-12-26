import type { MouseEvent } from "react";
import { type LucideIcon } from "lucide-react";
import { Button } from "./ui/button";
import { Icon3D } from "./ui/icon-3d";
import { shouldHandleClientNavigation } from "@/lib/siteConfig";
import { cn } from "@/lib/utils";

export interface EmptyStateSecondaryAction {
  label: string;
  onClick?: () => void;
  href?: string;
}

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  secondaryAction?: EmptyStateSecondaryAction;
  /** Optional SPA navigation handler invoked on plain left-clicks for link actions. */
  onNavigate?: (target: string) => void;
  compact?: boolean;
  headingAs?: "h2" | "h3" | "p";
  bordered?: boolean;
  className?: string;
}

function isExternalHref(href: string): boolean {
  return /^(https?:|mailto:|tel:)/i.test(href);
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  actionHref,
  secondaryAction,
  onNavigate,
  compact = false,
  headingAs = "h3",
  bordered = false,
  className,
}: EmptyStateProps) {
  const hasPrimaryAction = Boolean(actionLabel && (onAction || actionHref));
  const hasSecondaryAction = Boolean(
    secondaryAction &&
      secondaryAction.label &&
      (secondaryAction.onClick || secondaryAction.href),
  );
  const hasActions = hasPrimaryAction || hasSecondaryAction;
  const Heading = headingAs;
  const buttonSize = compact ? "sm" : "default";

  const handleLinkClick = (
    event: MouseEvent<HTMLAnchorElement>,
    href: string,
    clickHandler?: () => void,
  ) => {
    if (isExternalHref(href)) {
      clickHandler?.();
      return;
    }
    if (!shouldHandleClientNavigation(event)) return;
    if (onNavigate) {
      event.preventDefault();
      onNavigate(href);
      clickHandler?.();
    } else if (clickHandler) {
      event.preventDefault();
      clickHandler();
    }
  };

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
          {hasPrimaryAction &&
            (actionHref ? (
              <Button asChild size={buttonSize}>
                <a
                  href={actionHref}
                  onClick={(e) => handleLinkClick(e, actionHref, onAction)}
                >
                  {actionLabel}
                </a>
              </Button>
            ) : (
              <Button onClick={onAction} size={buttonSize}>
                {actionLabel}
              </Button>
            ))}
          {hasSecondaryAction &&
            secondaryAction &&
            (secondaryAction.href ? (
              <Button asChild variant="outline" size={buttonSize}>
                <a
                  href={secondaryAction.href}
                  onClick={(e) =>
                    handleLinkClick(e, secondaryAction.href!, secondaryAction.onClick)
                  }
                >
                  {secondaryAction.label}
                </a>
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={secondaryAction.onClick}
                size={buttonSize}
              >
                {secondaryAction.label}
              </Button>
            ))}
        </div>
      )}
    </div>
  );
}
