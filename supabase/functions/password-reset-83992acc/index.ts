import { createClient } from "jsr:@supabase/supabase-js@2.49.8";

const EDGE_SLUG = "password-reset-83992acc";
const DEFAULT_RESEND_FROM = "TaskCare <noreply@taskscare.com>";
const OTP_PURPOSE = "password-reset";
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RATE_LIMIT_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const isDeployedEdge = Boolean(Deno.env.get("DENO_DEPLOYMENT_ID"));

const DEFAULT_ALLOWED_ORIGINS = [
  "https://taskscare.com",
  "https://www.taskscare.com",
  "https://tasks.care",
  "https://admin.taskscare.com",
  "http://localhost:5180",
  "http://127.0.0.1:5180",
  "http://localhost:5181",
  "http://127.0.0.1:5181",
  "http://localhost:5182",
  "http://127.0.0.1:5182",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

type SupabaseAdminClient = ReturnType<typeof createClient>;

function normalizeEmail(email: unknown): string {
  return String(email || "").trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Per-IP throttle so an attacker can't email-bomb by rotating the `email` field
// (the per-email limit alone doesn't stop that). Generous for shared NAT IPs.
const IP_OTP_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const IP_OTP_MAX_SENDS = 12;

function getClientIp(req: Request): string {
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "unknown";
}

async function ipOtpRateLimited(ip: string): Promise<{ limited: boolean; waitTime: number }> {
  const key = `rate-limit:otp-ip:${ip}`;
  const now = Date.now();
  const rec = await kvGet<{ windowStart?: number; count?: number }>(key);
  if (!rec || typeof rec.windowStart !== "number" || now - rec.windowStart >= IP_OTP_WINDOW_MS) {
    await kvSet(key, { windowStart: now, count: 1 });
    return { limited: false, waitTime: 0 };
  }
  const count = Number(rec.count ?? 0);
  if (count >= IP_OTP_MAX_SENDS) {
    return { limited: true, waitTime: Math.ceil((IP_OTP_WINDOW_MS - (now - rec.windowStart)) / 1000) };
  }
  await kvSet(key, { windowStart: rec.windowStart, count: count + 1 });
  return { limited: false, waitTime: 0 };
}

function jsonResponse(req: Request, body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req),
      "Content-Type": "application/json",
    },
  });
}

function corsHeaders(req: Request): HeadersInit {
  const configuredOrigins =
    Deno.env.get("CORS_ALLOWED_ORIGINS")
      ?.split(",")
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0 && origin !== "*") ?? [];

  const requestOrigin = (req.headers.get("origin") || "").trim();
  const baseHeaders: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Max-Age": "600",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  };

  let allowedOrigins: string[];
  if (configuredOrigins.length > 0) {
    allowedOrigins = configuredOrigins;
  } else if (isDeployedEdge) {
    console.warn("[password-reset][cors] CORS_ALLOWED_ORIGINS not set in deployed edge — refusing all origins");
    allowedOrigins = [];
  } else {
    allowedOrigins = DEFAULT_ALLOWED_ORIGINS;
  }

  if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    baseHeaders["Access-Control-Allow-Origin"] = requestOrigin;
  }

  return baseHeaders;
}

function getAdminClient(): SupabaseAdminClient {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!url || !serviceRoleKey) {
    throw new Error("Supabase admin credentials are not configured");
  }

  return createClient(url, serviceRoleKey);
}

async function kvSet(key: string, value: unknown): Promise<void> {
  const { error } = await getAdminClient().from("kv_store_83992acc").upsert({ key, value });
  if (error) throw new Error(error.message);
}

async function kvGet<T = any>(key: string): Promise<T | undefined> {
  const { data, error } = await getAdminClient()
    .from("kv_store_83992acc")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.value as T | undefined;
}

async function kvDelete(key: string): Promise<void> {
  const { error } = await getAdminClient().from("kv_store_83992acc").delete().eq("key", key);
  if (error) throw new Error(error.message);
}

