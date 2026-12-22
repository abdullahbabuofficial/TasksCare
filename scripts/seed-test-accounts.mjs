#!/usr/bin/env node
/**
 * Seed deterministic test accounts on the live database.
 * Idempotent: if an account already exists, the role is patched and the
 * password is reset to the canonical test password.
 *
 * Loads `.env.local` then `.env` from the repo root (does not override
 * variables already set in the environment).
 *
 * Usage:
 *   SEED_TEST_PASSWORD='...' npm run seed:test-accounts
 *   # or: SEED_TEST_PASSWORD='...' SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed-test-accounts.mjs
 *
 * Production safety guards:
 *   - Refuses to target production ref (zrkulovinrubcegrnxwv) unless ALLOW_PROD_SEED=1
 *   - Refuses to overwrite platform_settings.superAdminEmail on production unless
 *     ALLOW_PROD_SUPERADMIN_OVERRIDE=1
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvFiles() {
  for (const name of [".env.local", ".env"]) {
    const filePath = path.join(process.cwd(), name);
    if (!fs.existsSync(filePath)) continue;
    const text = fs.readFileSync(filePath, "utf8");
    for (let line of text.split("\n")) {
      line = line.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  }
}

loadEnvFiles();

/** Decode `ref` from a Supabase JWT (anon or service_role). */
function jwtProjectRef(jwt) {
  if (!jwt || typeof jwt !== "string") return null;
  try {
    const part = jwt.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
    const payload = JSON.parse(Buffer.from(b64 + pad, "base64").toString("utf8"));
    return payload.ref ?? null;
  } catch {
    return null;
  }
}

