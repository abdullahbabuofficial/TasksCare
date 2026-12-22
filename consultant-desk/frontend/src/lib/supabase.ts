import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

interface SafeStorageAdapter {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

/**
 * Defensive localStorage wrapper so private browsing / restricted storage
 * environments fall back to in-memory storage instead of crashing startup.
 */
function createSafeStorage(): SafeStorageAdapter {
  const memory = new Map<string, string>();
  return {
    getItem(key) {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          return window.localStorage.getItem(key);
        }
      } catch {
        // Fall through to in-memory store
      }
      return memory.get(key) ?? null;
    },
    setItem(key, value) {
      memory.set(key, value);
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(key, value);
        }
      } catch {
        // Best-effort; keep value in memory
      }
    },
    removeItem(key) {
      memory.delete(key);
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.removeItem(key);
        }
      } catch {
        // Best-effort
      }
    },
  };
}

let _client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!_client) {
    _client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: "taskscare.consultant.session",
        storage: createSafeStorage(),
      },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return _client;
}
