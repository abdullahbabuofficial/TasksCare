#!/usr/bin/env node
/**
 * Seed 4 deterministic test accounts on the live database.
 * Idempotent: if an account already exists, the role is patched and the
 * password is reset to the canonical test password.
 *
 * Usage:
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<service role>"
 *   node scripts/seed-test-accounts.mjs
 */
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ??
  process.env.SUPABASE_URL ??
  "https://zrkulovinrubcegrnxwv.supabase.co";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SERVICE_ROLE_KEY) {
  console.error("[seed] SUPABASE_SERVICE_ROLE_KEY is required");
  process.exit(1);
}

const PASSWORD = "Test@1234";

const ACCOUNTS = [
  { email: "test@user.com",       role: "user",  name: "Test User" },
  { email: "test@agents.com",     role: "agent", name: "Test Agent" },
  { email: "test@superadmin.com", role: "admin", name: "Test Super Admin", isSuperAdmin: true },
  { email: "test@admin.com",      role: "admin", name: "Test Admin" },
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
    await setSuperAdminEmail(superAdmin.email);
  }

  console.log("\n[seed] Done. Credentials:");
  for (const r of results) {
    const flag = r.isSuperAdmin ? "  (super admin)" : "";
    console.log(`  ${r.email.padEnd(26)}  role=${r.role.padEnd(5)}${flag}  password=${PASSWORD}`);
  }
}

main().catch((err) => {
  console.error("\n[seed] failed:", err.message ?? err);
  process.exit(1);
});
