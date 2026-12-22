import { getSupabaseBrowserClient } from "./api/supabaseClient";
import { getRuntimeConsultantDeskUrl } from "./siteUrl";

// Opens the consultant desk in a new tab, carrying the current Supabase session
// via the URL fragment (#) so the same login is reused. The fragment is never
// sent to a server or included in the Referer header; the desk consumes and
// strips it on arrival. Falls back to a plain open if there is no session.
export async function openConsultantDesk(): Promise<void> {
  const sb = getSupabaseBrowserClient();
  const { data } = await sb.auth.getSession();
  const s = data.session;
  const base = getRuntimeConsultantDeskUrl();
  if (!s?.access_token || !s?.refresh_token) {
    window.open(base, "_blank", "noopener,noreferrer");
    return;
  }
  const frag = new URLSearchParams({ sso: "1", access_token: s.access_token, refresh_token: s.refresh_token });
  window.open(`${base}/#${frag.toString()}`, "_blank", "noopener,noreferrer");
}
