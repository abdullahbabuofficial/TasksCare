import * as React from "react";

import { cn } from "./utils";

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => {
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      className={cn(
        "resize-y border-input placeholder:text-muted-foreground/80 dark:placeholder:text-muted-foreground flex field-sizing-content min-h-16 w-full rounded-lg border bg-input-background px-3 py-2 text-base shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-[color,box-shadow,border-color,background-color] duration-150 outline-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm [@media(pointer:coarse)]:text-base dark:bg-input/30 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]",
        "hover:border-foreground/35 dark:hover:border-white/30",
        "focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/15 dark:focus-visible:ring-primary/25",
        "aria-invalid:border-destructive aria-invalid:ring-[3px] aria-invalid:ring-destructive/15 dark:aria-invalid:ring-destructive/30",
        className,
      )}
      {...props}
    />
  );
});

Textarea.displayName = "Textarea";

export { Textarea };
