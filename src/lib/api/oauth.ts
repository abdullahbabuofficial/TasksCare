import { buildFullPath } from "@/lib/spaRouteMeta";
import { getSupabaseBrowserClient } from "./supabaseClient";

/**
 * Starts the Google OAuth flow. Supabase redirects to Google, then back to the
 * app `/sign-in` route (inside `AppProvider`), where `detectSessionInUrl` (PKCE)
 * completes the sign-in and the AppContext auth listener picks up the new session.
 * First-time Google users are provisioned automatically by the `handle_new_user`
 * DB trigger (profile, wallet, referral code). Returns an error message only if
 * the redirect could not be initiated; on success the page navigates away to Google.
 */
export async function signInWithGoogle(): Promise<{ error: string | null }> {
  const sb = getSupabaseBrowserClient();
  const { error } = await sb.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}${buildFullPath("/sign-in")}`,
      queryParams: { prompt: "select_account" },
    },
  });
  return { error: error ? error.message : null };
}
