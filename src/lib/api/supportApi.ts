/**
 * User-facing support API.
 *
 * Wraps the `support_tickets` / `support_messages` tables and the three
 * SECURITY DEFINER RPCs from `supabase/migrations/20260502204000_*`.
 *
 * RLS handles authorization on every query — users only see their own
 * tickets and never see internal consultant notes (`internal = true`).
 *
 * Companion: `src/app/components/SupportChatDialog.tsx` (UI) and the
 * standalone consultant desk in `consultant-desk/frontend` (operator UI).
 */

import { getSupabaseBrowserClient } from "./supabaseClient";

export type SupportTicketStatus =
  | "open"
  | "pending_user"
  | "pending_staff"
  | "resolved"
  | "closed";

export type SupportTicketPriority = "low" | "normal" | "high" | "urgent";

export interface SupportTicket {
  id: string;
  user_id: string;
  subject: string;
  category: string | null;
  priority: SupportTicketPriority | string;
  status: SupportTicketStatus | string;
  source: string;
  assignee_id: string | null;
  created_at: string;
  updated_at: string;
  last_message_at: string;
}

export interface SupportMessage {
  id: string;
  ticket_id: string;
  author_id: string | null;
  author_role: "user" | "consultant" | "system" | string;
  body: string;
  internal: boolean;
  created_at: string;
}

const TICKET_COLS =
  "id,user_id,subject,category,priority,status,source,assignee_id,created_at,updated_at,last_message_at";
const MSG_COLS = "id,ticket_id,author_id,author_role,body,internal,created_at";

export async function listMyTickets(): Promise<SupportTicket[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("support_tickets")
    .select(TICKET_COLS)
    .order("last_message_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as SupportTicket[];
}

export async function listSupportMessages(ticketId: string): Promise<SupportMessage[]> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("support_messages")
    .select(MSG_COLS)
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as SupportMessage[];
}

export async function postUserMessage(params: {
  ticketId: string;
  authorId: string;
  body: string;
}): Promise<SupportMessage> {
  const trimmed = params.body.trim();
  if (!trimmed) throw new Error("Message body is empty");
  if (trimmed.length > 10_000) throw new Error("Message too long");

  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb
    .from("support_messages")
    .insert({
      ticket_id: params.ticketId,
      author_id: params.authorId,
      author_role: "user",
      body: trimmed,
      internal: false,
    })
    .select(MSG_COLS)
    .single();
  if (error) throw error;
  return data as SupportMessage;
}

/**
 * Atomic ticket creation. Runs the `create_support_ticket` RPC which
 * inserts the ticket row + first user message in a single transaction
 * server-side. Returns the new ticket id.
 */
export async function createSupportTicket(params: {
  subject: string;
  body: string;
  category?: string | null;
  priority?: SupportTicketPriority;
}): Promise<string> {
  const sb = getSupabaseBrowserClient();
  const { data, error } = await sb.rpc("create_support_ticket", {
    p_subject: params.subject.trim(),
    p_body: params.body.trim(),
    p_category: params.category?.trim() || null,
    p_priority: params.priority ?? "normal",
  });
  if (error) throw error;
  if (typeof data !== "string") throw new Error("Unexpected RPC response");
  return data;
}

/**
 * Mark a ticket as resolved from the user's side. The user UPDATE policy
 * only allows transitions from open/pending_*; closing a resolved ticket
 * is an operator action.
 */
export async function resolveMyTicket(ticketId: string): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb
    .from("support_tickets")
    .update({ status: "resolved" })
    .eq("id", ticketId);
  if (error) throw error;
}
