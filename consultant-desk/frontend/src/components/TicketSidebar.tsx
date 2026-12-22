import { useState } from "react";
import { Loader2, ShieldCheck, ShieldX, UserCheck, Wallet } from "lucide-react";
import { toast } from "sonner";
import { fullTime, joinedOn, money, relativeTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { ProfileLite, SupportTicket, TicketStatus } from "@/types/support";
import { assignToMe, setStatus } from "@/api/tickets";
import { Avatar } from "./Avatar";
import { PriorityBadge } from "./PriorityBadge";
import { StatusBadge } from "./StatusBadge";

const STATUS_OPTIONS: { value: TicketStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "pending_user", label: "Awaiting user" },
  { value: "pending_staff", label: "Awaiting staff" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

const KYC_TONE: Record<string, string> = {
  approved: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40",
  pending: "bg-amber-500/15 text-amber-300 ring-amber-500/40",
  rejected: "bg-rose-500/15 text-rose-300 ring-rose-500/40",
};

const ACCOUNT_TONE: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40",
  suspended: "bg-rose-500/15 text-rose-300 ring-rose-500/40",
};

interface Props {
  ticket: SupportTicket;
  user: ProfileLite | null;
  meId: string;
  onChanged: () => void;
}

export function TicketSidebar({ ticket, user, meId, onChanged }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const isMine = ticket.assignee_id === meId;

  async function handleAssign() {
    setBusy("assign");
    try {
      await assignToMe(ticket.id);
      toast.success("Ticket assigned to you.");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign");
    } finally {
      setBusy(null);
    }
  }

  async function handleStatus(next: TicketStatus) {
    if (next === ticket.status) return;
    setBusy("status");
    try {
      await setStatus(ticket.id, next);
      toast.success(`Status set to ${next.replace("_", " ")}.`);
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    } finally {
      setBusy(null);
    }
  }

  const kyc = user?.kyc_status ?? "—";
  const account = user?.status ?? "—";
  const currency = user?.currency ?? "USD";
  const balance = currency === "BDT" ? user?.wallet_bdt : user?.wallet_usd;

  return (
    <aside className="w-80 shrink-0 border-l border-slate-800 bg-slate-950 overflow-y-auto">
      {/* Customer block */}
      <div className="p-4 border-b border-slate-800">
        <div className="text-[11px] uppercase tracking-widest text-slate-500 mb-2">Customer</div>
        <div className="flex items-center gap-3">
          <Avatar
            name={user?.full_name}
            email={user?.email}
            src={user?.avatar_url}
            size={44}
          />
          <div className="min-w-0">
            <div className="text-sm font-medium text-slate-100 truncate">
              {user?.full_name || "Unknown user"}
            </div>
            <div className="text-xs text-slate-400 truncate">{user?.email ?? "—"}</div>
            <div className="text-[11px] uppercase tracking-wider text-slate-500 mt-0.5">
              {user?.role ?? "—"} · joined {joinedOn(user?.created_at)}
            </div>
          </div>
        </div>

        {/* Account + KYC chips */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-slate-500 mb-1">
              Account
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ring-1",
                ACCOUNT_TONE[account] ?? "bg-slate-500/15 text-slate-300 ring-slate-500/40",
              )}
            >
              {account === "suspended" ? (
                <ShieldX className="w-3 h-3" />
              ) : (
                <ShieldCheck className="w-3 h-3" />
              )}
              {account}
            </span>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-widest text-slate-500 mb-1">KYC</div>
            <span
              className={cn(
                "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ring-1",
                KYC_TONE[kyc] ?? "bg-slate-500/15 text-slate-300 ring-slate-500/40",
              )}
            >
              {kyc}
            </span>
          </div>
        </div>

        {/* Wallet */}
        <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <Wallet className="w-3.5 h-3.5 text-emerald-300" />
            <span className="text-[11px] uppercase tracking-wider text-slate-400">
              Wallet
            </span>
          </div>
          <span className="text-sm font-medium text-slate-100">
            {money(balance, currency)}
          </span>
        </div>
        {user?.level !== undefined && (
          <div className="mt-1.5 text-[11px] text-slate-500">
            Level {user.level}
          </div>
        )}
      </div>

      {/* Ticket controls */}
      <div className="p-4 border-b border-slate-800 space-y-3">
        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-500 mb-1.5">
            Status
          </div>
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
          </div>
        </div>

        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-500 mb-1.5">
            Change status
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                disabled={busy !== null || opt.value === ticket.status}
                onClick={() => void handleStatus(opt.value)}
                className="text-xs px-2 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed text-slate-200 ring-1 ring-slate-800"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-500 mb-1.5">
            Assignment
          </div>
          {isMine ? (
            <div className="text-xs text-emerald-300 inline-flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" /> Assigned to you
            </div>
          ) : (
            <button
              disabled={busy !== null}
              onClick={() => void handleAssign()}
              className="w-full text-xs px-3 py-2 rounded-md bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white inline-flex items-center justify-center gap-1.5"
            >
              {busy === "assign" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UserCheck className="w-3.5 h-3.5" />
              )}
              Claim ticket
            </button>
          )}
        </div>
      </div>

      {/* Ticket meta */}
      <div className="p-4 space-y-2 text-xs text-slate-400">
        <div>
          <span className="text-slate-500">Ticket id</span>
          <div className="font-mono text-[11px] text-slate-300 break-all">{ticket.id}</div>
        </div>
        <div>
          <span className="text-slate-500">Source</span>
          <div className="text-slate-300">{ticket.source}</div>
        </div>
        {ticket.category && (
          <div>
            <span className="text-slate-500">Category</span>
            <div className="text-slate-300">{ticket.category}</div>
          </div>
        )}
        <div>
          <span className="text-slate-500">Created</span>
          <div className="text-slate-300" title={fullTime(ticket.created_at)}>
            {relativeTime(ticket.created_at)}
          </div>
        </div>
        <div>
          <span className="text-slate-500">Last message</span>
          <div className="text-slate-300" title={fullTime(ticket.last_message_at)}>
            {relativeTime(ticket.last_message_at)}
          </div>
        </div>
      </div>
    </aside>
  );
}
