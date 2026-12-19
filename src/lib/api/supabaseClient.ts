import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicAnonKey, supabaseUrl } from "../supabase/config";

const REMEMBER_ME_STORAGE_KEY = "tc_remember_me";

let _client: SupabaseClient | null = null;
let _rememberMeFallback: boolean | null = null;

export function setRememberMePreference(remember: boolean): void {
  if (typeof window === "undefined") {
    _rememberMeFallback = remember;
    return;
  }
  try {
    window.localStorage.setItem(REMEMBER_ME_STORAGE_KEY, remember ? "true" : "false");
    _rememberMeFallback = null;
  } catch {
    // Private browsing or blocked storage — preserve preference in memory for this tab.
    _rememberMeFallback = remember;
  }
}

export function getRememberMePreference(): boolean {
  if (_rememberMeFallback !== null) return _rememberMeFallback;
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(REMEMBER_ME_STORAGE_KEY);
    if (raw === "false") return false;
    if (raw === "true") return true;
    return true;
  } catch {
    return true;
  }
}

const authStorage: Pick<Storage, "getItem" | "setItem" | "removeItem"> = {
  getItem(key: string): string | null {
    if (typeof window === "undefined") return null;
    try {
      const localValue = window.localStorage.getItem(key);
      if (localValue !== null) return localValue;
    } catch {
      // Ignore storage access errors in private browsing / restricted contexts.
    }
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },

  setItem(key: string, value: string): void {
    if (typeof window === "undefined") return;
    if (getRememberMePreference()) {
      try {
        window.localStorage.setItem(key, value);
        try {
          window.sessionStorage.removeItem(key);
        } catch {
          // Ignore secondary cleanup error.
        }
        return;
      } catch {
        // Fall through to sessionStorage if localStorage is unavailable or full.
      }
    }
    try {
      window.sessionStorage.setItem(key, value);
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore secondary cleanup error.
      }
    } catch {
      // Ignore storage access errors in private browsing / restricted contexts.
    }
  },

  removeItem(key: string): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage access errors.
    }
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore storage access errors.
    }
  },
};

export function getSupabaseBrowserClient(): SupabaseClient {
  if (!_client) {
    _client = createClient(supabaseUrl, publicAnonKey, {
      auth: {
        storage: authStorage,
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
