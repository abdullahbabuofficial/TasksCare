import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";

import { cn } from "./utils";

const buttonVariants = cva(
  "inline-flex cursor-pointer touch-manipulation items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.22)] hover:bg-primary-hover hover:shadow-[0_6px_16px_-4px_color-mix(in_srgb,var(--primary)_50%,transparent),inset_0_1px_0_rgba(255,255,255,0.25)] dark:disabled:bg-primary/45 dark:disabled:text-white/75 dark:disabled:opacity-100",
        destructive:
          "bg-destructive text-destructive-foreground shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-destructive/90 hover:shadow-[0_6px_16px_-4px_color-mix(in_srgb,var(--destructive)_45%,transparent)] focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40",
        "destructive-outline":
          "border border-destructive/40 bg-transparent text-destructive-text hover:bg-destructive/10 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40",
        "destructive-ghost":
          "text-destructive-text hover:bg-destructive/10 hover:text-destructive-text focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40",
        success:
          "bg-success text-success-foreground shadow-[0_1px_2px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-success/90 hover:shadow-[0_6px_16px_-4px_color-mix(in_srgb,var(--success)_45%,transparent)] focus-visible:ring-success/30",
        "on-hero":
          "border border-white/30 bg-white/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-sm hover:bg-white/25 focus-visible:ring-white/50 dark:border-white/30 dark:bg-white/15 dark:text-white dark:hover:bg-white/25",
        outline:
          "border border-border/90 bg-background text-foreground shadow-[0_1px_2px_rgba(15,23,42,0.05)] hover:border-border hover:bg-muted/70 hover:text-foreground dark:border-white/[0.12] dark:bg-white/[0.04] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] dark:hover:border-white/[0.2] dark:hover:bg-white/[0.08] dark:hover:text-foreground",
        secondary:
          "border border-border/60 bg-secondary text-secondary-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-secondary/80 dark:border-white/[0.08] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]",
        ghost:
          "hover:bg-muted hover:text-foreground dark:hover:bg-muted dark:hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 [@media(pointer:coarse)]:min-h-11 px-3.5 py-2 has-[>svg]:px-3",
        sm: "h-8 [@media(pointer:coarse)]:min-h-11 rounded-lg gap-1.5 px-2.5 text-xs has-[>svg]:px-2",
        lg: "h-11 px-5 text-sm font-semibold rounded-lg has-[>svg]:px-4",
        xl: "h-12 px-6 text-sm font-semibold rounded-lg has-[>svg]:px-5",
        icon: "size-9 [@media(pointer:coarse)]:size-11 rounded-lg",
        "icon-sm": "size-8 [@media(pointer:coarse)]:size-11 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
  };

// Use React.forwardRef so Radix UI (DropdownMenuTrigger asChild, etc.)
// can forward refs to the underlying DOM element without React 18 warnings.
const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      loading = false,
      disabled,
      type,
      children,
      ...props
    },
    ref,
  ) => {
    if (asChild) {
      return (
        <Slot
          ref={ref}
          data-slot="button"
          className={cn(
            buttonVariants({ variant, size, className }),
            disabled && "pointer-events-none opacity-50",
          )}
          {...props}
          aria-busy={loading ? true : props["aria-busy"]}
          aria-disabled={disabled ? true : props["aria-disabled"]}
          tabIndex={disabled ? -1 : props.tabIndex}
        >
          {children}
        </Slot>
      );
    }

    return (
      <button
        ref={ref}
        type={type ?? "button"}
        data-slot="button"
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      >
        {loading && (
          <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        )}
        {children}
      </button>
    );
  },
);

Button.displayName = "Button";

export { Button, buttonVariants };