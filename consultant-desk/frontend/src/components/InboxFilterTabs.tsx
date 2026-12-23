import { cn } from "@/lib/cn";
import type { InboxFilter } from "@/types/support";

const TABS: { id: InboxFilter; label: string }[] = [
  { id: "mine", label: "Mine" },
  { id: "unassigned", label: "Unassigned" },
  { id: "all", label: "All" },
];

export function InboxFilterTabs({
  value,
  counts,
  onChange,
}: {
  value: InboxFilter;
  counts: Record<InboxFilter, number>;
  onChange: (v: InboxFilter) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Filter tickets"
      className="flex items-center gap-1 px-3 py-2 border-b border-slate-800 bg-slate-950/80 overflow-x-auto"
    >
      {TABS.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.id)}
            className={cn(
              "shrink-0 min-h-11 [@media(pointer:fine)]:min-h-9 px-2.5 py-1.5 rounded-md text-xs font-medium transition flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400",
              active
                ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/40"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-900",
            )}
          >
            <span>{tab.label}</span>
            <span
              className={cn(
                "shrink-0 min-w-[20px] text-center text-[11px] px-1.5 rounded-full",
                active ? "bg-indigo-500/30 text-indigo-100" : "bg-slate-800 text-slate-300",
              )}
            >
              {counts[tab.id]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
