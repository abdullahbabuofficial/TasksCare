import { useId, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Fallback PNG export for non-React/external consumers (e.g. emails, OG, docs). */
export const TASKSCARE_LOGO_SRC = "/brand/taskscare-header-footer-logo.png";

export type BrandLogoSize = "xs" | "sm" | "md" | "lg" | "xl";
export type BrandLogoTone = "auto" | "light" | "dark" | "on-dark";
export type BrandLogoVariant = "full" | "mark";

const markSizeClasses: Record<BrandLogoSize, string> = {
  xs: "size-6",
  sm: "size-7",
  md: "size-8",
  lg: "size-9",
  xl: "size-11",
};

const textSizeClasses: Record<BrandLogoSize, string> = {
  xs: "text-[15px]",
  sm: "text-[17px]",
  md: "text-[19px]",
  lg: "text-[21px]",
  xl: "text-[26px]",
};

const gapClasses: Record<BrandLogoSize, string> = {
  xs: "gap-1.5",
  sm: "gap-2",
  md: "gap-2",
  lg: "gap-2.5",
  xl: "gap-3",
};

const plateSizeClasses: Record<BrandLogoSize, string> = {
  xs: "rounded-md px-1.5 py-0.5",
  sm: "rounded-md px-1.5 py-1",
  md: "rounded-md px-2 py-1",
  lg: "rounded-md px-2 py-1",
  xl: "rounded-lg px-2.5 py-1.5",
};

export type BrandLogoProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  alt?: string;
  className?: string;
  /** Optional class applied to the icon mark SVG (e.g. responsive sizing). */
  imageClassName?: string;
  /** Optional class applied to the wordmark text span (e.g. responsive sizing). */
  wordmarkClassName?: string;
  /** Wrap the logo in a white card plate (off by default for the vector logo). */
  plate?: boolean;
  /** Kept for compatibility with earlier `<img>`-based call sites. */
  loading?: "eager" | "lazy";
  decoding?: "async" | "sync" | "auto";
  size?: BrandLogoSize;
  /** Color adaptation mode: `auto` follows light/dark theme tokens. */
  tone?: BrandLogoTone;
  /** Render the full mark + wordmark lockup or the standalone square emblem. */
  variant?: BrandLogoVariant;
};

export function BrandLogoMark({
  className,
}: {
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const bgId = `tc-bg-${uid}`;
  const glowId = `tc-glow-${uid}`;
  const emeraldId = `tc-em-${uid}`;
  const stemId = `tc-t-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0 select-none drop-shadow-sm", className)}
    >
      <defs>
        <linearGradient id={bgId} x1="4" y1="0" x2="60" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1769ff" />
          <stop offset="52%" stopColor="#0052d4" />
          <stop offset="100%" stopColor="#003591" />
        </linearGradient>
        <radialGradient id={glowId} cx="50" cy="8" r="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#0052d4" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={emeraldId} x1="28" y1="45" x2="51" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="55%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#6ee7b7" />
        </linearGradient>
        <linearGradient id={stemId} x1="15" y1="18" x2="36" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e2eeff" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="64" height="64" rx="16" fill={`url(#${bgId})`} />
      <rect x="0" y="0" width="64" height="64" rx="16" fill={`url(#${glowId})`} />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="15"
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="1.5"
      />
      <path
        d="M14.5 19.5H39"
        stroke={`url(#${stemId})`}
        strokeWidth="6.6"
        strokeLinecap="round"
      />
      <path
        d="M23.5 19.5V43.5"
        stroke={`url(#${stemId})`}
        strokeWidth="6.6"
        strokeLinecap="round"
      />
      <path
        d="M30.5 38.2L37.2 44.8L50.8 25.2"
        fill="none"
        stroke="#002266"
        strokeOpacity="0.34"
        strokeWidth="7.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M30.5 36.8L37.2 43.4L50.8 23.8"
        fill="none"
        stroke={`url(#${emeraldId})`}
        strokeWidth="6.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandLogo({
  alt = "TasksCare",
  className,
  imageClassName,
  wordmarkClassName,
  plate = false,
  size = "md",
  tone = "auto",
  variant = "full",
  loading: _loading,
  decoding: _decoding,
  ...rest
}: BrandLogoProps) {
  const effectiveTone = plate ? "light" : tone;

  const tasksColorClass =
    effectiveTone === "on-dark" || effectiveTone === "dark"
      ? "text-white"
      : effectiveTone === "light"
        ? "text-slate-900"
        : "text-foreground";

  const careColorClass =
    effectiveTone === "on-dark"
      ? "text-emerald-300"
      : effectiveTone === "dark"
        ? "text-[#60a5fa]"
        : effectiveTone === "light"
          ? "text-[#0057d9]"
          : "text-primary";

  return (
    <span
      role="img"
      aria-label={alt}
      className={cn(
        "inline-flex shrink-0 select-none items-center",
        variant === "full" && gapClasses[size],
        plate && "bg-white shadow-sm ring-1 ring-black/5",
        plate && plateSizeClasses[size],
        className,
      )}
      {...rest}
    >
      <BrandLogoMark className={cn(markSizeClasses[size], imageClassName)} />
      {variant === "full" && (
        <span
          aria-hidden="true"
          className={cn(
            "font-extrabold leading-none tracking-[-0.035em]",
            textSizeClasses[size],
            wordmarkClassName,
          )}
        >
          <span className={tasksColorClass}>Tasks</span>
          <span className={careColorClass}>Care</span>
        </span>
      )}
    </span>
  );
}