function generateOtp(): string {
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

async function hmacOtp(code: string): Promise<string> {
  const secret = Deno.env.get("OTP_HMAC_SECRET");
  if (!secret) {
    throw new Error("OTP_HMAC_SECRET is not configured");
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(code));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function buildOtpEmailHtml(otp: string): string {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TaskCare password reset</title></head><body style="margin:0;font-family:system-ui,sans-serif;background:#f8fafc;padding:24px"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 2px 8px rgba(0,0,0,.06)"><h1 style="margin:0 0 8px;font-size:22px;color:#1e293b">TaskCare</h1><p style="margin:0 0 20px;color:#64748b;font-size:15px;line-height:1.5">You requested a password reset. Use the code below to proceed:</p><p style="margin:0 0 8px;font-size:13px;color:#64748b">Your code</p><div style="font-size:36px;font-weight:700;letter-spacing:6px;color:#1e40af;font-family:ui-monospace,monospace;padding:16px 0">${otp}</div><p style="margin:20px 0 0;font-size:13px;color:#64748b">Expires in <strong>10 minutes</strong>. If you did not request this, ignore this email.</p><p style="margin:24px 0 0;font-size:11px;color:#94a3b8">(c) ${year} TaskCare - Automated message</p></div></body></html>`;
}

async function sendEmailWithResend(
  to: string,
  subject: string,
  html: string,
): Promise<{ success: true } | { success: false; error: string }> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = (Deno.env.get("EMAIL_FROM") ?? DEFAULT_RESEND_FROM).trim();

  if (!apiKey) {
    console.error("[password-reset] RESEND_API_KEY is not configured");
    return { success: false, error: "Email service is not configured" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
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
      console.error("[password-reset] Resend API error", data);
      return { success: false, error: String(data?.message || "Failed to send reset code") };
    }

    return { success: true };
  } catch (error) {
    console.error("[password-reset] Resend request failed", error);
    return { success: false, error: "Failed to send reset code" };
  }
}

async function findAuthUserIdByEmail(admin: SupabaseAdminClient, normalizedEmail: string) {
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
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;

    const match = data.users?.find((user) => normalizeEmail(user.email) === normalizedEmail);
    if (match) {
      return { id: match.id, source: "auth" } as const;
    }

    if (!data.users || data.users.length < perPage) {
      break;
    }
  }

  return null;
}

async function parseBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function sendOtp(req: Request, mode: "initial" | "resend"): Promise<Response> {
  const body = await parseBody(req);
  const normalizedEmail = normalizeEmail(body.email);
  const purpose = String(body.purpose || OTP_PURPOSE);

  if (!normalizedEmail) {
    return jsonResponse(req, { error: "Email is required" }, 400);
  }

  if (!isValidEmail(normalizedEmail)) {
    return jsonResponse(req, { error: "Invalid email format" }, 400);
  }

  if (purpose !== OTP_PURPOSE) {
    return jsonResponse(req, { error: "Unsupported OTP purpose" }, 400);
  }

  const rateLimitKey = `rate-limit:otp:${normalizedEmail}`;
  const lastSent = await kvGet<{ timestamp?: number }>(rateLimitKey);
  const elapsed = Date.now() - Number(lastSent?.timestamp ?? 0);

  if (lastSent?.timestamp && elapsed < OTP_RATE_LIMIT_MS) {
    const waitTime = Math.ceil((OTP_RATE_LIMIT_MS - elapsed) / 1000);
    return jsonResponse(
      req,
      {
        error:
          mode === "resend"
            ? `Please wait ${waitTime} seconds before resending`
            : `Please wait ${waitTime} seconds before requesting a new OTP`,
        waitTime,
      },
      429,
    );
  }

  // Per-IP throttle (stops email-bombing by rotating the address)
  const ipLimit = await ipOtpRateLimited(getClientIp(req));
  if (ipLimit.limited) {
    return jsonResponse(
      req,
      {
        error: "Too many verification requests from this network. Please try again later.",
        waitTime: ipLimit.waitTime,
      },
      429,
    );
  }

  const otp = generateOtp();
  const otpKey = `otp:${normalizedEmail}:${OTP_PURPOSE}`;
  const expiresAt = Date.now() + OTP_TTL_MS;

  await kvSet(otpKey, {
    otp: await hmacOtp(otp),
    email: normalizedEmail,
    purpose: OTP_PURPOSE,
    expiresAt,
    attempts: 0,
  });

  const sendResult = await sendEmailWithResend(
    normalizedEmail,
    "Reset Your TaskCare Password",
    buildOtpEmailHtml(otp),
  );

  if (!sendResult.success) {
    await kvDelete(otpKey).catch((error) => console.error("[password-reset] OTP cleanup failed", error));
    return jsonResponse(req, { error: sendResult.error || "Failed to send reset code" }, 500);
  }

  await kvSet(rateLimitKey, { timestamp: Date.now() });

  return jsonResponse(req, {
    success: true,
    message: mode === "resend" ? "New reset code sent successfully" : "Reset code sent successfully",
    expiresIn: Math.floor(OTP_TTL_MS / 1000),
  });
}

async function loadStoredOtp(normalizedEmail: string) {
  const otpKey = `otp:${normalizedEmail}:${OTP_PURPOSE}`;
  const storedData = await kvGet<{
    otp?: string;
    expiresAt?: number;
    attempts?: number;
  }>(otpKey);

  if (!storedData) {
    return { error: { error: "OTP not found or expired" }, status: 400, otpKey } as const;
  }

  if (Date.now() > Number(storedData.expiresAt ?? 0)) {
    await kvDelete(otpKey);
    return { error: { error: "OTP has expired. Please request a new one" }, status: 400, otpKey } as const;
  }

  if (Number(storedData.attempts ?? 0) >= MAX_OTP_ATTEMPTS) {
    await kvDelete(otpKey);
    return { error: { error: "Too many failed attempts. Please request a new OTP" }, status: 400, otpKey } as const;
  }

  return { storedData, otpKey } as const;
}

