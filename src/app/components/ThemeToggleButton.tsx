import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button, type ButtonProps } from "./ui/button";
import { cn } from "./ui/utils";

export type ThemeToggleButtonProps = Omit<
  ButtonProps,
  "children" | "aria-label" | "aria-pressed"
> & {
  /** Surface context: `"hero"` styles cleanly over dark-navy mobile hero headers and transitions to standard outline on `lg:` canvas. */
  surface?: "default" | "hero";
};

const HERO_SURFACE_CLASSES =
  "border-white/25 bg-white/10 text-white backdrop-blur hover:bg-white/20 hover:text-white focus-visible:ring-white/60 dark:border-white/25 dark:bg-white/10 dark:text-white dark:hover:bg-white/20 dark:hover:text-white lg:border-border lg:bg-card/80 lg:text-foreground lg:hover:bg-muted lg:hover:text-foreground lg:focus-visible:ring-ring/50 dark:lg:border-white/[0.12] dark:lg:bg-white/[0.04] dark:lg:text-foreground dark:lg:hover:border-white/[0.2] dark:lg:hover:bg-white/[0.08] dark:lg:hover:text-foreground";

export const ThemeToggleButton = React.forwardRef<
  HTMLButtonElement,
  ThemeToggleButtonProps
>(
  (
    {
      className,
      variant,
      size = "icon",
      surface = "default",
      onClick,
      disabled,
      title,
      ...props
    },
    ref,
  ) => {
    const { resolvedTheme, setTheme } = useTheme();
    const [mounted, setMounted] = React.useState(false);

    React.useEffect(() => {
      setMounted(true);
    }, []);

    const resolvedVariant = variant ?? (surface === "hero" ? "outline" : "ghost");
    const surfaceClasses = surface === "hero" ? HERO_SURFACE_CLASSES : undefined;

    const hasExplicitSize =
      typeof className === "string" &&
      /(?:^|\s)(?:[\w-[\]]+:)*size-/.test(className);
    const sizeClasses = hasExplicitSize
      ? "size-11 shrink-0 touch-manipulation"
      : "size-11 shrink-0 touch-manipulation [@media(pointer:fine)]:size-9";

    if (!mounted) {
      return (
        <Button
          ref={ref}
          type="button"
          variant={resolvedVariant}
          size={size}
          disabled
          aria-label="Toggle theme"
          className={cn(sizeClasses, surfaceClasses, className)}
          {...props}
        >
          <span className="size-[18px]" aria-hidden="true" />
        </Button>
      );
    }

    const isDark = resolvedTheme === "dark";
    const label = isDark ? "Switch to light mode" : "Switch to dark mode";

    return (
      <Button
        ref={ref}
        type="button"
        variant={resolvedVariant}
        size={size}
        disabled={disabled}
        aria-label={label}
        aria-pressed={isDark}
        title={title ?? label}
        className={cn(sizeClasses, surfaceClasses, className)}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) {
            setTheme(isDark ? "light" : "dark");
          }
        }}
        {...props}
      >
        {isDark ? (
          <Sun className="size-[18px]" aria-hidden="true" />
        ) : (
          <Moon className="size-[18px]" aria-hidden="true" />
        )}
      </Button>
    );
  },
);

ThemeToggleButton.displayName = "ThemeToggleButton";
