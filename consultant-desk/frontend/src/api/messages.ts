import { getSupabase } from "@/lib/supabase";
import type { SupportMessage } from "@/types/support";

const MSG_COLS = "id,ticket_id,author_id,author_role,body,internal,created_at";

export async function listMessages(ticketId: string): Promise<SupportMessage[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("support_messages")
    .select(MSG_COLS)
    .eq("ticket_id", ticketId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []) as SupportMessage[];
}

export async function postMessage(params: {
  ticketId: string;
  authorId: string;
  body: string;
  internal: boolean;
}): Promise<SupportMessage> {
  const sb = getSupabase();
  const trimmed = params.body.trim();
  if (!trimmed) throw new Error("Message body is empty");
  if (trimmed.length > 10_000) throw new Error("Message too long (10000 char limit)");

  const { data, error } = await sb
    .from("support_messages")
    .insert({
      ticket_id: params.ticketId,
      author_id: params.authorId,
      author_role: "consultant",
      body: trimmed,
      internal: params.internal,
    })
    .select(MSG_COLS)
    .single();
  if (error) throw error;
  return data as SupportMessage;
}
