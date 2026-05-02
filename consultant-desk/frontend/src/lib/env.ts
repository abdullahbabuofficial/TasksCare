/**
 * Env helpers for the consultant desk.
 *
 * The desk shares a Supabase project with the main TasksCare app, but it
 * runs on its own origin (e.g. `support.taskscare.com`) with its own env
 * variables. We fail loudly in production if either value is missing so
 * a misconfigured deploy does not silently fall back to the wrong project.
 */

const isDev = import.meta.env.DEV === true;

const DEV_FALLBACK_URL = "https://zrkulovinrubcegrnxwv.supabase.co";
const DEV_FALLBACK_ANON =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0";

function readEnv(name: string, devFallback?: string): string {
  const v = (import.meta.env as Record<string, string | undefined>)[name];
  if (v && v.length > 0) return v;
  if (isDev && devFallback) {
    console.warn(`[env] ${name} not set, using dev fallback`);
    return devFallback;
  }
  throw new Error(
    `[env] Missing required env var ${name}. Set it in Cloudflare Pages or your local .env.local.`,
  );
}

export const SUPABASE_URL = readEnv("VITE_SUPABASE_URL", DEV_FALLBACK_URL).replace(/\/$/, "");
export const SUPABASE_ANON_KEY = readEnv("VITE_SUPABASE_ANON_KEY", DEV_FALLBACK_ANON);
