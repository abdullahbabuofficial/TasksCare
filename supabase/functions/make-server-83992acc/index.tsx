import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import * as kv from "./kv_store.tsx";
const app = new Hono();

// Enable logger
app.use('*', logger(console.log));

// CORS: production = www + apex taskscare.com (and other product domains as needed), e.g.
// CORS_ALLOWED_ORIGINS="https://www.taskscare.com,https://taskscare.com,http://localhost:5173"
// Omit for dev (*); in production list every web origin that calls this Edge function.
const corsOrigins = Deno.env.get("CORS_ALLOWED_ORIGINS")?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];

app.use(
  "/*",
  cors({
    origin: (origin) => {
      if (corsOrigins.length === 0) {
        return "*";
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

// ─── OTP Routes ──────────────────────────────────────────────────────────────

// Send OTP to email
app.post("/make-server-83992acc/auth/send-otp", async (c) => {
  try {
    const { email, purpose = "verification" } = await c.req.json();

    if (!email) {
      return c.json({ error: "Email is required" }, 400);
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return c.json({ error: "Invalid email format" }, 400);
    }

    // Generate OTP
    const otp = generateOTP();
    const otpKey = `otp:${email}:${purpose}`;

    // Store OTP in KV with timestamp (expires in 10 minutes)
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes
    await kv.set(otpKey, {
      otp,
      email,
      purpose,
      expiresAt,
      attempts: 0,
    });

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
app.post("/make-server-83992acc/auth/verify-otp", async (c) => {
  try {
    const { email, otp, purpose = "verification" } = await c.req.json();

    if (!email || !otp) {
      return c.json({ error: "Email and OTP are required" }, 400);
    }

    const otpKey = `otp:${email}:${purpose}`;

    // Get stored OTP data
    const storedData = await kv.get(otpKey);

    if (!storedData) {
      return c.json({ error: "OTP not found or expired" }, 400);
    }

    // Check if OTP is expired
    if (Date.now() > storedData.expiresAt) {
      await kv.del(otpKey); // Clean up expired OTP
      return c.json({ error: "OTP has expired. Please request a new one" }, 400);
    }

    // Check attempts (max 5 attempts)
    if (storedData.attempts >= 5) {
      await kv.del(otpKey);
      return c.json({ error: "Too many failed attempts. Please request a new OTP" }, 400);
    }

    // Verify OTP
    if (storedData.otp !== otp) {
      // Increment attempts
      storedData.attempts += 1;
      await kv.set(otpKey, storedData);

      return c.json({
        error: "Invalid OTP",
        attemptsRemaining: 5 - storedData.attempts,
      }, 400);
    }

    // OTP is valid - delete it
    await kv.del(otpKey);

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

// Resend OTP (same as send-otp but with rate limiting check)
app.post("/make-server-83992acc/auth/resend-otp", async (c) => {
  try {
    const { email, purpose = "verification" } = await c.req.json();

    if (!email) {
      return c.json({ error: "Email is required" }, 400);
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

    // Store new OTP
    await kv.set(otpKey, {
      otp,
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

app.get("/make-server-83992acc/health", (c) => {
  return c.json({ status: "ok" });
});

Deno.serve(app.fetch);