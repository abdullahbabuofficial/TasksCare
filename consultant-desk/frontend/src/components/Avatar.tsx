import { cn } from "@/lib/cn";

interface AvatarProps {
  name?: string | null;
  email?: string | null;
  src?: string | null;
  size?: number;
  className?: string;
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
  const dim = `${size}px`;
  if (src) {
    return (
      <img
        src={src}
        alt={name ?? email ?? "avatar"}
        style={{ width: dim, height: dim }}
        className={cn("rounded-full object-cover ring-1 ring-slate-700", className)}
      />
    );
  }
  return (
    <div
      style={{ width: dim, height: dim, fontSize: Math.max(10, size * 0.4) }}
      className={cn(
        "rounded-full bg-indigo-500/20 ring-1 ring-indigo-400/40 text-indigo-200 font-semibold flex items-center justify-center select-none",
        className,
      )}
    >
      {initials(name, email)}
    </div>
  );
}
