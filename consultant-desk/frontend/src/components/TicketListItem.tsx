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
  unread?: boolean;
  onClick: () => void;
}

export function TicketListItem({ ticket, user, active, unread, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      className={cn(
        "relative w-full text-left px-4 py-3 border-b border-[#1c2541] hover:bg-[#0f1729]/80 transition-colors flex items-start gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400",
        active && "bg-[#131d33] hover:bg-[#131d33] shadow-[inset_3px_0_0_#3d8bff]",
      )}
    >
      {unread && (
        <>
          <span
            aria-hidden="true"
            className="absolute left-1.5 top-5 w-1.5 h-1.5 rounded-full bg-rose-400 shadow-[0_0_0_3px_rgba(244,63,94,0.18)]"
          />
          <span className="sr-only">Unread</span>
        </>
      )}
      <Avatar name={user?.full_name} email={user?.email} src={user?.avatar_url} size={36} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div
            className={cn(
              "text-sm truncate",
              unread ? "font-semibold text-slate-50" : "font-medium text-slate-100",
            )}
          >
            {user?.full_name || user?.email || "Unknown user"}
          </div>
          <div className="text-[11px] text-slate-400 shrink-0 tabular-nums">
            {relativeTime(ticket.last_message_at)}
          </div>
        </div>
        <div
          className={cn(
            "text-sm truncate mt-0.5",
            unread ? "text-slate-100" : "text-slate-300",
          )}
        >
          {ticket.subject}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 mt-2">
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          {ticket.assignee_id == null && (
            <span className="inline-flex items-center h-5 px-2 rounded-full text-[11px] leading-none font-medium bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
              Unassigned
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
