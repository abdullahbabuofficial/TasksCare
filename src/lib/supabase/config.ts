/**
 * Supabase client config from Vite env.
 *
 * Production builds MUST set both VITE_SUPABASE_URL (or VITE_SUPABASE_PROJECT_ID)
 * and VITE_SUPABASE_ANON_KEY. Missing values throw at module load so a
 * misconfigured deploy fails loudly instead of silently talking to the wrong project.
 *
 * In dev (`import.meta.env.DEV === true`) we fall back to documented defaults so
 * a fresh `npm run dev` works out of the box. Never set the service-role key here.
 */

const DEV_FALLBACK_PROJECT_ID = "zrkulovinrubcegrnxwv";
const DEV_FALLBACK_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0";

const isDev = import.meta.env.DEV === true;

function isPlaceholderValue(value: string): boolean {
  return /<[^>]+>|\b(your|placeholder|project-id|anon-key|supabase-url)\b/i.test(value.trim());
}

function isValidSupabaseUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    if (
      isDev &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return parsed.protocol === "https:" && parsed.hostname.endsWith(".supabase.co");
  } catch {
    return false;
  }
}

function isValidAnonKey(value: string): boolean {
  const trimmed = value.trim();
  const isJwt = trimmed.startsWith("eyJ") && trimmed.split(".").length === 3;
  const isPublishable =
    trimmed.startsWith("sb_publishable_") && trimmed.length > "sb_publishable_".length;
  return isJwt || isPublishable;
}

function normalizeBaseUrl(url: string): string {
  return url.replace(/\/$/, "");
}

function requireEnv(
  name: string,
  value: string | undefined,
  devFallback?: string,
  isValid: (value: string) => boolean = (v) => v.length > 0,
): string {
  if (value && value.length > 0 && !isPlaceholderValue(value) && isValid(value)) {
    return value;
  }
  if (isDev && devFallback) {
    console.warn(
      `[supabase/config] ${name} is not set; using dev fallback. Set it in .env for any non-dev build.`,
    );
    return devFallback;
  }
  throw new Error(
    `[supabase/config] Missing required env var ${name}. ` +
      `Set it in your hosting environment (e.g. Cloudflare Pages → Settings → Environment Variables).`,
  );
}

function resolveSupabaseUrl(): string {
  const fromEnv = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  if (fromEnv && fromEnv.length > 0 && !isPlaceholderValue(fromEnv) && isValidSupabaseUrl(fromEnv)) {
    return normalizeBaseUrl(fromEnv);
  }
  const projectIdEnv = import.meta.env.VITE_SUPABASE_PROJECT_ID as string | undefined;
  const projectId = requireEnv(
    "VITE_SUPABASE_URL or VITE_SUPABASE_PROJECT_ID",
    projectIdEnv,
    isDev ? DEV_FALLBACK_PROJECT_ID : undefined,
  );
  return `https://${projectId}.supabase.co`;
}

export const supabaseUrl = resolveSupabaseUrl();

export const projectId = (() => {
  const fromEnv = import.meta.env.VITE_SUPABASE_PROJECT_ID as string | undefined;
  if (fromEnv && fromEnv.length > 0) {
    return fromEnv;
  }
  try {
    return new URL(supabaseUrl).hostname.split(".")[0] || "";
  } catch {
    return "";
  }
})();

export const publicAnonKey = requireEnv(
  "VITE_SUPABASE_ANON_KEY",
  import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined,
  isDev ? DEV_FALLBACK_ANON_KEY : undefined,
  isValidAnonKey,
);

const EDGE_SLUG = "make-server-83992acc";
const PASSWORD_RESET_EDGE_SLUG = "password-reset-83992acc";

/** Base path for the deployed Edge Function (Hono) app. */
export const edgeFunctionBase = `${supabaseUrl}/functions/v1/${EDGE_SLUG}`;
export const passwordResetFunctionBase = `${supabaseUrl}/functions/v1/${PASSWORD_RESET_EDGE_SLUG}`;

export const authFetchHeaders: HeadersInit = {
  "Content-Type": "application/json",
  Authorization: `Bearer ${publicAnonKey}`,
};

export function edgeAuthUrl(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${edgeFunctionBase}${p}`;
}

export function passwordResetAuthUrl(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${passwordResetFunctionBase}${p}`;
}

export const useSupabaseRemoteData = import.meta.env.VITE_USE_SUPABASE_DATA === "true";
