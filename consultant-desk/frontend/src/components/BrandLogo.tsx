import { useId, type HTMLAttributes } from "react";

type BrandLogoSize = "sm" | "md" | "lg";
type BrandLogoTone = "light" | "on-dark";

const markSizeClasses: Record<BrandLogoSize, string> = {
  sm: "size-7",
  md: "size-8",
  lg: "size-10",
};

const textSizeClasses: Record<BrandLogoSize, string> = {
  sm: "text-[17px]",
  md: "text-[19px]",
  lg: "text-[23px]",
};

const gapClasses: Record<BrandLogoSize, string> = {
  sm: "gap-2",
  md: "gap-2",
  lg: "gap-2.5",
};

type BrandLogoProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  alt?: string;
  className?: string;
  imageClassName?: string;
  size?: BrandLogoSize;
  tone?: BrandLogoTone;
  subtitle?: string;
};

export function BrandLogo({
  alt = "TasksCare",
  className = "",
  imageClassName = "",
  size = "md",
  tone = "on-dark",
  subtitle,
  ...rest
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `tcd-bg-${uid}`;
  const glowId = `tcd-glow-${uid}`;
  const emeraldId = `tcd-em-${uid}`;
  const stemId = `tcd-t-${uid}`;

  const tasksColor = tone === "light" ? "text-slate-900" : "text-white";
  const careColor = tone === "light" ? "text-[#0057d9]" : "text-[#60a5fa]";

  return (
    <span
      role="img"
      aria-label={alt}
      className={["inline-flex shrink-0 select-none items-center", gapClasses[size], className]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={["shrink-0 select-none drop-shadow-sm", markSizeClasses[size], imageClassName]
          .filter(Boolean)
          .join(" ")}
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
      <span aria-hidden="true" className="flex flex-col">
        <span
          className={[
            "font-extrabold leading-none tracking-[-0.035em]",
            textSizeClasses[size],
          ].join(" ")}
        >
          <span className={tasksColor}>Tasks</span>
          <span className={careColor}>Care</span>
        </span>
        {subtitle && (
          <span className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
