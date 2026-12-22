import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";
import * as kv from "./kv_store.ts";
const EDGE_SLUG = "make-server-83992acc";
const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// Prevent MIME-type sniffing on all Edge responses
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
});

// CORS: production = www + apex taskscare.com (and other product domains as needed), e.g.
// CORS_ALLOWED_ORIGINS="https://www.taskscare.com,https://taskscare.com,http://localhost:5180,http://localhost:5181,http://localhost:5182"
// Omit for dev (*); in production list every web origin that calls this Edge function.
const corsOrigins =
  Deno.env
    .get("CORS_ALLOWED_ORIGINS")
    ?.split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== "*") ?? [];
const isDeployedEdge = !!Deno.env.get("DENO_DEPLOYMENT_ID");

app.use(
  "/*",
  cors({
    origin: (origin) => {
      if (corsOrigins.length === 0) {
        if (isDeployedEdge) {
          console.warn("[cors] CORS_ALLOWED_ORIGINS not set in deployed edge — refusing all origins");
          return "";
        }
        return "*"; // local dev only
      }
      if (!origin) {
        return "";
      }
      if (corsOrigins.includes(origin)) {
        return origin;
      }
      return "";
    },
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// ─── Helper Functions ─────────────────────────────────────────────────────────

// Generate unbiased random 6-digit OTP using CSPRNG with rejection sampling
function generateOTP(): string {
  const range = 900_000; // 100000..999999 inclusive
  const maxUnbiased = Math.floor(0x1_0000_0000 / range) * range;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxUnbiased) {
      return String(100_000 + (buf[0] % range));
    }
  }
}

function generateHexToken(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array | null {
  if (typeof hex !== "string" || hex.length === 0 || hex.length % 2 !== 0) {
    return null;
  }
  if (!/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const bytesA = hexToBytes(a);
  const bytesB = hexToBytes(b);
  if (!bytesA || !bytesB || bytesA.length !== bytesB.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

async function parseJsonBody(
  c: { req: { json: () => Promise<unknown> } },
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false }> {
  try {
    const parsed = await c.req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false };
    }
    return { ok: true, body: parsed as Record<string, unknown> };
  } catch {
    return { ok: false };
  }
}

const SAFE_REGISTRATION_METADATA_STRING_KEYS: Record<string, number> = {
  name: 120,
  phone: 40,
  country: 80,
  city: 80,
  address: 240,
  gender: 32,
  date_of_birth: 32,
  document_type: 40,
  referralCode: 40,
};

function sanitizeRegistrationMetadata(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return out;
  }
  const record = raw as Record<string, unknown>;
  for (const [key, maxLen] of Object.entries(SAFE_REGISTRATION_METADATA_STRING_KEYS)) {
    const val = record[key];
    if (typeof val === "string") {
      const trimmed = val.trim().slice(0, maxLen);
      if (trimmed) {
        out[key] = trimmed;
      }
    }
  }
  return out;
}

async function writeAuditLog(
  admin: ReturnType<typeof createClient>,
  entry: {
    actor_id: string;
    action: string;
    target_table: string;
    target_id?: string;
    details: Record<string, unknown>;
  },
  contextLabel: string,
): Promise<void> {
  try {
    const { error: auditError } = await admin.from("audit_log").insert(entry);
    if (auditError) {
      console.warn(`[audit_log] Failed to write ${contextLabel}:`, auditError);
    }
  } catch (auditError) {
    console.warn(`[audit_log] Exception while writing ${contextLabel}:`, auditError);
  }
}

function generateReferralCode(): string {
  return `U${crypto.randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
}

async function insertProfileWithUniqueReferralCode(
  admin: ReturnType<typeof createClient>,
  profilePayload: Record<string, unknown>,
): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const referralCode = generateReferralCode();
    const { error } = await admin
      .from("profiles")
      .upsert({ ...profilePayload, referral_code: referralCode }, { onConflict: "id" });

    if (!error) {
      return referralCode;
    }

    if (!/referral_code/i.test(error.message)) {
      throw error;
    }
  }

  throw new Error("Could not generate a unique referral code");
}

// HMAC-SHA256 of the OTP code so we never store plaintext OTPs in the KV store.
async function hmacOtp(code: string): Promise<string> {
  const secret = Deno.env.get("OTP_HMAC_SECRET");
  if (!secret) {
    if (isDeployedEdge) {
      throw new Error("[otp] OTP_HMAC_SECRET is not set in deployed edge — refusing to operate without a secret");
    }
    console.warn("[otp] OTP_HMAC_SECRET not set — using insecure dev fallback");
  }
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret ?? "dev-fallback-secret-change-in-prod"),
    { name: "HMAC", hash: "SHA-256" },
    false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(code));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// Default "from" uses verified domain taskscare.com. Override with Edge secret EMAIL_FROM (e.g. "TaskCare <alerts@taskscare.com>").
const DEFAULT_RESEND_FROM = "TaskCare <noreply@taskscare.com>";

const MANAGED_SECRET_DEFINITIONS = [
  { name: "RESEND_API_KEY", label: "Resend API Key", category: "Email" },
  { name: "EMAIL_FROM", label: "Email From Address", category: "Email" },
  { name: "OTP_HMAC_SECRET", label: "OTP HMAC Secret", category: "Security" },
  { name: "CORS_ALLOWED_ORIGINS", label: "Edge CORS Origins", category: "Security" },
  { name: "STRIPE_SECRET_KEY", label: "Stripe Secret Key", category: "Payments" },
  { name: "STRIPE_WEBHOOK_SECRET", label: "Stripe Webhook Secret", category: "Payments" },
  { name: "TWILIO_ACCOUNT_SID", label: "Twilio Account SID", category: "SMS" },
  { name: "TWILIO_AUTH_TOKEN", label: "Twilio Auth Token", category: "SMS" },
  { name: "TWILIO_FROM_NUMBER", label: "Twilio From Number", category: "SMS" },
  { name: "VAPID_PUBLIC_KEY", label: "Web Push VAPID Public Key", category: "Push" },
  { name: "VAPID_PRIVATE_KEY", label: "Web Push VAPID Private Key", category: "Push" },
  { name: "FIREBASE_SERVER_KEY", label: "Firebase Server Key", category: "Push" },
  { name: "CLOUDINARY_URL", label: "Cloudinary URL", category: "Media" },
  { name: "TURNSTILE_SECRET_KEY", label: "Cloudflare Turnstile Secret", category: "Security" },
  { name: "SENTRY_DSN", label: "Sentry DSN", category: "Observability" },
  { name: "OPENAI_API_KEY", label: "OpenAI API Key", category: "AI" },
] as const;

const RESERVED_SECRET_NAMES = new Set([
  "MANAGEMENT_API_TOKEN",
  "SUPABASE_ACCESS_TOKEN",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_DB_URL",
  "SUPABASE_SECRET_KEYS",
  "SUPABASE_PUBLISHABLE_KEYS",
]);

// Send email via Resend API
async function sendEmailWithResend(to: string, subject: string, html: string): Promise<{ success: boolean; error?: string }> {
  const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
  const from = (Deno.env.get("EMAIL_FROM") ?? DEFAULT_RESEND_FROM).trim();

  if (!RESEND_API_KEY) {
    console.error("RESEND_API_KEY environment variable is not set");
    return { success: false, error: "Email service not configured" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error("Resend API error:", data);
      return { success: false, error: data.message || "Failed to send email" };
    }

    console.log("Email sent successfully via Resend:", data.id);
    return { success: true };
  } catch (error) {
    console.error("Error sending email via Resend:", error);
    return { success: false, error: "Failed to send email" };
  }
}

function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!url || !serviceRoleKey) {
    throw new Error("Supabase admin credentials are not configured");
  }

  return createClient(url, serviceRoleKey);
}

function getProjectRef(): string | null {
  const explicitRef = Deno.env.get("PROJECT_REF") || Deno.env.get("SUPABASE_PROJECT_REF");
  if (explicitRef) return explicitRef.trim();
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) return null;
  try {
    return new URL(url).hostname.split(".")[0] || null;
  } catch {
    return null;
  }
}

function getManagementApiToken(): string | null {
  return (
    Deno.env.get("MANAGEMENT_API_TOKEN") ||
    Deno.env.get("SUPABASE_ACCESS_TOKEN") ||
    null
  );
}

function normalizeSecretName(name: unknown): string {
  return String(name || "").trim().toUpperCase();
}

function isValidManagedSecretName(name: string): boolean {
  return /^[A-Z][A-Z0-9_]{1,63}$/.test(name) && !name.startsWith("SUPABASE_") && !RESERVED_SECRET_NAMES.has(name);
}

function getSecretDefinition(name: string) {
  return MANAGED_SECRET_DEFINITIONS.find((secret) => secret.name === name);
}

function configuredSecretNamesFromRuntime(): Set<string> {
  const names = new Set<string>();
  for (const secret of MANAGED_SECRET_DEFINITIONS) {
    if (Deno.env.get(secret.name)) {
      names.add(secret.name);
    }
  }
  return names;
}

function secretRegistryFromNames(names: Set<string>) {
  return Array.from(names)
    .sort()
    .map((name) => {
      const definition = getSecretDefinition(name);
      return {
        name,
        label: definition?.label ?? name,
        category: definition?.category ?? "Custom",
        configured: true,
        managed: Boolean(definition),
      };
    });
}

async function listProjectSecrets(): Promise<{ ok: true; names: Set<string> } | { ok: false; error: string }> {
  const token = getManagementApiToken();
  const projectRef = getProjectRef();
  if (!token || !projectRef) {
    return { ok: false, error: "Supabase Management API token or project ref is not configured" };
  }

  let response: Response;
  try {
    response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/secrets`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    console.error("Management API list secrets fetch failed:", error);
    return { ok: false, error: "Failed to reach Supabase Management API" };
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    return { ok: false, error: String(body?.message || body?.error || `Management API returned ${response.status}`) };
  }

  const data = await response.json().catch(() => []);
  const names = new Set<string>();
  if (Array.isArray(data)) {
    for (const item of data) {
      const name = normalizeSecretName((item as Record<string, unknown>)?.name);
      if (name) names.add(name);
    }
  }
  return { ok: true, names };
}

async function upsertProjectSecret(name: string, value: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = getManagementApiToken();
  const projectRef = getProjectRef();
  if (!token || !projectRef) {
    return { ok: false, error: "Secret rotation requires MANAGEMENT_API_TOKEN and project ref in the Edge runtime." };
  }

  let response: Response;
  try {
    response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/secrets`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify([{ name, value }]),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    console.error("Management API upsert secret fetch failed:", error);
    return { ok: false, error: "Failed to reach Supabase Management API" };
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    return { ok: false, error: String(body?.message || body?.error || `Management API returned ${response.status}`) };
  }

  return { ok: true };
}

async function getSuperAdminEmail(admin: ReturnType<typeof createClient>) {
  const { data: setting, error: settingError } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", "superAdminEmail")
    .maybeSingle();

  if (settingError) {
    console.error("Failed to load super admin setting:", settingError);
    return { error: { error: "Failed to verify super admin access" }, status: 500 } as const;
  }

  const superAdminEmail = normalizeEmail(setting?.value);
  if (!superAdminEmail) {
    console.error("Super Admin configuration missing: platform_settings.superAdminEmail is not set");
    return { error: { error: "Super Admin configuration missing" }, status: 500 } as const;
  }

  return { superAdminEmail } as const;
}

async function requireAdminUser(c: { req: { header: (name: string) => string | undefined } }) {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return { error: { error: "Authorization header required" }, status: 401 } as const;
  }

  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return { error: { error: "Authorization token required" }, status: 401 } as const;
  }

  const admin = getAdminClient();
  const { data: authUserData, error: authUserError } = await admin.auth.getUser(token);
  if (authUserError || !authUserData.user) {
    console.error("Invalid auth token for admin endpoint:", authUserError);
    return { error: { error: "Invalid or expired session" }, status: 401 } as const;
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role, status")
    .eq("id", authUserData.user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Failed to load profile for admin endpoint:", profileError);
    return { error: { error: "Failed to verify admin access" }, status: 500 } as const;
  }

  if (profile?.role !== "admin" || profile?.status !== "active") {
    return { error: { error: "Admin access required" }, status: 403 } as const;
  }

  return { admin, adminUserId: authUserData.user.id } as const;
}

async function requireSuperAdminUser(c: { req: { header: (name: string) => string | undefined } }) {
  const adminCheck = await requireAdminUser(c);
  if ("error" in adminCheck) {
    return adminCheck;
  }

  const { admin, adminUserId } = adminCheck;
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("email")
    .eq("id", adminUserId)
    .maybeSingle();

  if (profileError) {
    console.error("Failed to load profile for super admin endpoint:", profileError);
    return { error: { error: "Failed to verify super admin access" }, status: 500 } as const;
  }

  const superAdminResult = await getSuperAdminEmail(admin);
  if ("error" in superAdminResult && superAdminResult.error) {
    return { error: superAdminResult.error, status: superAdminResult.status } as const;
  }

  if (normalizeEmail(profile?.email) !== superAdminResult.superAdminEmail) {
    return { error: { error: "Super admin access required" }, status: 403 } as const;
  }

  return adminCheck;
}

function otpBodyCopy(purpose: string, mode: "initial" | "resend"): string {
  if (purpose === "password-reset") {
    return "You requested a password reset. Use the code below to proceed:";
  }
  if (mode === "initial") {
    return "Thank you for signing up! Use the verification code below to complete your registration:";
  }
  return "Here's your new verification code:";
}

function buildOtpEmailHtml(otp: string, purpose: string, mode: "initial" | "resend"): string {
  const year = new Date().getFullYear();
  const intro = otpBodyCopy(purpose, mode);
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TaskCare verification</title></head><body style="margin:0;font-family:system-ui,sans-serif;background:#f8fafc;padding:24px"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 2px 8px rgba(0,0,0,.06)"><h1 style="margin:0 0 8px;font-size:22px;color:#1e293b">TaskCare</h1><p style="margin:0 0 20px;color:#64748b;font-size:15px;line-height:1.5">${intro}</p><p style="margin:0 0 8px;font-size:13px;color:#64748b">Your code</p><div style="font-size:36px;font-weight:700;letter-spacing:6px;color:#1e40af;font-family:ui-monospace,monospace;padding:16px 0">${otp}</div><p style="margin:20px 0 0;font-size:13px;color:#64748b">Expires in <strong>10 minutes</strong>. If you did not request this, ignore this email.</p><p style="margin:24px 0 0;font-size:11px;color:#94a3b8">© ${year} TaskCare · Automated message</p></div></body></html>`;
}

function normalizeEmail(email: unknown): string {
  return String(email || "").trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Per-IP throttle for OTP sends. The per-email limit (60s) doesn't stop an
// attacker rotating the `email` field to email-bomb arbitrary addresses (Resend
// cost + reputation abuse); a per-IP window does. Generous enough for shared
// NAT/office IPs, tight enough to stop bulk abuse.
const IP_OTP_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const IP_OTP_MAX_SENDS = 12;

function getClientIp(c: { req: { header: (name: string) => string | undefined } }): string {
  const cfIp = c.req.header("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = c.req.header("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = c.req.header("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "unknown";
}

/**
 * Checks (and, when allowed, increments) the per-IP OTP-send counter.
 * Returns `{ limited: true, waitTime }` when the IP is over its window cap.
 */
async function ipOtpRateLimited(ip: string): Promise<{ limited: boolean; waitTime: number }> {
  const key = `rate-limit:otp-ip:${ip}`;
  const now = Date.now();
  const rec = await kv.get(key);
  if (!rec || typeof rec.windowStart !== "number" || now - rec.windowStart >= IP_OTP_WINDOW_MS) {
    await kv.set(key, { windowStart: now, count: 1 });
    return { limited: false, waitTime: 0 };
  }
  if (rec.count >= IP_OTP_MAX_SENDS) {
    return { limited: true, waitTime: Math.ceil((IP_OTP_WINDOW_MS - (now - rec.windowStart)) / 1000) };
  }
  await kv.set(key, { windowStart: rec.windowStart, count: rec.count + 1 });
  return { limited: false, waitTime: 0 };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function buildBroadcastEmailHtml(title: string, message: string): string {
  const year = new Date().getFullYear();
  const safeTitle = escapeHtml(title);
  const safeMessage = escapeHtml(message).replaceAll("\n", "<br>");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safeTitle}</title></head><body style="margin:0;font-family:system-ui,sans-serif;background:#f8fafc;padding:24px"><div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 2px 8px rgba(0,0,0,.06)"><p style="margin:0 0 8px;font-size:13px;color:#64748b">TasksCare Announcement</p><h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#0f172a">${safeTitle}</h1><div style="font-size:15px;line-height:1.7;color:#334155">${safeMessage}</div><p style="margin:28px 0 0;font-size:11px;color:#94a3b8">© ${year} TasksCare · You received this because you have a TasksCare account.</p></div></body></html>`;
}

async function sendBroadcastEmails(
  recipients: string[],
  title: string,
  message: string,
): Promise<{ delivered: number; failed: number }> {
  const uniqueRecipients = [...new Set(recipients.map((email) => email.trim().toLowerCase()).filter(isValidEmail))];
  const html = buildBroadcastEmailHtml(title, message);
  let delivered = 0;
  let failed = 0;
  const chunkSize = 8;

  for (let i = 0; i < uniqueRecipients.length; i += chunkSize) {
    const chunk = uniqueRecipients.slice(i, i + chunkSize);
    const results = await Promise.allSettled(
      chunk.map((email) => sendEmailWithResend(email, title, html)),
    );
    results.forEach((result) => {
      if (result.status === "fulfilled" && result.value.success) {
        delivered += 1;
      } else {
        failed += 1;
      }
    });
  }

  return { delivered, failed };
}

async function loadStoredOtp(email: string, purpose: string) {
  const otpKey = `otp:${email}:${purpose}`;
  const storedData = await kv.get(otpKey);

  if (!storedData) {
    return { error: { error: "OTP not found or expired" }, status: 400, otpKey } as const;
  }

  if (Date.now() > storedData.expiresAt) {
    await kv.del(otpKey);
    return { error: { error: "OTP has expired. Please request a new one" }, status: 400, otpKey } as const;
  }

  if (storedData.attempts >= 5) {
    await kv.del(otpKey);
    return { error: { error: "Too many failed attempts. Please request a new OTP" }, status: 400, otpKey } as const;
  }

  return { storedData, otpKey } as const;
}

async function verifyStoredOtp(email: string, otp: string, purpose: string) {
  const result = await loadStoredOtp(email, purpose);
  if ("error" in result) {
    return result;
  }

  const { storedData, otpKey } = result;
  const computedHmac = await hmacOtp(String(otp).trim());

  if (!timingSafeEqualHex(String(storedData.otp ?? ""), computedHmac)) {
    storedData.attempts += 1;
    await kv.set(otpKey, storedData);

    return {
      error: {
        error: "Invalid OTP",
        attemptsRemaining: 5 - storedData.attempts,
      },
      status: 400,
      otpKey,
    } as const;
  }

  return {
    storedData,
    otpKey,
  } as const;
}

// ─── OTP Routes ──────────────────────────────────────────────────────────────

async function findAuthUserIdByEmail(admin: ReturnType<typeof createClient>, normalizedEmail: string) {
  const { data: profileRows, error: profileError } = await admin
    .from("profiles")
    .select("id, email")
    .eq("email", normalizedEmail)
    .limit(1);

  if (profileError) {
    throw profileError;
  }

  const profileId = profileRows?.[0]?.id;
  if (typeof profileId === "string" && profileId.length > 0) {
    return { id: profileId, source: "profiles" } as const;
  }

  const perPage = 1000;
  for (let page = 1; page <= 100; page += 1) {
    const { data: usersData, error: listError } = await admin.auth.admin.listUsers({
      page,
      perPage,
    });

    if (listError) {
      throw listError;
    }

    const users = usersData.users ?? [];
    const matchedUser = users.find((user) => normalizeEmail(user.email) === normalizedEmail);

    if (matchedUser?.id) {
      return { id: matchedUser.id, source: "auth-list" } as const;
    }

    if (users.length < perPage) {
      break;
    }
  }

  return null;
}

// Send OTP to email (registration verification only; password resets use password-reset-83992acc)
app.post("/auth/send-otp", async (c) => {
  try {
    const parsed = await parseJsonBody(c);
    if (!parsed.ok) {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const email = parsed.body.email;
    const purpose = String(parsed.body.purpose ?? "verification").trim();
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      return c.json({ error: "Email is required" }, 400);
    }

    if (!isValidEmail(normalizedEmail)) {
      return c.json({ error: "Invalid email format" }, 400);
    }

    if (purpose !== "verification") {
      return c.json(
        { error: "Unsupported OTP purpose. Use password-reset-83992acc for password resets." },
        400,
      );
    }

    const rateLimitKey = `rate-limit:otp:${normalizedEmail}`;
    const lastSentData = await kv.get(rateLimitKey);

    // Rate limit: 60 seconds between sends per email
    if (lastSentData && Date.now() - lastSentData.timestamp < 60000) {
      const waitTime = Math.ceil((60000 - (Date.now() - lastSentData.timestamp)) / 1000);
      return c.json({
        error: `Please wait ${waitTime} seconds before requesting a new OTP`,
        waitTime,
      }, 429);
    }

    // Per-IP throttle (stops email-bombing by rotating the address)
    const ipLimit = await ipOtpRateLimited(getClientIp(c));
    if (ipLimit.limited) {
      return c.json({
        error: "Too many verification requests from this network. Please try again later.",
        waitTime: ipLimit.waitTime,
      }, 429);
    }

    // Purge any stale verified marker for this email/purpose before issuing a new OTP
    await kv.del(`otp-verified:${normalizedEmail}:${purpose}`);

    // Generate OTP
    const otp = generateOTP();
    const otpKey = `otp:${normalizedEmail}:${purpose}`;

    // Store HMAC of OTP in KV with timestamp (expires in 10 minutes)
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
    await kv.set(otpKey, {
      otp: await hmacOtp(otp),
      email: normalizedEmail,
      purpose,
      expiresAt,
      attempts: 0,
    });

    const html = buildOtpEmailHtml(otp, purpose, "initial");

    // Send email via Resend
    const result = await sendEmailWithResend(
      normalizedEmail,
      "Verify Your TaskCare Account",
      html
    );

    if (!result.success) {
      await kv.del(otpKey).catch((cleanupError) => {
        console.error("Failed to clean up stored OTP after email failure:", cleanupError);
      });
      return c.json({ error: result.error || "Failed to send OTP email" }, 500);
    }

    // Write email rate-limit key only after Resend succeeds
    await kv.set(rateLimitKey, { timestamp: Date.now() });

    return c.json({
      success: true,
      message: "OTP sent successfully",
      expiresIn: 600, // 10 minutes in seconds
    });

  } catch (error) {
    console.error("Error in send-otp endpoint:", error);
    return c.json({ error: "Internal server error while sending OTP" }, 500);
  }
});

// Verify OTP (registration verification only; returns single-use registrationToken)
app.post("/auth/verify-otp", async (c) => {
  try {
    const parsed = await parseJsonBody(c);
    if (!parsed.ok) {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const email = parsed.body.email;
    const otp = parsed.body.otp;
    const purpose = String(parsed.body.purpose ?? "verification").trim();
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail || !otp) {
      return c.json({ error: "Email and OTP are required" }, 400);
    }

    if (purpose !== "verification") {
      return c.json(
        { error: "Unsupported OTP purpose. Use password-reset-83992acc for password resets." },
        400,
      );
    }

    const verification = await verifyStoredOtp(normalizedEmail, String(otp), purpose);
    if ("error" in verification) {
      return c.json(verification.error, verification.status);
    }

    // Consume OTP immediately and mint a single-use cryptographic registrationToken
    const registrationToken = generateHexToken(32);
    const tokenHash = await sha256Hex(registrationToken);

    await kv.del(verification.otpKey);
    await kv.set(`otp-verified:${normalizedEmail}:verification`, {
      email: normalizedEmail,
      purpose,
      tokenHash,
      verifiedAt: Date.now(),
      expiresAt: Date.now() + 30 * 60 * 1000,
    });

    return c.json({
      success: true,
      verified: true,
      registrationToken,
      message: "OTP verified successfully",
      email: normalizedEmail,
    });

  } catch (error) {
    console.error("Error in verify-otp endpoint:", error);
    return c.json({ error: "Internal server error while verifying OTP" }, 500);
  }
});

// Create an email-confirmed Supabase Auth account after the custom email OTP was
// verified. This avoids depending on Supabase's separate confirmation email.
app.post("/auth/register-confirmed", async (c) => {
  try {
    const parsed = await parseJsonBody(c);
    if (!parsed.ok) {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const {
      email,
      password,
      fullName,
      role,
      phone,
      address,
      metadata = {},
      referredBy,
      registrationToken,
    } = parsed.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      return c.json({ error: "Valid email is required" }, 400);
    }

    if (typeof password !== "string" || password.length < 8) {
      return c.json({ error: "Password must be at least 8 characters long" }, 400);
    }

    // Public registration only creates standard user accounts. Agent upgrades
    // must go exclusively through admin-approved agent_upgrade_requests.
    if (role !== undefined && role !== null && String(role).trim() !== "" && String(role).trim() !== "user") {
      return c.json(
        { error: "Public registration only supports standard user accounts. Agent upgrades require admin approval." },
        403,
      );
    }
    const assignedRole = "user";

    if (typeof registrationToken !== "string" || !registrationToken.trim()) {
      return c.json({ error: "Please verify your email before continuing" }, 403);
    }

    const admin = getAdminClient();

    // Enforce platform newUserRegistration kill switch
    const { data: regSetting, error: regSettingError } = await admin
      .from("platform_settings")
      .select("value")
      .eq("key", "newUserRegistration")
      .maybeSingle();

    if (regSettingError) {
      console.error("Failed to check newUserRegistration setting:", regSettingError);
      return c.json({ error: "Unable to verify registration availability" }, 500);
    }

    if (
      regSetting?.value === false ||
      String(regSetting?.value ?? "").trim().toLowerCase() === "false"
    ) {
      return c.json({ error: "New user registrations are currently paused" }, 403);
    }

    // Atomically consume the verified-OTP marker only when the token hash matches,
    // preventing an unauthenticated caller with a bogus token from wiping a
    // legitimate user's verified OTP state.
    const verifiedKey = `otp-verified:${normalizedEmail}:verification`;
    const providedTokenHash = await sha256Hex(registrationToken.trim());
    const { data: consumedRow, error: consumeError } = await admin
      .from("kv_store_83992acc")
      .delete()
      .eq("key", verifiedKey)
      .eq("value->>tokenHash", providedTokenHash)
      .select("value")
      .maybeSingle();

    if (consumeError) {
      console.error("Failed to consume verified OTP marker:", consumeError);
      return c.json({ error: "Unable to verify email registration token" }, 500);
    }

    const verifiedRecord = consumedRow?.value as
      | { tokenHash?: unknown; expiresAt?: unknown }
      | undefined;

    if (!verifiedRecord || typeof verifiedRecord.tokenHash !== "string") {
      return c.json({ error: "Please verify your email before continuing" }, 403);
    }

    if (typeof verifiedRecord.expiresAt !== "number" || Date.now() > verifiedRecord.expiresAt) {
      return c.json({ error: "Email verification expired. Please request a new code" }, 403);
    }

    if (!timingSafeEqualHex(providedTokenHash, verifiedRecord.tokenHash)) {
      return c.json({ error: "Invalid email verification token" }, 403);
    }

    const safeName = String(fullName || normalizedEmail.split("@")[0] || "User").trim().slice(0, 120);
    const userMetadata = {
      ...sanitizeRegistrationMetadata(metadata),
      full_name: safeName,
      role: assignedRole,
      onboarding_completed_at: new Date().toISOString(),
    };

    const { data: authData, error: createError } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: userMetadata,
    });

    if (createError || !authData.user) {
      console.error("Confirmed registration create user failed:", createError);
      return c.json({ error: createError?.message || "Failed to create account" }, 400);
    }

    // KYC documents are uploaded post-sign-in under <own_uid>/ via request_kyc_review.
    const profilePayload: Record<string, unknown> = {
      id: authData.user.id,
      email: normalizedEmail,
      full_name: safeName,
      role: assignedRole,
      kyc_status: "pending",
      kyc_nid_url: null,
      kyc_selfie_url: null,
    };
    if (typeof phone === "string" && phone.trim()) profilePayload.phone = phone.trim().slice(0, 40);
    if (typeof address === "string" && address.trim()) profilePayload.address = address.trim().slice(0, 300);

    try {
      await insertProfileWithUniqueReferralCode(admin, profilePayload);
    } catch (profileError) {
      console.error("Confirmed registration profile setup failed:", profileError);
      const { error: rollbackError } = await admin.auth.admin.deleteUser(authData.user.id);
      if (rollbackError) {
        console.error("Confirmed registration rollback deleteUser failed:", rollbackError);
      }
      return c.json({ error: "Account setup failed. Please try again." }, 500);
    }

    // ── Referral attribution ─────────────────────────────────────────────────
    if (typeof referredBy === "string" && referredBy.trim()) {
      try {
        const raw = referredBy.trim();
        const uuidRe =
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        const normalizedCode = uuidRe.test(raw)
          ? null
          : raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

        let l1Profile: { id: string; referred_by: string | null } | null = null;

        if (normalizedCode && normalizedCode.length >= 6) {
          const { data, error } = await admin
            .from("profiles")
            .select("id, referred_by")
            .eq("referral_code", normalizedCode)
            .maybeSingle();
          if (error) throw error;
          l1Profile = data;
        }

        // Legacy links used profile UUID in /ref/:id — still resolve if present
        if (!l1Profile && uuidRe.test(raw)) {
          const { data, error } = await admin
            .from("profiles")
            .select("id, referred_by")
            .eq("id", raw.toLowerCase())
            .maybeSingle();
          if (error) throw error;
          l1Profile = data;
        }

        if (l1Profile && l1Profile.id !== authData.user.id) {
          const { error: rbErr } = await admin
            .from("profiles")
            .update({ referred_by: l1Profile.id })
            .eq("id", authData.user.id);
          if (rbErr) throw rbErr;

          const { error: syncErr } = await admin.rpc("sync_referral_chain_for_user", {
            p_user_id: authData.user.id,
          });
          if (syncErr) throw syncErr;
        }
      } catch (refErr) {
        console.error("Referral attribution failed (non-fatal):", refErr);
      }
    }

    return c.json({
      success: true,
      user: {
        id: authData.user.id,
        email: normalizedEmail,
        role: assignedRole,
      },
    });
  } catch (error) {
    console.error("Error in register-confirmed endpoint:", error);
    return c.json({ error: "Internal server error while creating account" }, 500);
  }
});

// Retired duplicate password reset route; password resets are served exclusively by password-reset-83992acc.
app.post("/auth/reset-password", (c) => {
  return c.json(
    {
      error: "This password reset endpoint has been retired. Use the password-reset-83992acc function instead.",
    },
    410,
  );
});

// Admin-only password reset using authenticated admin session.
app.post("/auth/admin-reset-password", async (c) => {
  try {
    const adminCheck = await requireAdminUser(c);
    if ("error" in adminCheck) {
      return c.json(adminCheck.error, adminCheck.status);
    }

    const parsed = await parseJsonBody(c);
    if (!parsed.ok) {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const { admin, adminUserId } = adminCheck;
    const { targetEmail, newPassword } = parsed.body;

    const rateLimitKey = `rate-limit:admin-reset:${adminUserId}`;
    const resetWindow = 60 * 60 * 1000; // 1 hour
    const resetLimit = 10;
    const now = Date.now();
    const rateLimitState = await kv.get(rateLimitKey);
    const withinWindow =
      rateLimitState &&
      typeof rateLimitState.windowStart === "number" &&
      now - rateLimitState.windowStart < resetWindow;
    const resetCount = withinWindow ? Number(rateLimitState.count ?? 0) : 0;

    if (resetCount >= resetLimit) {
      return c.json({ error: "Rate limit exceeded. Please try again later." }, 429);
    }

    if (!targetEmail || !newPassword) {
      return c.json({ error: "targetEmail and newPassword are required" }, 400);
    }

    const normalizedEmail = normalizeEmail(targetEmail);
    if (!isValidEmail(normalizedEmail)) {
      return c.json({ error: "Invalid email format" }, 400);
    }

    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return c.json({ error: "Password must be at least 8 characters long" }, 400);
    }

    // Load Super Admin configuration (fail closed if missing)
    const superAdminResult = await getSuperAdminEmail(admin);
    if ("error" in superAdminResult) {
      return c.json(superAdminResult.error, superAdminResult.status);
    }
    const { superAdminEmail } = superAdminResult;

    // Hard lock: no admin (not even another admin) may overwrite Super Admin password via this endpoint
    if (normalizedEmail === superAdminEmail) {
      return c.json({ error: "Super Admin password cannot be reset via this endpoint" }, 403);
    }

    let targetUser: Awaited<ReturnType<typeof findAuthUserIdByEmail>>;
    try {
      targetUser = await findAuthUserIdByEmail(admin, normalizedEmail);
    } catch (lookupError) {
      console.error("Error looking up target account:", lookupError);
      return c.json({ error: "Failed to locate target account" }, 500);
    }

    if (!targetUser?.id) {
      return c.json({ error: "Unable to process password reset request" }, 400);
    }

    // Load target profile to enforce Super Admin lock and admin-target privilege check
    const { data: targetProfile, error: targetProfileError } = await admin
      .from("profiles")
      .select("id, role, email, status")
      .eq("id", targetUser.id)
      .maybeSingle();

    if (targetProfileError) {
      console.error("Error loading target profile for password reset:", targetProfileError);
      return c.json({ error: "Failed to verify target account" }, 500);
    }

    if (normalizeEmail(targetProfile?.email) === superAdminEmail) {
      return c.json({ error: "Super Admin password cannot be reset via this endpoint" }, 403);
    }

    if (targetProfile?.role === "admin") {
      const superAdminCheck = await requireSuperAdminUser(c);
      if ("error" in superAdminCheck) {
        return c.json(superAdminCheck.error, superAdminCheck.status);
      }
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(targetUser.id, {
      password: newPassword,
    });

    if (updateError) {
      console.error("Error performing admin password reset:", updateError);
      return c.json({ error: "Failed to reset password" }, 500);
    }

    console.log("Admin password reset completed", {
      adminUserId,
      targetUserId: targetUser.id,
      targetEmail: normalizedEmail,
    });

    await writeAuditLog(
      admin,
      {
        actor_id: adminUserId,
        action: "admin_reset_password",
        target_table: "auth.users",
        target_id: targetUser.id,
        details: { targetEmail: normalizedEmail },
      },
      "admin_reset_password",
    );

    await kv.set(rateLimitKey, {
      windowStart: withinWindow ? rateLimitState.windowStart : now,
      count: resetCount + 1,
    });

    return c.json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    console.error("Error in admin-reset-password endpoint:", error);
    return c.json({ error: "Internal server error while resetting password" }, 500);
  }
});

// Super-admin-only account creation for operator-created accounts and
// disposable QA users. Public registration still uses the normal OTP flow.
app.post("/auth/admin-create-user", async (c) => {
  try {
    const adminCheck = await requireSuperAdminUser(c);
    if ("error" in adminCheck) {
      return c.json(adminCheck.error, adminCheck.status);
    }

    const parsed = await parseJsonBody(c);
    if (!parsed.ok) {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const { admin, adminUserId } = adminCheck;
    const { email, password, fullName, role = "user" } = parsed.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      return c.json({ error: "Valid email is required" }, 400);
    }

    if (typeof password !== "string" || password.length < 8) {
      return c.json({ error: "Password must be at least 8 characters long" }, 400);
    }

    if (!["user", "agent"].includes(String(role))) {
      return c.json({ error: "Role must be user or agent" }, 400);
    }

    const safeName = String(fullName || normalizedEmail.split("@")[0] || "User").trim().slice(0, 120);
    const rateLimitKey = `rate-limit:admin-create-user:${adminUserId}`;
    const createWindow = 60 * 60 * 1000;
    const createLimit = 20;
    const now = Date.now();
    const rateLimitState = await kv.get(rateLimitKey);
    const withinWindow =
      rateLimitState &&
      typeof rateLimitState.windowStart === "number" &&
      now - rateLimitState.windowStart < createWindow;
    const createCount = withinWindow ? Number(rateLimitState.count ?? 0) : 0;

    if (createCount >= createLimit) {
      return c.json({ error: "Rate limit exceeded. Please try again later." }, 429);
    }

    const { data: authData, error: createError } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      app_metadata: {
        created_by_admin: true,
      },
      user_metadata: {
        full_name: safeName,
        created_by_admin: true,
      },
    });

    if (createError || !authData.user) {
      console.error("Admin create user failed:", createError);
      return c.json({ error: createError?.message || "Failed to create user" }, 400);
    }

    try {
      await insertProfileWithUniqueReferralCode(admin, {
        id: authData.user.id,
        email: normalizedEmail,
        full_name: safeName,
        role,
        status: "active",
        kyc_status: "pending",
      });
    } catch (profileError) {
      console.error("Admin create user profile failed:", profileError);
      const { error: rollbackError } = await admin.auth.admin.deleteUser(authData.user.id);
      if (rollbackError) {
        console.error("Admin create user rollback deleteUser failed:", rollbackError);
      }
      return c.json({ error: "User setup failed. Please try again." }, 500);
    }

    await writeAuditLog(
      admin,
      {
        actor_id: adminUserId,
        action: "admin_create_user",
        target_table: "profiles",
        target_id: authData.user.id,
        details: {
          email: normalizedEmail,
          role,
          createdByAdmin: true,
        },
      },
      "admin_create_user",
    );

    await kv.set(rateLimitKey, {
      windowStart: withinWindow ? rateLimitState.windowStart : now,
      count: createCount + 1,
    });

    return c.json({
      success: true,
      user: {
        id: authData.user.id,
        email: normalizedEmail,
        role,
      },
    });
  } catch (error) {
    console.error("Error in admin-create-user endpoint:", error);
    return c.json({ error: "Internal server error while creating user" }, 500);
  }
});

// Admin broadcast delivery. In-app and email are connected; push/SMS are
// provider-gated and reported as skipped until credentials/integrations exist.
app.post("/admin/broadcast", async (c) => {
  try {
    const adminCheck = await requireAdminUser(c);
    if ("error" in adminCheck) {
      return c.json(adminCheck.error, adminCheck.status);
    }

    const parsed = await parseJsonBody(c);
    if (!parsed.ok) {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const { admin, adminUserId } = adminCheck;
    const {
      title,
      message,
      channels = ["in-app"],
      target = "all",
      nType = "announcement",
      data = {},
    } = parsed.body;

    const safeTitle = String(title || "").trim();
    const safeMessage = String(message || "").trim();
    const requestedChannels = Array.isArray(channels)
      ? channels.map((channel) => String(channel))
      : [];
    const deliverableChannels = requestedChannels.filter((channel) => channel === "in-app" || channel === "email");
    const skippedChannels = requestedChannels.filter((channel) => channel === "push" || channel === "sms");

    if (!safeTitle || !safeMessage) {
      return c.json({ error: "title and message are required" }, 400);
    }

    if (safeTitle.length > 160) {
      return c.json({ error: "title is too long" }, 400);
    }

    if (safeMessage.length > 5000) {
      return c.json({ error: "message is too long" }, 400);
    }

    if (deliverableChannels.length === 0) {
      return c.json({ error: "Select email or in-app delivery before sending" }, 400);
    }

    let profileQuery = admin
      .from("profiles")
      .select("id, email, role, status, kyc_status")
      .eq("status", "active");

    if (target === "users" || target === "active") {
      profileQuery = profileQuery.eq("role", "user");
    } else if (target === "agents") {
      profileQuery = profileQuery.eq("role", "agent");
    } else if (target === "kyc-pending") {
      profileQuery = profileQuery.in("role", ["user", "agent"]).eq("kyc_status", "pending");
    } else if (target !== "all") {
      return c.json({ error: "Invalid target audience" }, 400);
    }

    const { data: profiles, error: profileError } = await profileQuery.limit(5000);
    if (profileError) {
      console.error("Broadcast profile query failed:", profileError);
      return c.json({ error: "Failed to load broadcast recipients" }, 500);
    }

    const recipients = profiles ?? [];
    let inAppSent = 0;
    let emailDelivered = 0;
    let emailFailed = 0;

    if (deliverableChannels.includes("in-app") && recipients.length > 0) {
      const notificationRows = recipients.map((profile) => ({
        user_id: profile.id,
        n_type: nType,
        title: safeTitle,
        body: safeMessage,
        data,
      }));
      const { error: insertError } = await admin.from("notifications").insert(notificationRows);
      if (insertError) {
        console.error("Broadcast notification insert failed:", insertError);
        return c.json({ error: "Failed to create in-app notifications" }, 500);
      }
      inAppSent = notificationRows.length;
    }

    if (deliverableChannels.includes("email") && recipients.length > 0) {
      const result = await sendBroadcastEmails(
        recipients.map((profile) => String(profile.email || "")),
        safeTitle,
        safeMessage,
      );
      emailDelivered = result.delivered;
      emailFailed = result.failed;
    }

    await writeAuditLog(
      admin,
      {
        actor_id: adminUserId,
        action: "admin_broadcast",
        target_table: "notifications",
        details: {
          title: safeTitle,
          target,
          requestedChannels,
          deliveredChannels: deliverableChannels,
          skippedChannels,
          recipientCount: recipients.length,
          inAppSent,
          emailDelivered,
          emailFailed,
        },
      },
      "admin_broadcast",
    );

    return c.json({
      success: true,
      target,
      recipientCount: recipients.length,
      inAppSent,
      emailDelivered,
      emailFailed,
      skippedChannels,
    });
  } catch (error) {
    console.error("Error in admin broadcast endpoint:", error);
    return c.json({ error: "Internal server error while sending broadcast" }, 500);
  }
});

app.get("/admin/system-health", async (c) => {
  try {
    const adminCheck = await requireSuperAdminUser(c);
    if ("error" in adminCheck) {
      return c.json(adminCheck.error, adminCheck.status);
    }

    const { admin } = adminCheck;
    const startedAt = Date.now();
    const tableSpecs = [
      { table: "profiles", column: "id", label: "Profiles" },
      { table: "tasks", column: "id", label: "Tasks" },
      { table: "task_submissions", column: "id", label: "Task submissions" },
      { table: "transactions", column: "id", label: "Transactions" },
      { table: "notifications", column: "id", label: "Notifications" },
      { table: "platform_settings", column: "key", label: "Platform settings" },
      { table: "audit_log", column: "id", label: "Audit log" },
      { table: "agent_upgrade_requests", column: "id", label: "Agent upgrade requests" },
    ];

    const checks = [];
    for (const spec of tableSpecs) {
      const { count, error } = await admin
        .from(spec.table)
        .select(spec.column, { count: "exact", head: true });
      checks.push({
        name: spec.label,
        status: error ? "error" : "ok",
        count: count ?? 0,
        message: error?.message ?? "Readable",
      });
    }

    const [{ count: activeUsers }, { count: agents }, { count: admins }, { count: pendingKyc }, { count: pendingWithdrawals }, { count: pendingDeposits }] =
      await Promise.all([
        admin.from("profiles").select("id", { count: "exact", head: true }).eq("status", "active"),
        admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "agent"),
        admin.from("profiles").select("id", { count: "exact", head: true }).eq("role", "admin"),
        admin.from("profiles").select("id", { count: "exact", head: true }).in("role", ["user", "agent"]).eq("kyc_status", "pending"),
        admin.from("transactions").select("id", { count: "exact", head: true }).eq("type", "withdrawal").eq("status", "pending"),
        admin.from("transactions").select("id", { count: "exact", head: true }).eq("type", "deposit").eq("status", "pending"),
      ]);

    const { data: buckets, error: bucketError } = await admin.storage.listBuckets();
    checks.push({
      name: "Storage buckets",
      status: bucketError ? "error" : "ok",
      count: buckets?.length ?? 0,
      message: bucketError?.message ?? "Storage API reachable",
    });

    const secretsFromRuntime = configuredSecretNamesFromRuntime();
    const managementConfigured = Boolean(getManagementApiToken() && getProjectRef());
    const failedChecks = checks.filter((check) => check.status !== "ok").length;
    const criticalSecretsMissing = ["RESEND_API_KEY", "OTP_HMAC_SECRET", "CORS_ALLOWED_ORIGINS"]
      .filter((name) => !Deno.env.get(name));
    const status = failedChecks > 0 || criticalSecretsMissing.length > 0 ? "warning" : "ok";

    return c.json({
      status,
      server: {
        edgeSlug: EDGE_SLUG,
        region: Deno.env.get("SB_REGION") ?? "unknown",
        deploymentId: Deno.env.get("DENO_DEPLOYMENT_ID") ?? "local",
        executionId: Deno.env.get("SB_EXECUTION_ID") ?? null,
        projectRef: getProjectRef(),
        supabaseHost: Deno.env.get("SUPABASE_URL") ? new URL(Deno.env.get("SUPABASE_URL")!).hostname : null,
        serverTime: new Date().toISOString(),
        latencyMs: Date.now() - startedAt,
      },
      database: {
        checks,
        metrics: {
          activeUsers: activeUsers ?? 0,
          agents: agents ?? 0,
          admins: admins ?? 0,
          pendingKyc: pendingKyc ?? 0,
          pendingWithdrawals: pendingWithdrawals ?? 0,
          pendingDeposits: pendingDeposits ?? 0,
        },
      },
      secrets: {
        managementConfigured,
        criticalMissing: criticalSecretsMissing,
        configured: secretRegistryFromNames(secretsFromRuntime),
      },
    });
  } catch (error) {
    console.error("Error in super admin system-health endpoint:", error);
    return c.json({ error: "Internal server error while loading system health" }, 500);
  }
});

app.get("/admin/secret-registry", async (c) => {
  try {
    const adminCheck = await requireSuperAdminUser(c);
    if ("error" in adminCheck) {
      return c.json(adminCheck.error, adminCheck.status);
    }

    const { admin, adminUserId } = adminCheck;

    // Viewing the secret inventory is a sensitive super-admin read (it reveals
    // which third-party credentials are configured). Record it, mirroring the
    // rotate-audit, so reads and writes of the secret registry are both traceable.
    await writeAuditLog(
      admin,
      {
        actor_id: adminUserId,
        action: "super_admin_secret_registry_view",
        target_table: "edge_secrets",
        details: { viewedAt: new Date().toISOString() },
      },
      "super_admin_secret_registry_view",
    );

    const runtimeNames = configuredSecretNamesFromRuntime();
    const listed = await listProjectSecrets();
    const names = listed.ok ? listed.names : runtimeNames;

    for (const secret of MANAGED_SECRET_DEFINITIONS) {
      if (runtimeNames.has(secret.name)) names.add(secret.name);
    }

    const definitions = MANAGED_SECRET_DEFINITIONS.map((secret) => ({
      ...secret,
      configured: names.has(secret.name) || runtimeNames.has(secret.name),
      managed: true,
    }));

    const custom = secretRegistryFromNames(names)
      .filter((secret) => !getSecretDefinition(secret.name) && !RESERVED_SECRET_NAMES.has(secret.name));

    return c.json({
      managementConfigured: Boolean(getManagementApiToken() && getProjectRef()),
      projectRef: getProjectRef(),
      listSource: listed.ok ? "management-api" : "runtime-known",
      listWarning: listed.ok ? null : listed.error,
      definitions,
      custom,
      reservedPrefixes: ["SUPABASE_"],
    });
  } catch (error) {
    console.error("Error in super admin secret-registry endpoint:", error);
    return c.json({ error: "Internal server error while loading secret registry" }, 500);
  }
});

app.post("/admin/secrets/rotate", async (c) => {
  try {
    const adminCheck = await requireSuperAdminUser(c);
    if ("error" in adminCheck) {
      return c.json(adminCheck.error, adminCheck.status);
    }

    const { admin, adminUserId } = adminCheck;

    const rateLimitKey = `rate-limit:secret-rotate:${adminUserId}`;
    const rotateWindow = 60 * 60 * 1000; // 1 hour
    const rotateLimit = 10;
    const now = Date.now();
    const rateLimitState = await kv.get(rateLimitKey);
    const withinWindow =
      rateLimitState &&
      typeof rateLimitState.windowStart === "number" &&
      now - rateLimitState.windowStart < rotateWindow;
    const rotateCount = withinWindow ? Number(rateLimitState.count ?? 0) : 0;

    if (rotateCount >= rotateLimit) {
      return c.json({ error: "Rate limit exceeded. Please try again later." }, 429);
    }

    const parsed = await parseJsonBody(c);
    if (!parsed.ok) {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const body = parsed.body;
    const name = normalizeSecretName(body?.name);
    const value = typeof body?.value === "string" ? body.value : "";

    if (!isValidManagedSecretName(name)) {
      return c.json({ error: "Use an uppercase third-party secret name. SUPABASE_* and management secrets are reserved." }, 400);
    }

    if (value.trim().length < 8) {
      return c.json({ error: "Secret value must be at least 8 characters." }, 400);
    }

    if (value.length > 20000) {
      return c.json({ error: "Secret value is too large." }, 400);
    }

    const result = await upsertProjectSecret(name, value);
    if (!result.ok) {
      return c.json({ error: result.error }, 500);
    }

    const definition = getSecretDefinition(name);
    await writeAuditLog(
      admin,
      {
        actor_id: adminUserId,
        action: "super_admin_secret_rotate",
        target_table: "edge_secrets",
        details: {
          name,
          label: definition?.label ?? name,
          category: definition?.category ?? "Custom",
          rotatedAt: new Date().toISOString(),
        },
      },
      "super_admin_secret_rotate",
    );

    await kv.set(rateLimitKey, {
      windowStart: withinWindow ? rateLimitState.windowStart : now,
      count: rotateCount + 1,
    });

    return c.json({
      success: true,
      secret: {
        name,
        label: definition?.label ?? name,
        category: definition?.category ?? "Custom",
        configured: true,
        managed: Boolean(definition),
      },
    });
  } catch (error) {
    console.error("Error in super admin secret rotation endpoint:", error);
    return c.json({ error: "Internal server error while rotating secret" }, 500);
  }
});

// Resend OTP (registration verification only; password resets use password-reset-83992acc)
app.post("/auth/resend-otp", async (c) => {
  try {
    const parsed = await parseJsonBody(c);
    if (!parsed.ok) {
      return c.json({ error: "Invalid JSON request body" }, 400);
    }

    const email = parsed.body.email;
    const purpose = String(parsed.body.purpose ?? "verification").trim();
    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
      return c.json({ error: "Email is required" }, 400);
    }

    if (!isValidEmail(normalizedEmail)) {
      return c.json({ error: "Invalid email format" }, 400);
    }

    if (purpose !== "verification") {
      return c.json(
        { error: "Unsupported OTP purpose. Use password-reset-83992acc for password resets." },
        400,
      );
    }

    const rateLimitKey = `rate-limit:otp:${normalizedEmail}`;
    const lastSentData = await kv.get(rateLimitKey);

    // Check rate limit (60 seconds between resends)
    if (lastSentData && Date.now() - lastSentData.timestamp < 60000) {
      const waitTime = Math.ceil((60000 - (Date.now() - lastSentData.timestamp)) / 1000);
      return c.json({
        error: `Please wait ${waitTime} seconds before resending`,
        waitTime,
      }, 429);
    }

    // Per-IP throttle (stops email-bombing by rotating the address)
    const ipLimit = await ipOtpRateLimited(getClientIp(c));
    if (ipLimit.limited) {
      return c.json({
        error: "Too many verification requests from this network. Please try again later.",
        waitTime: ipLimit.waitTime,
      }, 429);
    }

    // Purge any stale verified marker for this email/purpose before issuing a new OTP
    await kv.del(`otp-verified:${normalizedEmail}:${purpose}`);

    // Generate new OTP
    const otp = generateOTP();
    const otpKey = `otp:${normalizedEmail}:${purpose}`;
    const expiresAt = Date.now() + 10 * 60 * 1000;

    // Store new OTP (HMAC, not plaintext)
    await kv.set(otpKey, {
      otp: await hmacOtp(otp),
      email: normalizedEmail,
      purpose,
      expiresAt,
      attempts: 0,
    });

    const html = buildOtpEmailHtml(otp, purpose, "resend");

    // Send email via Resend
    const result = await sendEmailWithResend(
      normalizedEmail,
      "Verify Your TaskCare Account",
      html
    );

    if (!result.success) {
      await kv.del(otpKey).catch((cleanupError) => {
        console.error("Failed to clean up stored OTP after resend failure:", cleanupError);
      });
      return c.json({ error: result.error || "Failed to send OTP email" }, 500);
    }

    // Write email rate-limit key only after Resend succeeds
    await kv.set(rateLimitKey, { timestamp: Date.now() });

    return c.json({
      success: true,
      message: "New OTP sent successfully",
      expiresIn: 600,
    });

  } catch (error) {
    console.error("Error in resend-otp endpoint:", error);
    return c.json({ error: "Internal server error while resending OTP" }, 500);
  }
});

// ─── Health Check ────────────────────────────────────────────────────────────

app.get("/health", (c) => {
  return c.json({ status: "ok" });
});

function stripSupabaseFunctionPrefix(request: Request): Request {
  const url = new URL(request.url);
  const prefixes = [`/functions/v1/${EDGE_SLUG}`, `/${EDGE_SLUG}`];

  for (const prefix of prefixes) {
    if (url.pathname === prefix) {
      url.pathname = "/";
      return new Request(url, request);
    }
    if (url.pathname.startsWith(`${prefix}/`)) {
      url.pathname = url.pathname.slice(prefix.length) || "/";
      return new Request(url, request);
    }
  }

  return request;
}

Deno.serve((request) => app.fetch(stripSupabaseFunctionPrefix(request)));
