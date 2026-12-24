import * as React from "react";

import { Button, type ButtonProps } from "./button";
import { cn } from "./utils";

export type IconActionButtonTone = "default" | "destructive";
export type IconActionButtonSize = "icon" | "icon-sm";

export interface IconActionButtonProps
  extends Omit<ButtonProps, "aria-label" | "size"> {
  label: string;
  tone?: IconActionButtonTone;
  size?: IconActionButtonSize;
}

const TONE_DEFAULT_VARIANT: Record<
  IconActionButtonTone,
  NonNullable<ButtonProps["variant"]>
> = {
  default: "outline",
  destructive: "destructive-ghost",
};

const IconActionButton = React.forwardRef<
  HTMLButtonElement,
  IconActionButtonProps
>(
  (
    { label, tone = "default", size = "icon", variant, title, className, ...props },
    ref,
  ) => {
    const resolvedVariant = variant ?? TONE_DEFAULT_VARIANT[tone];

    return (
      <Button
        ref={ref}
        variant={resolvedVariant}
        size={size}
        aria-label={label}
        title={title ?? label}
        className={cn("touch-manipulation [@media(pointer:coarse)]:size-11", className)}
        {...props}
      />
    );
  },
);

IconActionButton.displayName = "IconActionButton";

export { IconActionButton };
