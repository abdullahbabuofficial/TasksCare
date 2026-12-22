"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      position="top-right"
      mobileOffset={{
        top: "calc(4.25rem + env(safe-area-inset-top, 0px))",
        left: "1rem",
        right: "1rem",
      }}
      offset={{
        top: "4.25rem",
        right: "1.5rem",
      }}
      className="toaster group z-[60]"
      style={
        {
          zIndex: 60,
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
        } as React.CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
