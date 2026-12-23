import { cn } from "@/lib/cn";

const PRIORITY_CLS: Record<string, string> = {
  low: "bg-slate-500/15 text-slate-300 ring-slate-500/40",
  normal: "bg-sky-500/15 text-sky-300 ring-sky-500/40",
  high: "bg-orange-500/15 text-orange-300 ring-orange-500/40",
  urgent: "bg-rose-500/15 text-rose-300 ring-rose-500/40",
};

export function PriorityBadge({ priority }: { priority: string }) {
  const cls = PRIORITY_CLS[priority] ?? PRIORITY_CLS.normal;
  return (
    <span
      className={cn(
        "inline-flex items-center h-5 px-2 rounded-full text-[11px] leading-none uppercase tracking-wider font-semibold ring-1",
        cls,
      )}
    >
      {priority}
    </span>
  );
}
