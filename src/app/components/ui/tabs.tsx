"use client";

import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { cn } from "./utils";

function Tabs({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

const tabsListVariantClasses = {
  default: "w-fit justify-center rounded-xl bg-muted p-[3px]",
  scrollable:
    "w-full flex-nowrap justify-start overflow-x-auto overscroll-x-contain scrollbar-none scroll-fade-x scroll-px-4 rounded-xl bg-muted p-[3px]",
  segmented: "w-fit justify-center rounded-lg border bg-muted/50 p-1",
} as const;

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> & {
  variant?: keyof typeof tabsListVariantClasses;
}) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        "text-muted-foreground inline-flex h-9 [@media(pointer:coarse)]:h-auto [@media(pointer:coarse)]:min-h-11 items-center",
        tabsListVariantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => {
  const localRef = React.useRef<HTMLButtonElement | null>(null);

  const setRefs = React.useCallback(
    (node: HTMLButtonElement | null) => {
      localRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  React.useEffect(() => {
    const el = localRef.current;
    if (!el || typeof el.scrollIntoView !== "function") return;

    const scrollIfOverflowing = (smooth: boolean) => {
      if (el.getAttribute("data-state") !== "active") return;
      const parent = el.parentElement;
      if (!parent || parent.scrollWidth <= parent.clientWidth + 1) return;
      const prefersReduced =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      try {
        el.scrollIntoView({
          block: "nearest",
          inline: "nearest",
          behavior: smooth && !prefersReduced ? "smooth" : "auto",
        });
      } catch {
        // Guarded for JSDOM / non-browser environments
      }
    };

    scrollIfOverflowing(false);

    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => scrollIfOverflowing(true));
    observer.observe(el, {
      attributes: true,
      attributeFilter: ["data-state"],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <TabsPrimitive.Trigger
      ref={setRefs}
      data-slot="tabs-trigger"
      className={cn(
        "text-muted-foreground inline-flex h-[calc(100%-1px)] min-h-[30px] [@media(pointer:coarse)]:h-auto [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:py-2 shrink-0 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-lg border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap outline-none transition-all duration-200 hover:bg-background/50 hover:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm dark:data-[state=active]:shadow-none",
        className,
      )}
      {...props}
    />
  );
});

TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent };
