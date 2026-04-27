import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicAnonKey, supabaseUrl } from "../supabase/config";

let _client: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient {
  if (!_client) {
    _client = createClient(supabaseUrl, publicAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return _client;
}
