import type { ComponentPropsWithoutRef } from "react";
import { cn } from "@/lib/utils";

export const TASKSCARE_LOGO_SRC = "/brand/taskscare-header-footer-logo.png";

type BrandLogoSize = "xs" | "sm" | "md" | "lg" | "xl";

const imageSizeClasses: Record<BrandLogoSize, string> = {
  xs: "h-6 max-w-[108px]",
  sm: "h-7 max-w-[128px]",
  md: "h-8 max-w-[148px]",
  lg: "h-9 max-w-[168px]",
  xl: "h-11 max-w-[208px]",
};

const plateSizeClasses: Record<BrandLogoSize, string> = {
  xs: "rounded-md px-1.5 py-0.5",
  sm: "rounded-md px-1.5 py-1",
  md: "rounded-md px-2 py-1",
  lg: "rounded-md px-2 py-1",
  xl: "rounded-lg px-2.5 py-1.5",
};

type BrandLogoProps = Omit<ComponentPropsWithoutRef<"img">, "src" | "alt" | "className"> & {
  alt?: string;
  className?: string;
  imageClassName?: string;
  plate?: boolean;
  size?: BrandLogoSize;
};

export function BrandLogo({
  alt = "TasksCare",
  className,
  imageClassName,
  plate = true,
  size = "md",
  ...imageProps
}: BrandLogoProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center",
        plate && "bg-white shadow-sm ring-1 ring-black/5",
        plate && plateSizeClasses[size],
        className,
      )}
    >
      <img
        src={TASKSCARE_LOGO_SRC}
        alt={alt}
        width={1132}
        height={258}
        decoding="async"
        draggable={false}
        className={cn("block w-auto object-contain", imageSizeClasses[size], imageClassName)}
        {...imageProps}
      />
    </span>
  );
}
