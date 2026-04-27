/**
 * Supabase client config from Vite env, with dev fallbacks (never use service role here).
 * Set VITE_SUPABASE_URL or VITE_SUPABASE_PROJECT_ID + VITE_SUPABASE_ANON_KEY in .env
 */

const DEFAULT_PROJECT_ID = "zrkulovinrubcegrnxwv";
const DEFAULT_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0";

function normalizeBaseUrl(url: string): string {
  return url.replace(/\/$/, "");
}

function resolveSupabaseUrl(): string {
  const fromEnv = import.meta.env.VITE_SUPABASE_URL;
  if (fromEnv) {
    return normalizeBaseUrl(fromEnv);
  }
  const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID || DEFAULT_PROJECT_ID;
  return `https://${projectId}.supabase.co`;
}

export const supabaseUrl = resolveSupabaseUrl();
export const projectId =
  import.meta.env.VITE_SUPABASE_PROJECT_ID ||
  (() => {
    try {
      return new URL(supabaseUrl).hostname.split(".")[0] || DEFAULT_PROJECT_ID;
    } catch {
      return DEFAULT_PROJECT_ID;
    }
  })();

export const publicAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_ANON_KEY;

const EDGE_SLUG = "make-server-83992acc";

/** Base path for the deployed Edge Function (Hono) app. */
export const edgeFunctionBase = `${supabaseUrl}/functions/v1/${EDGE_SLUG}`;

export const authFetchHeaders: HeadersInit = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${publicAnonKey}`,
};

export function edgeAuthUrl(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${edgeFunctionBase}${p}`;
}

export const useSupabaseRemoteData = import.meta.env.VITE_USE_SUPABASE_DATA === "true";
