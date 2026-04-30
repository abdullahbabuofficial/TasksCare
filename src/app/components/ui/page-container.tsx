import * as React from "react";
import { cn } from "./utils";

type PageContainerVariant = "dashboard" | "form" | "feed";

interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: PageContainerVariant;
}

const VARIANT_WIDTH: Record<PageContainerVariant, string> = {
  dashboard: "max-w-6xl",
  form: "max-w-2xl",
  feed: "max-w-4xl",
};

export function PageContainer({
  variant = "dashboard",
  className,
  children,
  ...rest
}: PageContainerProps) {
  return (
    <div
      className={cn(
        "mx-auto w-full",
        VARIANT_WIDTH[variant],
        "space-y-4 md:space-y-6",
        "pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-8",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}
