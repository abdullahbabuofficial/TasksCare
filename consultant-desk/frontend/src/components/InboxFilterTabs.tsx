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
    <div className="flex items-center gap-1 px-3 py-2 border-b border-slate-800 bg-slate-950/80">
      {TABS.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-medium transition flex items-center gap-1.5",
              active
                ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/40"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-900",
            )}
          >
            {tab.label}
            <span
              className={cn(
                "min-w-[20px] text-center text-[11px] px-1.5 rounded-full",
                active ? "bg-indigo-500/30 text-indigo-100" : "bg-slate-800 text-slate-400",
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
