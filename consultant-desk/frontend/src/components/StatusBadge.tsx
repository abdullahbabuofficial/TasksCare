import { cn } from "@/lib/cn";

const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  pending_user: "Awaiting user",
  pending_staff: "Awaiting staff",
  resolved: "Resolved",
  closed: "Closed",
};

const STATUS_CLS: Record<string, { pill: string; dot: string }> = {
  open: {
    pill: "bg-blue-500/15 text-blue-200 ring-blue-400/35",
    dot: "bg-blue-400",
  },
  pending_user: {
    pill: "bg-amber-500/15 text-amber-200 ring-amber-400/35",
    dot: "bg-amber-400",
  },
  pending_staff: {
    pill: "bg-violet-500/15 text-violet-200 ring-violet-400/35",
    dot: "bg-violet-400",
  },
  resolved: {
    pill: "bg-emerald-500/15 text-emerald-200 ring-emerald-400/35",
    dot: "bg-emerald-400",
  },
  closed: {
    pill: "bg-slate-500/15 text-slate-300 ring-slate-400/35",
    dot: "bg-slate-400",
  },
};

const DEFAULT_STYLE = {
  pill: "bg-slate-500/15 text-slate-300 ring-slate-400/35",
  dot: "bg-slate-400",
};

export function StatusBadge({ status }: { status: string }) {
  const label = STATUS_LABEL[status] ?? status;
  const style = STATUS_CLS[status] ?? DEFAULT_STYLE;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 h-5 px-2 rounded-full text-[11px] leading-none font-medium ring-1",
        style.pill,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 rounded-full shrink-0", style.dot)} />
      <span>{label}</span>
    </span>
  );
}
