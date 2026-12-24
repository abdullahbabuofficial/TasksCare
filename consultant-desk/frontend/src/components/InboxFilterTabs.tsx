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
    <div className="px-4 py-2.5 border-b border-[#1c2541] bg-[#0a0e1a]">
      <div
        role="group"
        aria-label="Filter tickets"
        className="flex items-center gap-1 rounded-xl bg-[#0f1729] p-1 border border-[#1c2541] overflow-x-auto"
      >
        {TABS.map((tab) => {
          const active = tab.id === value;
          const isAttention = !active && tab.id === "unassigned" && counts.unassigned > 0;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(tab.id)}
              className={cn(
                "shrink-0 min-h-11 [@media(pointer:fine)]:min-h-9 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400",
                active
                  ? "bg-blue-600/20 text-blue-100 ring-1 ring-blue-400/35"
                  : "text-slate-400 hover:text-slate-200 hover:bg-[#131d33]",
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "shrink-0 min-w-[20px] text-center text-[11px] font-medium tabular-nums px-1.5 py-0.5 leading-none rounded-full",
                  active
                    ? "bg-blue-500/30 text-blue-100"
                    : isAttention
                      ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30"
                      : "bg-[#1a2440] text-slate-300",
                )}
              >
                {counts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
