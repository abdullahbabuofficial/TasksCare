import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "jsr:@supabase/supabase-js@2.49.8";
import * as kv from "./kv_store.ts";
const EDGE_SLUG = "make-server-83992acc";
const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// CORS: production = www + apex taskscare.com (and other product domains as needed), e.g.
// CORS_ALLOWED_ORIGINS="https://www.taskscare.com,https://taskscare.com,http://localhost:5173"
// Omit for dev (*); in production list every web origin that calls this Edge function.
const corsOrigins = Deno.env.get("CORS_ALLOWED_ORIGINS")?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];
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
      if (corsOrigins.includes("*") || corsOrigins.includes(origin)) {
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

// Generate random 6-digit OTP
function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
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
    });

    const data = await response.json();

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
    .select("role")
    .eq("id", authUserData.user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Failed to load profile for admin endpoint:", profileError);
    return { error: { error: "Failed to verify admin access" }, status: 500 } as const;
  }

  if (profile?.role !== "admin") {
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

  const { data: setting, error: settingError } = await admin
    .from("platform_settings")
    .select("value")
    .eq("key", "superAdminEmail")
    .maybeSingle();

  if (settingError) {
    console.error("Failed to load super admin setting:", settingError);
    return { error: { error: "Failed to verify super admin access" }, status: 500 } as const;
  }

  const superAdminEmail = String(setting?.value || "Test@admin.com").toLowerCase();
  if (String(profile?.email || "").toLowerCase() !== superAdminEmail) {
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

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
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

  if (storedData.otp !== await hmacOtp(otp)) {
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

async function loadVerifiedOtpMarker(email: string, purpose: string) {
  const verifiedKey = `otp-verified:${email}:${purpose}`;
  const verified = await kv.get(verifiedKey);

  if (!verified) {
    return { error: { error: "Please verify your email before continuing" }, status: 403, verifiedKey } as const;
  }

  if (Date.now() > verified.expiresAt) {
    await kv.del(verifiedKey);
    return { error: { error: "Email verification expired. Please request a new code" }, status: 403, verifiedKey } as const;
  }

  return { verified, verifiedKey } as const;
}

// ─── OTP Routes ──────────────────────────────────────────────────────────────

// Send OTP to email
app.post("/auth/send-otp", async (c) => {
  try {
    const { email, purpose = "verification" } = await c.req.json();

    if (!email) {
      return c.json({ error: "Email is required" }, 400);
    }

    if (!isValidEmail(email)) {
      return c.json({ error: "Invalid email format" }, 400);
    }

    const rateLimitKey = `rate-limit:otp:${email}`;
    const lastSentData = await kv.get(rateLimitKey);

    // Rate limit: 60 seconds between sends per email
    if (lastSentData && Date.now() - lastSentData.timestamp < 60000) {
      const waitTime = Math.ceil((60000 - (Date.now() - lastSentData.timestamp)) / 1000);
      return c.json({
        error: `Please wait ${waitTime} seconds before requesting a new OTP`,
        waitTime,
      }, 429);
    }

    // Generate OTP
    const otp = generateOTP();
    const otpKey = `otp:${email}:${purpose}`;

    // Store HMAC of OTP in KV with timestamp (expires in 10 minutes)
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
    await kv.set(otpKey, {
      otp: await hmacOtp(otp),
      email,
      purpose,
      expiresAt,
      attempts: 0,
    });

    // Update rate limit
    await kv.set(rateLimitKey, { timestamp: Date.now() });

    const html = buildOtpEmailHtml(otp, purpose, "initial");

    // Send email via Resend
    const result = await sendEmailWithResend(
      email,
      purpose === "password-reset" ? "Reset Your TaskCare Password" : "Verify Your TaskCare Account",
      html
    );

    if (!result.success) {
      return c.json({ error: result.error || "Failed to send OTP email" }, 500);
    }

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

// Verify OTP
app.post("/auth/verify-otp", async (c) => {
  try {
    const { email, otp, purpose = "verification" } = await c.req.json();

    if (!email || !otp) {
      return c.json({ error: "Email and OTP are required" }, 400);
    }

    const verification = await verifyStoredOtp(email, otp, purpose);
    if ("error" in verification) {
      return c.json(verification.error, verification.status);
    }

    // For password resets, keep OTP until /auth/reset-password succeeds.
    // For other purposes, consume OTP immediately after successful verification.
    if (purpose !== "password-reset") {
      await kv.del(verification.otpKey);
      await kv.set(`otp-verified:${email}:${purpose}`, {
        email,
        purpose,
        verifiedAt: Date.now(),
        expiresAt: Date.now() + 30 * 60 * 1000,
      });
    }

    return c.json({
      success: true,
      message: "OTP verified successfully",
      email,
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
    const {
      email,
      password,
      fullName,
      role = "user",
      phone,
      address,
      kycNidUrl,
      kycSelfieUrl,
      metadata = {},
    } = await c.req.json();

    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
      return c.json({ error: "Valid email is required" }, 400);
    }

    if (typeof password !== "string" || password.length < 8) {
      return c.json({ error: "Password must be at least 8 characters long" }, 400);
    }

    if (!["user", "agent"].includes(String(role))) {
      return c.json({ error: "Role must be user or agent" }, 400);
    }

    const verified = await loadVerifiedOtpMarker(normalizedEmail, "verification");
    if ("error" in verified) {
      return c.json(verified.error, verified.status);
    }

    const admin = getAdminClient();
    const safeName = String(fullName || normalizedEmail.split("@")[0] || "User").trim().slice(0, 120);
    const userMetadata = {
      ...(metadata && typeof metadata === "object" ? metadata : {}),
      full_name: safeName,
      role,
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

    const referralCode = `U${crypto.randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
    const profilePayload: Record<string, unknown> = {
      id: authData.user.id,
      email: normalizedEmail,
      full_name: safeName,
      role,
      kyc_status: "pending",
      referral_code: referralCode,
    };
    if (typeof phone === "string" && phone.trim()) profilePayload.phone = phone.trim();
    if (typeof address === "string" && address.trim()) profilePayload.address = address.trim();
    if (typeof kycNidUrl === "string" && kycNidUrl.trim()) profilePayload.kyc_nid_url = kycNidUrl.trim();
    if (typeof kycSelfieUrl === "string" && kycSelfieUrl.trim()) profilePayload.kyc_selfie_url = kycSelfieUrl.trim();

    const { error: profileError } = await admin
      .from("profiles")
      .upsert(profilePayload, { onConflict: "id" });

    if (profileError) {
      console.error("Confirmed registration profile setup failed:", profileError);
      return c.json({ error: "Account created, but profile setup failed" }, 500);
    }

    await kv.del(verified.verifiedKey);

    return c.json({
      success: true,
      user: {
        id: authData.user.id,
        email: normalizedEmail,
        role,
      },
    });
  } catch (error) {
    console.error("Error in register-confirmed endpoint:", error);
    return c.json({ error: "Internal server error while creating account" }, 500);
  }
});

// Reset password using email + verified OTP
app.post("/auth/reset-password", async (c) => {
  try {
    const { email, otp, newPassword } = await c.req.json();

    if (!email || !otp || !newPassword) {
      return c.json({ error: "Email, OTP, and new password are required" }, 400);
    }

    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return c.json({ error: "Password must be at least 8 characters long" }, 400);
    }

    const verification = await verifyStoredOtp(email, otp, "password-reset");
    if ("error" in verification) {
      return c.json(verification.error, verification.status);
    }

    const admin = getAdminClient();
    const { data: usersData, error: listError } = await admin.auth.admin.listUsers();

    if (listError) {
      console.error("Error listing users for password reset:", listError);
      return c.json({ error: "Unable to look up the account for password reset" }, 500);
    }

    const matchedUser = usersData.users.find(
      (user) => user.email?.toLowerCase() === String(email).toLowerCase(),
    );

    if (!matchedUser) {
      return c.json({ error: "No account found for that email address" }, 404);
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(matchedUser.id, {
      password: newPassword,
    });

    if (updateError) {
      console.error("Error updating password:", updateError);
      return c.json({ error: "Failed to update the password" }, 500);
    }

    await kv.del(verification.otpKey);

    return c.json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (error) {
    console.error("Error in reset-password endpoint:", error);
    return c.json({ error: "Internal server error while resetting password" }, 500);
  }
});

// Admin-only password reset using authenticated admin session.
app.post("/auth/admin-reset-password", async (c) => {
  try {
    const adminCheck = await requireAdminUser(c);
    if ("error" in adminCheck) {
      return c.json(adminCheck.error, adminCheck.status);
    }

    const { admin, adminUserId } = adminCheck;
    const { targetEmail, newPassword } = await c.req.json();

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

    const normalizedEmail = String(targetEmail).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return c.json({ error: "Invalid email format" }, 400);
    }

    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return c.json({ error: "Password must be at least 8 characters long" }, 400);
    }

    const { data: targetProfile, error: targetProfileError } = await admin
      .from("profiles")
      .select("id, email")
      .ilike("email", normalizedEmail)
      .maybeSingle();

    if (targetProfileError) {
      console.error("Error looking up target profile:", targetProfileError);
      return c.json({ error: "Failed to locate target account" }, 500);
    }

    if (!targetProfile?.id) {
      return c.json({ error: "Unable to process password reset request" }, 400);
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(targetProfile.id, {
      password: newPassword,
    });

    if (updateError) {
      console.error("Error performing admin password reset:", updateError);
      return c.json({ error: "Failed to reset password" }, 500);
    }

    console.log("Admin password reset completed", {
      adminUserId,
      targetUserId: targetProfile.id,
      targetEmail: normalizedEmail,
    });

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

    const { admin, adminUserId } = adminCheck;
    const { email, password, fullName, role = "user" } = await c.req.json();

    const normalizedEmail = String(email || "").trim().toLowerCase();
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
      user_metadata: {
        full_name: safeName,
        created_by_admin: true,
      },
    });

    if (createError || !authData.user) {
      console.error("Admin create user failed:", createError);
      return c.json({ error: createError?.message || "Failed to create user" }, 400);
    }

    const referralCode = `U${crypto.randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
    const { error: profileError } = await admin.from("profiles").upsert({
      id: authData.user.id,
      email: normalizedEmail,
      full_name: safeName,
      role,
      status: "active",
      kyc_status: "pending",
      referral_code: referralCode,
    }, { onConflict: "id" });

    if (profileError) {
      console.error("Admin create user profile failed:", profileError);
      return c.json({ error: "User created, but profile setup failed" }, 500);
    }

    await admin.from("audit_log").insert({
      actor_id: adminUserId,
      action: "admin_create_user",
      target_table: "profiles",
      target_id: authData.user.id,
      details: {
        email: normalizedEmail,
        role,
        createdByAdmin: true,
      },
    });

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

    const { admin, adminUserId } = adminCheck;
    const {
      title,
      message,
      channels = ["in-app"],
      target = "all",
      nType = "announcement",
      data = {},
    } = await c.req.json();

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

    await admin.from("audit_log").insert({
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
    });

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

// Resend OTP (same as send-otp but with rate limiting check)
app.post("/auth/resend-otp", async (c) => {
  try {
    const { email, purpose = "verification" } = await c.req.json();

    if (!email) {
      return c.json({ error: "Email is required" }, 400);
    }

    if (!isValidEmail(email)) {
      return c.json({ error: "Invalid email format" }, 400);
    }

    const rateLimitKey = `rate-limit:otp:${email}`;
    const lastSentData = await kv.get(rateLimitKey);

    // Check rate limit (60 seconds between resends)
    if (lastSentData && Date.now() - lastSentData.timestamp < 60000) {
      const waitTime = Math.ceil((60000 - (Date.now() - lastSentData.timestamp)) / 1000);
      return c.json({
        error: `Please wait ${waitTime} seconds before resending`,
        waitTime,
      }, 429);
    }

    // Generate new OTP
    const otp = generateOTP();
    const otpKey = `otp:${email}:${purpose}`;
    const expiresAt = Date.now() + 10 * 60 * 1000;

    // Store new OTP (HMAC, not plaintext)
    await kv.set(otpKey, {
      otp: await hmacOtp(otp),
      email,
      purpose,
      expiresAt,
      attempts: 0,
    });

    // Update rate limit
    await kv.set(rateLimitKey, { timestamp: Date.now() });

    const html = buildOtpEmailHtml(otp, purpose, "resend");

    // Send email via Resend
    const result = await sendEmailWithResend(
      email,
      purpose === "password-reset" ? "Reset Your TaskCare Password" : "Verify Your TaskCare Account",
      html
    );

    if (!result.success) {
      return c.json({ error: result.error || "Failed to send OTP email" }, 500);
    }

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
