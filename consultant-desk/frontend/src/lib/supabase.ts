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
      if (memory.has(key)) {
        return memory.get(key) ?? null;
      }
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          return window.localStorage.getItem(key);
        }
      } catch {
        // Fall through to null when storage is unavailable
      }
      return null;
    },
    setItem(key, value) {
      try {
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(key, value);
          memory.delete(key);
          return;
        }
      } catch {
        // Fall back to in-memory store when storage is read-only or unavailable
      }
      memory.set(key, value);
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
