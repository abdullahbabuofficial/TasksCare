import { useEffect, useRef, useState } from "react";
import { Check, Copy, Loader2, ShieldCheck, ShieldX, UserCheck, Wallet } from "lucide-react";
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
  className?: string;
  embedded?: boolean;
}

export function TicketSidebar({
  ticket,
  user,
  meId,
  onChanged,
  className,
  embedded = false,
}: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const isMine = ticket.assignee_id === meId;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(ticket.id);
      setCopiedId(true);
      toast.success("Ticket ID copied.");
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      toast.error("Couldn't copy ticket ID.");
    }
  }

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

  const content = (
    <>
      {embedded && (
        <div className="p-4 border-b border-[#1c2541] lg:hidden">
          <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-1">
            Subject
          </div>
          <div className="text-sm font-medium text-slate-100 break-words">
            {ticket.subject}
          </div>
        </div>
      )}

      {/* Customer block */}
      <div className="p-4 border-b border-[#1c2541]">
        <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-2.5">Customer</div>
        <div className="flex items-center gap-3">
          <Avatar
            name={user?.full_name}
            email={user?.email}
            src={user?.avatar_url}
            size={44}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="text-sm font-medium text-slate-100 truncate">
                {user?.full_name || "Unknown user"}
              </div>
              {user?.level !== undefined && (
                <span className="shrink-0 inline-flex items-center h-5 px-1.5 rounded-full text-[11px] leading-none font-semibold tabular-nums bg-blue-500/15 text-blue-200 ring-1 ring-blue-400/35">
                  Lv.{user.level}
                </span>
              )}
            </div>
            <div className="text-xs text-slate-400 truncate mt-0.5">{user?.email ?? "—"}</div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400 mt-0.5">
              {user?.role ?? "—"} · joined {joinedOn(user?.created_at)}
            </div>
          </div>
        </div>

        {/* Account + KYC chips */}
        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-1">
              Account
            </div>
            <span
              className={cn(
                "inline-flex items-center gap-1 h-5 px-2 rounded-full text-[11px] leading-none font-medium ring-1",
                ACCOUNT_TONE[account] ?? "bg-slate-500/15 text-slate-300 ring-slate-500/40",
              )}
            >
              {account === "suspended" ? (
                <ShieldX className="w-3 h-3" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
              )}
              {account}
            </span>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-1">KYC</div>
            <span
              className={cn(
                "inline-flex items-center h-5 px-2 rounded-full text-[11px] leading-none font-medium ring-1",
                KYC_TONE[kyc] ?? "bg-slate-500/15 text-slate-300 ring-slate-500/40",
              )}
            >
              {kyc}
            </span>
          </div>
        </div>

        {/* Wallet */}
        <div className="mt-3 flex items-center justify-between rounded-xl border border-[#1c2541] bg-[#131d33] px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Wallet className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
            <span className="text-[11px] uppercase tracking-wider text-slate-400">
              Wallet
            </span>
          </div>
          <span className="text-sm font-semibold tabular-nums text-slate-100">
            {money(balance, currency)}
          </span>
        </div>
      </div>

      {/* Ticket controls */}
      <div className="p-4 border-b border-[#1c2541] space-y-3.5">
        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-1.5">
            Status
          </div>
          <div className="flex flex-wrap gap-1.5">
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
          </div>
        </div>

        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-1.5">
            Change status
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {STATUS_OPTIONS.map((opt) => {
              const active = opt.value === ticket.status;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  disabled={busy !== null}
                  onClick={() => void handleStatus(opt.value)}
                  className={cn(
                    "min-h-11 [@media(pointer:fine)]:min-h-8 text-xs px-2.5 py-1.5 rounded-lg ring-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400",
                    opt.value === "closed" && "col-span-2",
                    active
                      ? "bg-blue-500/15 text-blue-200 ring-blue-400/40 font-medium"
                      : "bg-[#131d33] hover:bg-[#1a2440] text-slate-200 ring-[#2d3b5e]",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-1.5">
            Assignment
          </div>
          {isMine ? (
            <div className="text-xs font-medium text-emerald-300 inline-flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" /> Assigned to you
            </div>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleAssign()}
              className="w-full min-h-11 [@media(pointer:fine)]:min-h-9 text-xs font-medium px-3 py-2 rounded-lg bg-[#0057d9] hover:bg-[#1a6ef0] disabled:opacity-50 text-white inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              {busy === "assign" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              Claim ticket
            </button>
          )}
        </div>
      </div>

      {/* Ticket meta */}
      <div className="p-4 space-y-2.5 text-xs text-slate-400">
        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-1">
            Ticket ID
          </div>
          <button
            type="button"
            onClick={() => void handleCopyId()}
            aria-label="Copy ticket ID"
            title="Copy ticket ID"
            className="group w-full min-h-11 [@media(pointer:fine)]:min-h-8 flex items-center justify-between gap-2 rounded-lg border border-[#1c2541] bg-[#131d33] hover:bg-[#1a2440] hover:border-[#2d3b5e] px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <span className="font-mono text-[11px] text-slate-200 break-all">{ticket.id}</span>
            {copiedId ? (
              <Check className="w-3.5 h-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
            ) : (
              <Copy
                className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-slate-200"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-0.5">Source</div>
          <div className="text-slate-200">{ticket.source}</div>
        </div>
        {ticket.category && (
          <div>
            <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-0.5">
              Category
            </div>
            <div className="text-slate-200">{ticket.category}</div>
          </div>
        )}
        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-0.5">Created</div>
          <div className="text-slate-200 tabular-nums" title={fullTime(ticket.created_at)}>
            {relativeTime(ticket.created_at)}
          </div>
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-widest text-slate-400 mb-0.5">
            Last message
          </div>
          <div className="text-slate-200 tabular-nums" title={fullTime(ticket.last_message_at)}>
            {relativeTime(ticket.last_message_at)}
          </div>
        </div>
      </div>
    </>
  );

  if (embedded) {
    return (
      <div
        className={cn(
          "flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#0f1729]",
          className,
        )}
      >
        {content}
      </div>
    );
  }

  return (
    <aside
      aria-label="Ticket details"
      className={cn(
        "hidden xl:flex xl:flex-col w-80 shrink-0 border-l border-[#1c2541] bg-[#0f1729] overflow-y-auto",
        className,
      )}
    >
      {content}
    </aside>
  );
}
