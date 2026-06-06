import { getSupabase } from "@/lib/supabase";
import type { ProfileLite } from "@/types/support";

const PROFILE_COLS =
  "id,email,full_name,role,avatar_url,status,kyc_status,wallet_usd,wallet_bdt,currency,level,created_at";

// Customer profiles are read through the consultant-safe `support_ticket_users`
// view (only ticket-holders, only desk-rendered columns — no KYC document URLs
// or payment details). The consultant's own profile is still read directly from
// `profiles` via the profiles_select_own policy.
const CUSTOMER_PROFILE_SOURCE = "support_ticket_users";

export async function getMyProfile(): Promise<ProfileLite | null> {
  const sb = getSupabase();
  const {
    data: { user },
    error: userErr,
  } = await sb.auth.getUser();
  if (userErr || !user) return null;
  const { data, error } = await sb
    .from("profiles")
    .select(PROFILE_COLS)
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  return (data as ProfileLite) ?? null;
}

export async function getProfile(id: string): Promise<ProfileLite | null> {
  if (!id) return null;
  const sb = getSupabase();
  const { data, error } = await sb
    .from(CUSTOMER_PROFILE_SOURCE)
    .select(PROFILE_COLS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as ProfileLite) ?? null;
}

export async function getProfilesByIds(
  ids: readonly string[],
): Promise<Record<string, ProfileLite>> {
  if (ids.length === 0) return {};
  const sb = getSupabase();
  const unique = Array.from(new Set(ids));
  const { data, error } = await sb.from(CUSTOMER_PROFILE_SOURCE).select(PROFILE_COLS).in("id", unique);
  if (error) throw error;
  const map: Record<string, ProfileLite> = {};
  for (const row of data ?? []) {
    map[(row as ProfileLite).id] = row as ProfileLite;
  }
  return map;
}
