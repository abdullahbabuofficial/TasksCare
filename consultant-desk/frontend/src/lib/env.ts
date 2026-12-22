/**
 * Env helpers for the consultant desk.
 *
 * The desk shares a Supabase project with the main TasksCare app, but it
 * runs on its own origin (e.g. `support.taskscare.com`) with its own env
 * variables. We fail loudly in production if either value is missing or
 * invalid so a misconfigured deploy does not silently fall back to the wrong
 * project.
 */

const isDev = import.meta.env.DEV === true;

const DEV_FALLBACK_URL = "https://zrkulovinrubcegrnxwv.supabase.co";
const DEV_FALLBACK_ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0";

const PLACEHOLDER_RE =
  /(your[-_]?project|your[-_]?supabase|your[-_]?anon|placeholder|replace[-_]?me|changeme|example\.com|[<>])/i;

const LOCALHOST_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function readEnv(name: string, devFallback?: string): string {
  const v = (import.meta.env as Record<string, string | undefined>)[name]?.trim();
  if (v && v.length > 0) return v;
  if (isDev && devFallback) {
    console.warn(`[env] ${name} not set, using dev fallback`);
    return devFallback;
  }
  throw new Error(
    `[env] Missing required env var ${name}. Set it in Cloudflare Pages or your local .env.local.`,
  );
}

function validateSupabaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || PLACEHOLDER_RE.test(trimmed)) {
    throw new Error(
      `[env] Invalid VITE_SUPABASE_URL: placeholder or empty value is not allowed.`,
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`[env] Invalid VITE_SUPABASE_URL: must be a valid URL.`);
  }
  const isHttps = parsed.protocol === "https:";
  const isLocalHttp =
    parsed.protocol === "http:" && LOCALHOST_HOSTS.has(parsed.hostname.toLowerCase());
  if (!isHttps && !isLocalHttp) {
    throw new Error(
      `[env] Invalid VITE_SUPABASE_URL: must use https: (or http: for localhost).`,
    );
  }
  return trimmed.replace(/\/+$/, "");
}

function validateSupabaseAnonKey(raw: string): string {
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length < 20 ||
    /\s/.test(trimmed) ||
    PLACEHOLDER_RE.test(trimmed)
  ) {
    throw new Error(
      `[env] Invalid VITE_SUPABASE_ANON_KEY: must be a valid non-placeholder Supabase anon key.`,
    );
  }
  return trimmed;
}

export const SUPABASE_URL = validateSupabaseUrl(
  readEnv("VITE_SUPABASE_URL", DEV_FALLBACK_URL),
);
export const SUPABASE_ANON_KEY = validateSupabaseAnonKey(
  readEnv("VITE_SUPABASE_ANON_KEY", DEV_FALLBACK_ANON),
);
