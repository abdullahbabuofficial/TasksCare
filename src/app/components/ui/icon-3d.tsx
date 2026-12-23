import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "./utils";

export type Icon3DVariant =
  | "primary"
  | "success"
  | "warning"
  | "accent"
  | "info"
  | "destructive"
  | "violet"
  | "rose"
  | "muted"
  | "hero";

export type Icon3DSize = "xs" | "sm" | "md" | "lg" | "xl";

const VARIANT_CLASS: Record<Icon3DVariant, string> = {
  primary: "icon-3d icon-3d-primary",
  success: "icon-3d icon-3d-success",
  warning: "icon-3d icon-3d-warning",
  accent: "icon-3d icon-3d-accent",
  info: "icon-3d icon-3d-info",
  destructive: "icon-3d icon-3d-destructive",
  violet: "icon-3d icon-3d-violet",
  rose: "icon-3d icon-3d-rose",
  muted: "icon-3d icon-3d-muted",
  hero: "icon-3d icon-3d-hero",
};

const SIZE_CLASS: Record<Icon3DSize, string> = {
  xs: "size-6 rounded-[7px]",
  sm: "size-8 rounded-[9px]",
  md: "size-9 rounded-[11px]",
  lg: "size-12 rounded-[14px]",
  xl: "size-16 rounded-[18px]",
};

const GLYPH_SIZE_CLASS: Record<Icon3DSize, string> = {
  xs: "size-3.5",
  sm: "size-4",
  md: "size-4",
  lg: "size-5",
  xl: "size-7",
};

/** Returns CSP-safe CSS classes for a glossy, beveled 3D icon badge or medallion. */
export function icon3dClassName({
  variant = "primary",
  size = "md",
  interactive = false,
  className,
}: {
  variant?: Icon3DVariant;
  size?: Icon3DSize;
  interactive?: boolean;
  className?: string;
} = {}) {
  return cn(
    "inline-flex shrink-0 items-center justify-center",
    VARIANT_CLASS[variant],
    SIZE_CLASS[size],
    interactive &&
      "transition-transform duration-200 ease-out group-hover:-translate-y-0.5 group-hover:scale-[1.06] group-active:translate-y-0 group-active:scale-[0.98]",
    className,
  );
}

export interface Icon3DProps extends React.HTMLAttributes<HTMLSpanElement> {
  icon: LucideIcon;
  variant?: Icon3DVariant;
  size?: Icon3DSize;
  interactive?: boolean;
  strokeWidth?: number;
  iconClassName?: string;
}

/** Tactile 3D jewel icon container powered by pure CSS layers (zero inline styles). */
export function Icon3D({
  icon: Icon,
  variant = "primary",
  size = "md",
  interactive = false,
  strokeWidth = 2.2,
  className,
  iconClassName,
  "aria-hidden": ariaHidden = true,
  ...props
}: Icon3DProps) {
  return (
    <span
      data-slot="icon-3d"
      aria-hidden={ariaHidden}
      className={icon3dClassName({ variant, size, interactive, className })}
      {...props}
    >
      <Icon
        className={cn(GLYPH_SIZE_CLASS[size], "icon-3d-glyph", iconClassName)}
        strokeWidth={strokeWidth}
        aria-hidden="true"
      />
    </span>
  );
}