function urlProjectRef(url) {
  if (!url || typeof url !== "string") return null;
  try {
    const host = new URL(url.trim()).hostname;
    const m = host.match(/^([a-z0-9]+)\.supabase\.co$/i);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

const PROD_PROJECT_REF = "zrkulovinrubcegrnxwv";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const PASSWORD = process.env.SEED_TEST_PASSWORD;

if (!SERVICE_ROLE_KEY) {
  console.error(
    "[seed] SUPABASE_SERVICE_ROLE_KEY is required (set in .env or the shell).",
  );
  process.exit(1);
}

if (!PASSWORD || PASSWORD.length < 12) {
  console.error(
    "[seed] SEED_TEST_PASSWORD is required and must be at least 12 characters long.",
  );
  process.exit(1);
}

const keyRef = jwtProjectRef(SERVICE_ROLE_KEY);
const viteRef = urlProjectRef(process.env.VITE_SUPABASE_URL ?? "");
const explicitSeedUrl = process.env.SUPABASE_URL?.trim();

if (
  keyRef &&
  viteRef &&
  keyRef !== viteRef &&
  !explicitSeedUrl
) {
  console.error(
    "[seed] SUPABASE_SERVICE_ROLE_KEY belongs to a different Supabase project than VITE_SUPABASE_URL.",
  );
  console.error(`      service_role JWT ref: ${keyRef}`);
  console.error(`      VITE_SUPABASE_URL ref:  ${viteRef}`);
  console.error(
    "      Fix: copy Settings → API → service_role from the SAME project as VITE_SUPABASE_URL,",
  );
  console.error(
    "      or set SUPABASE_URL=https://<matching-ref>.supabase.co if you intentionally seed another project.",
  );
  process.exit(1);
}

const SUPABASE_URL =
  explicitSeedUrl ||
  process.env.VITE_SUPABASE_URL?.trim() ||
  (keyRef ? `https://${keyRef}.supabase.co` : null);

if (!SUPABASE_URL) {
  console.error(
    "[seed] SUPABASE_URL or VITE_SUPABASE_URL is required (no default production target).",
  );
  process.exit(1);
}

const targetRef = urlProjectRef(SUPABASE_URL) ?? keyRef;
const isProductionTarget =
  targetRef === PROD_PROJECT_REF ||
  keyRef === PROD_PROJECT_REF ||
  SUPABASE_URL.includes(PROD_PROJECT_REF);

if (isProductionTarget && process.env.ALLOW_PROD_SEED !== "1") {
  console.error(
    `[seed] Refusing to seed production Supabase project (${PROD_PROJECT_REF}).`,
  );
  console.error(
    "       Set ALLOW_PROD_SEED=1 explicitly if you intend to seed production.",
  );
  process.exit(1);
}

const ACCOUNTS = [
  { email: "test@user.com",        role: "user",       name: "Test User" },
  { email: "test@agents.com",      role: "agent",      name: "Test Agent" },
  { email: "test@consultant.com", role: "consultant", name: "Test Consultant" },
  { email: "test@superadmin.com",  role: "admin",      name: "Test Super Admin", isSuperAdmin: true },
  { email: "test@admin.com",       role: "admin",      name: "Test Admin" },
];

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function findExistingId(email) {
  const { data } = await admin
    .from("profiles")
    .select("id, email")
    .ilike("email", email)
    .maybeSingle();
  return data?.id ?? null;
}

async function ensureAccount({ email, role, name, isSuperAdmin = false }) {
  let userId = null;

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: name, role, seeded: true },
  });

  if (createError) {
    const msg = createError.message ?? String(createError);
    const alreadyExists =
      /already (been )?registered|already exists|duplicate key|email_address_taken|email rate limit|user_already_exists/i.test(msg);
    if (!alreadyExists) {
      throw new Error(`createUser(${email}): ${msg}`);
    }
    userId = await findExistingId(email);
    if (!userId) {
      throw new Error(`createUser(${email}) said exists, but profile lookup found nothing: ${msg}`);
    }
    const { error: updErr } = await admin.auth.admin.updateUserById(userId, {
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: name, role, seeded: true },
    });
    if (updErr) throw new Error(`updateUserById(${email}): ${updErr.message}`);
    console.log(`  → reset password + metadata for existing ${email}`);
  } else {
    userId = created.user.id;
    console.log(`  → created ${email}`);
  }

  // Patch profile to the desired role + status.
  const patch = {
    role,
    full_name: name,
    status: "active",
    withdrawals_disabled: false,
    tasks_disabled: false,
    access_restriction_note: null,
  };
  if (role === "admin") {
    patch.kyc_status = "approved";
  }
  const { error: profErr } = await admin.from("profiles").update(patch).eq("id", userId);
  if (profErr) throw new Error(`profile patch(${email}): ${profErr.message}`);

  return { id: userId, email, role, isSuperAdmin };
}

async function setSuperAdminEmail(email) {
  const { error } = await admin
    .from("platform_settings")
    .upsert({ key: "superAdminEmail", value: email }, { onConflict: "key" });
  if (error) throw new Error(`set superAdminEmail: ${error.message}`);
  console.log(`  → platform_settings.superAdminEmail = ${email}`);
}

async function main() {
  console.log(`[seed] Creating/updating ${ACCOUNTS.length} test accounts on ${SUPABASE_URL}`);
  const results = [];
  for (const acct of ACCOUNTS) {
    const r = await ensureAccount(acct);
    results.push(r);
  }

  const superAdmin = results.find((r) => r.isSuperAdmin);
  if (superAdmin) {
    if (isProductionTarget && process.env.ALLOW_PROD_SUPERADMIN_OVERRIDE !== "1") {
      console.log(
        "  → skipping platform_settings.superAdminEmail overwrite on production (set ALLOW_PROD_SUPERADMIN_OVERRIDE=1 to allow)",
      );
    } else {
      await setSuperAdminEmail(superAdmin.email);
    }
  }

  console.log("\n[seed] Done. Credentials:");
  for (const r of results) {
    const flag = r.isSuperAdmin ? "  (super admin)" : "";
    console.log(`  ${r.email.padEnd(26)}  role=${r.role.padEnd(5)}${flag}  password=[REDACTED]`);
  }
}

main().catch((err) => {
  console.error("\n[seed] failed:", err.message ?? err);
  process.exit(1);
});
