import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/format";
import type { ProfileLite, SupportTicket } from "@/types/support";
import { Avatar } from "./Avatar";
import { PriorityBadge } from "./PriorityBadge";
import { StatusBadge } from "./StatusBadge";

interface Props {
  ticket: SupportTicket;
  user?: ProfileLite | null;
  active?: boolean;
  onClick: () => void;
}

export function TicketListItem({ ticket, user, active, onClick }: Props) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full text-left px-4 py-3 border-b border-slate-800 hover:bg-slate-900/60 transition flex items-start gap-3",
        active && "bg-slate-900",
      )}
    >
      <Avatar name={user?.full_name} email={user?.email} src={user?.avatar_url} size={36} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-medium text-slate-100 truncate">
            {user?.full_name || user?.email || "Unknown user"}
          </div>
          <div className="text-[11px] text-slate-500 shrink-0">
            {relativeTime(ticket.last_message_at)}
          </div>
        </div>
        <div className="text-sm text-slate-300 truncate mt-0.5">{ticket.subject}</div>
        <div className="flex items-center gap-1.5 mt-2">
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          {ticket.assignee_id == null && (
            <span className="text-[10px] uppercase tracking-wider text-amber-400/80 font-semibold">
              Unassigned
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
