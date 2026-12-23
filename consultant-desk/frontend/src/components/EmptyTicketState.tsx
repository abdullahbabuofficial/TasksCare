import { MessageSquare } from "lucide-react";

export function EmptyTicketState() {
  return (
    <div className="hidden lg:flex flex-1 items-center justify-center desk-empty-backdrop px-6">
      <div className="max-w-sm w-full rounded-2xl border border-[#1c2541] bg-[#0f1729]/75 px-8 py-8 shadow-xl text-center backdrop-blur-xs">
        <div className="mx-auto mb-4 size-12 rounded-2xl bg-blue-500/15 ring-1 ring-blue-400/30 flex items-center justify-center">
          <MessageSquare className="w-5 h-5 text-[#3d8bff]" aria-hidden="true" />
        </div>
        <h2 className="font-display text-base font-semibold text-slate-100">
          No ticket selected
        </h2>
        <p className="text-sm text-slate-400 mt-1.5 leading-relaxed">
          Pick a ticket from the inbox to view the conversation, reply, or update its status.
        </p>
      </div>
    </div>
  );
}
