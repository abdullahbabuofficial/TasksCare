import { getSupabase } from "@/lib/supabase";

export interface CannedResponse {
  id: string;
  owner_id: string | null;
  shortcut: string;
  title: string;
  body: string;
  created_at: string;
  updated_at: string;
}

const COLS = "id,owner_id,shortcut,title,body,created_at,updated_at";

export async function listCannedResponses(): Promise<CannedResponse[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("support_canned_responses")
    .select(COLS)
    .order("owner_id", { ascending: false, nullsFirst: false })
    .order("title", { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as CannedResponse[];
}

export async function createCannedResponse(params: {
  shortcut: string;
  title: string;
  body: string;
  shared?: boolean;
  ownerId: string;
}): Promise<CannedResponse> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from("support_canned_responses")
    .insert({
      shortcut: params.shortcut.trim(),
      title: params.title.trim(),
      body: params.body,
      owner_id: params.shared ? null : params.ownerId,
    })
    .select(COLS)
    .single();
  if (error) throw error;
  return data as CannedResponse;
}

export async function deleteCannedResponse(id: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.from("support_canned_responses").delete().eq("id", id);
  if (error) throw error;
}

/** Substitute simple {{customer_name}} / {{ticket_subject}} placeholders. */
export function applyCannedTemplate(
  body: string,
  ctx: { customerName?: string | null; ticketSubject?: string | null },
): string {
  return body
    .replaceAll("{{customer_name}}", ctx.customerName?.trim() || "there")
    .replaceAll("{{ticket_subject}}", ctx.ticketSubject?.trim() || "");
}
