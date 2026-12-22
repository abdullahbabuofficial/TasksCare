import { MessageSquare } from "lucide-react";

export function EmptyTicketState() {
  return (
    <div className="hidden lg:flex flex-1 items-center justify-center bg-slate-950">
      <div className="text-center max-w-sm px-6">
        <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-indigo-500/15 ring-1 ring-indigo-400/40 flex items-center justify-center">
          <MessageSquare className="w-5 h-5 text-indigo-300" aria-hidden="true" />
        </div>
        <h2 className="text-base font-semibold text-slate-100">No ticket selected</h2>
        <p className="text-sm text-slate-400 mt-1">
          Pick a ticket from the inbox to view the conversation, reply, or update its status.
        </p>
      </div>
    </div>
  );
}
