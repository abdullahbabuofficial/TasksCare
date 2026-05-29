import type { ComponentPropsWithoutRef } from "react";

type BrandLogoSize = "sm" | "md" | "lg";

const imageSizeClasses: Record<BrandLogoSize, string> = {
  sm: "h-7 max-w-[128px]",
  md: "h-8 max-w-[148px]",
  lg: "h-10 max-w-[188px]",
};

const plateSizeClasses: Record<BrandLogoSize, string> = {
  sm: "rounded-md px-1.5 py-1",
  md: "rounded-md px-2 py-1",
  lg: "rounded-lg px-2.5 py-1.5",
};

type BrandLogoProps = Omit<ComponentPropsWithoutRef<"img">, "src" | "alt" | "className"> & {
  alt?: string;
  className?: string;
  imageClassName?: string;
  size?: BrandLogoSize;
};

export function BrandLogo({
  alt = "TasksCare",
  className = "",
  imageClassName = "",
  size = "md",
  ...imageProps
}: BrandLogoProps) {
  return (
    <span
      className={[
        "inline-flex shrink-0 items-center bg-white shadow-sm ring-1 ring-black/5",
        plateSizeClasses[size],
        className,
      ].join(" ")}
    >
      <img
        src="/brand/taskscare-header-footer-logo.png"
        alt={alt}
        width={1132}
        height={258}
        decoding="async"
        draggable={false}
        className={["block w-auto object-contain", imageSizeClasses[size], imageClassName].join(" ")}
        {...imageProps}
      />
    </span>
  );
}
