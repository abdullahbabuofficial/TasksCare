import { cn } from "@/lib/cn";

const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  pending_user: "Awaiting user",
  pending_staff: "Awaiting staff",
  resolved: "Resolved",
  closed: "Closed",
};

const STATUS_CLS: Record<string, string> = {
  open: "bg-blue-500/15 text-blue-300 ring-blue-500/40",
  pending_user: "bg-amber-500/15 text-amber-300 ring-amber-500/40",
  pending_staff: "bg-violet-500/15 text-violet-300 ring-violet-500/40",
  resolved: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40",
  closed: "bg-slate-500/15 text-slate-300 ring-slate-500/40",
};

export function StatusBadge({ status }: { status: string }) {
  const label = STATUS_LABEL[status] ?? status;
  const cls = STATUS_CLS[status] ?? "bg-slate-500/15 text-slate-300 ring-slate-500/40";
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ring-1",
        cls,
      )}
    >
      {label}
    </span>
  );
}
