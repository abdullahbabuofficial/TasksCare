import { cn } from "@/lib/cn";

interface AvatarProps {
  name?: string | null;
  email?: string | null;
  src?: string | null;
  size?: number;
  className?: string;
}

function sizeClasses(size: number): string {
  if (size <= 28) return "size-7 text-[11px]";
  if (size <= 32) return "size-8 text-xs";
  if (size <= 36) return "size-9 text-sm";
  if (size <= 40) return "size-10 text-sm";
  if (size <= 44) return "size-11 text-base";
  return "size-12 text-lg";
}

function initials(name?: string | null, email?: string | null): string {
  const src = (name ?? "").trim() || (email ?? "").trim();
  if (!src) return "?";
  if (src.includes("@")) return src.charAt(0).toUpperCase();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export function Avatar({ name, email, src, size = 36, className }: AvatarProps) {
  const dimClass = sizeClasses(size);
  if (src) {
    return (
      <img
        src={src}
        alt={name ?? email ?? "avatar"}
        className={cn(
          "shrink-0 rounded-full object-cover ring-1 ring-slate-700",
          dimClass,
          className,
        )}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-full bg-indigo-500/20 ring-1 ring-indigo-400/40 text-indigo-200 font-semibold flex items-center justify-center select-none",
        dimClass,
        className,
      )}
    >
      {initials(name, email)}
    </div>
  );
}
