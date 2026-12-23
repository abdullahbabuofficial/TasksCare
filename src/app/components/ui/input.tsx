import * as React from "react";

import { cn } from "./utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        data-slot="input"
        className={cn(
          "file:text-foreground placeholder:text-muted-foreground/80 dark:placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground border-input flex h-9 [@media(pointer:coarse)]:min-h-11 w-full min-w-0 rounded-lg border bg-input-background px-3 py-1.5 text-base shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-[color,box-shadow,border-color,background-color] duration-150 outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm [@media(pointer:coarse)]:text-base dark:bg-input/30 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]",
          "hover:border-foreground/35 dark:hover:border-white/30",
          "focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/15 dark:focus-visible:ring-primary/25",
          "aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/15 dark:aria-invalid:ring-destructive/30",
          className,
        )}
        {...props}
      />
    );
  },
);

Input.displayName = "Input";

export { Input };
