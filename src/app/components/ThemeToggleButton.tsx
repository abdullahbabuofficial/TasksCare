import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button, type ButtonProps } from "./ui/button";
import { cn } from "./ui/utils";

export type ThemeToggleButtonProps = Omit<
  ButtonProps,
  "children" | "aria-label" | "aria-pressed"
>;

export const ThemeToggleButton = React.forwardRef<
  HTMLButtonElement,
  ThemeToggleButtonProps
>(
  (
    {
      className,
      variant = "ghost",
      size = "icon",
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

    if (!mounted) {
      return (
        <Button
          ref={ref}
          type="button"
          variant={variant}
          size={size}
          disabled
          aria-label="Toggle theme"
          className={cn(
            "size-11 shrink-0 touch-manipulation [@media(pointer:fine)]:size-9",
            className,
          )}
          {...props}
        >
          <span className="size-4" aria-hidden="true" />
        </Button>
      );
    }

    const isDark = resolvedTheme === "dark";
    const label = isDark ? "Switch to light mode" : "Switch to dark mode";

    return (
      <Button
        ref={ref}
        type="button"
        variant={variant}
        size={size}
        disabled={disabled}
        aria-label={label}
        aria-pressed={isDark}
        title={title ?? label}
        className={cn(
          "size-11 shrink-0 touch-manipulation [@media(pointer:fine)]:size-9",
          className,
        )}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) {
            setTheme(isDark ? "light" : "dark");
          }
        }}
        {...props}
      >
        {isDark ? (
          <Sun className="size-4" aria-hidden="true" />
        ) : (
          <Moon className="size-4" aria-hidden="true" />
        )}
      </Button>
    );
  },
);

ThemeToggleButton.displayName = "ThemeToggleButton";
