import { getSupabase } from "@/lib/supabase";
import type { InboxFilter, SupportTicket } from "@/types/support";

const TICKET_COLS =
  "id,user_id,subject,category,priority,status,source,assignee_id,created_at,updated_at,last_message_at";

export async function listTickets(
  filter: InboxFilter,
  consultantId: string,
): Promise<SupportTicket[]> {
  const sb = getSupabase();
  let q = sb
    .from("support_tickets")
    .select(TICKET_COLS)
    .order("last_message_at", { ascending: false })
    .limit(200);

  if (filter === "mine") {
    q = q.eq("assignee_id", consultantId);
  } else if (filter === "unassigned") {
    q = q.is("assignee_id", null);
  }

  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as SupportTicket[];
}

export async function getInboxCounts(
  consultantId: string,
): Promise<Record<InboxFilter, number>> {
  const sb = getSupabase();
  const [mineRes, unassignedRes, allRes] = await Promise.all([
    sb
      .from("support_tickets")
      .select("id", { count: "exact", head: true })
      .eq("assignee_id", consultantId),
    sb
      .from("support_tickets")
      .select("id", { count: "exact", head: true })
      .is("assignee_id", null),
    sb.from("support_tickets").select("id", { count: "exact", head: true }),
  ]);

  if (mineRes.error) throw mineRes.error;
  if (unassignedRes.error) throw unassignedRes.error;
  if (allRes.error) throw allRes.error;

  return {
    mine: mineRes.count ?? 0,
    unassigned: unassignedRes.count ?? 0,
    all: allRes.count ?? 0,
  };
}

export async function getTicket(id: string): Promise<SupportTicket | null> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("support_tickets")
    .select(TICKET_COLS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as SupportTicket) ?? null;
}

export async function assignToMe(ticketId: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc("consultant_assign_ticket", { p_ticket: ticketId });
  if (error) throw error;
}

export async function setStatus(ticketId: string, status: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.rpc("consultant_set_ticket_status", {
    p_ticket: ticketId,
    p_status: status,
  });
  if (error) throw error;
}
