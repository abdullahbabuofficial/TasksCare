import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicAnonKey, supabaseUrl } from "../supabase/config";

let _client: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient {
  if (!_client) {
    _client = createClient(supabaseUrl, publicAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // PKCE + detectSessionInUrl let the Google OAuth redirect complete the
        // sign-in automatically when the user lands back on the app.
        flowType: "pkce",
        detectSessionInUrl: true,
      },
    });
  }
  return _client;
}