async function verifyStoredOtp(normalizedEmail: string, otp: unknown) {
  const otpValue = String(otp || "").trim();
  const result = await loadStoredOtp(normalizedEmail);
  if ("error" in result) {
    return result;
  }

  const { storedData, otpKey } = result;
  const computedHmac = await hmacOtp(otpValue);
  if (!timingSafeEqualHex(String(storedData.otp ?? ""), computedHmac)) {
    const attempts = Number(storedData.attempts ?? 0) + 1;
    await kvSet(otpKey, { ...storedData, attempts });
    return {
      error: {
        error: "Invalid OTP",
        attemptsRemaining: MAX_OTP_ATTEMPTS - attempts,
      },
      status: 400,
      otpKey,
    } as const;
  }

  return { storedData, otpKey } as const;
}

async function verifyOtp(req: Request): Promise<Response> {
  const body = await parseBody(req);
  const normalizedEmail = normalizeEmail(body.email);
  const purpose = String(body.purpose || OTP_PURPOSE);

  if (!normalizedEmail || !body.otp) {
    return jsonResponse(req, { error: "Email and OTP are required" }, 400);
  }

  if (!isValidEmail(normalizedEmail)) {
    return jsonResponse(req, { error: "Invalid email format" }, 400);
  }

  if (purpose !== OTP_PURPOSE) {
    return jsonResponse(req, { error: "Unsupported OTP purpose" }, 400);
  }

  const verification = await verifyStoredOtp(normalizedEmail, body.otp);
  if ("error" in verification) {
    return jsonResponse(req, verification.error, verification.status);
  }

  return jsonResponse(req, {
    success: true,
    message: "OTP verified successfully",
    email: normalizedEmail,
  });
}

async function resetPassword(req: Request): Promise<Response> {
  const body = await parseBody(req);
  const normalizedEmail = normalizeEmail(body.email);
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

  if (!normalizedEmail || !body.otp || !newPassword) {
    return jsonResponse(req, { error: "Email, OTP, and new password are required" }, 400);
  }

  if (!isValidEmail(normalizedEmail)) {
    return jsonResponse(req, { error: "Invalid email format" }, 400);
  }

  if (newPassword.length < 8) {
    return jsonResponse(req, { error: "Password must be at least 8 characters long" }, 400);
  }

  const verification = await verifyStoredOtp(normalizedEmail, body.otp);
  if ("error" in verification) {
    return jsonResponse(req, verification.error, verification.status);
  }

  const admin = getAdminClient();
  let matchedUser: Awaited<ReturnType<typeof findAuthUserIdByEmail>>;
  try {
    matchedUser = await findAuthUserIdByEmail(admin, normalizedEmail);
  } catch (lookupError) {
    console.error("[password-reset] User lookup failed", lookupError);
    return jsonResponse(req, { error: "Unable to look up the account for password reset" }, 500);
  }

  if (!matchedUser) {
    return jsonResponse(req, { error: "No account found for that email address" }, 404);
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(matchedUser.id, {
    password: newPassword,
  });

  if (updateError) {
    console.error("[password-reset] Password update failed", updateError);
    return jsonResponse(req, { error: "Failed to update the password" }, 500);
  }

  await kvDelete(verification.otpKey);

  console.log("[password-reset] Password reset completed", {
    userId: matchedUser.id,
    email: normalizedEmail,
    lookupSource: matchedUser.source,
  });

  return jsonResponse(req, {
    success: true,
    message: "Password updated successfully",
  });
}

function routePath(req: Request): string {
  const url = new URL(req.url);
  const prefixes = [`/functions/v1/${EDGE_SLUG}`, `/${EDGE_SLUG}`];

  for (const prefix of prefixes) {
    if (url.pathname === prefix) return "/";
    if (url.pathname.startsWith(`${prefix}/`)) {
      return url.pathname.slice(prefix.length) || "/";
    }
  }

  return url.pathname;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }

  const path = routePath(req);

  try {
    if (req.method === "GET" && path === "/health") {
      return jsonResponse(req, { status: "ok", edgeSlug: EDGE_SLUG });
    }

    if (req.method === "POST" && path === "/auth/send-otp") {
      return await sendOtp(req, "initial");
    }

    if (req.method === "POST" && path === "/auth/resend-otp") {
      return await sendOtp(req, "resend");
    }

    if (req.method === "POST" && path === "/auth/verify-otp") {
      return await verifyOtp(req);
    }

    if (req.method === "POST" && path === "/auth/reset-password") {
      return await resetPassword(req);
    }

    return jsonResponse(req, { error: "Not found" }, 404);
  } catch (error) {
    console.error("[password-reset] Unhandled error", error);
    return jsonResponse(req, { error: "Internal server error" }, 500);
  }
});
