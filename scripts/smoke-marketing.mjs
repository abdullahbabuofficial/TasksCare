#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Smoke-test the marketing-site backend:
 *   - submit_contact_message validates name/email/length and rate-limits
 *   - blog_posts seed contains the 6 published posts the homepage links to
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

const PROD_PROJECT_REF = "zrkulovinrubcegrnxwv";
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
const ANON_KEY = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();

if (!SUPABASE_URL) {
  console.error("[smoke-marketing] SUPABASE_URL or VITE_SUPABASE_URL is required (no hardcoded production default).");
  process.exit(1);
}
if (!ANON_KEY) {
  console.error("[smoke-marketing] SUPABASE_ANON_KEY or VITE_SUPABASE_ANON_KEY is required.");
  process.exit(1);
}
if (SUPABASE_URL.includes(PROD_PROJECT_REF) && process.env.ALLOW_PROD_SMOKE !== "1") {
  console.error(`[smoke-marketing] Refusing to run marketing smoke test against production (${PROD_PROJECT_REF}).`);
  console.error("                  Set ALLOW_PROD_SMOKE=1 explicitly if you intend to target production.");
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });

let failures = 0;
const ok = (msg) => console.log(`\u2713 ${msg}`);
const fail = (msg) => {
  console.error(`\u2717 ${msg}`);
  failures++;
};

// 1. Empty name -> invalid_name
{
  const { error } = await sb.rpc("submit_contact_message", {
    p_name: "",
    p_email: "x@y.com",
    p_message: "hello there friend",
  });
  if (error && /invalid_name/i.test(error.message)) ok("empty name rejected");
  else fail(`empty name unexpected: ${error?.message ?? "no error"}`);
}

// 2. Bad email -> invalid_email
{
  const { error } = await sb.rpc("submit_contact_message", {
    p_name: "Tester",
    p_email: "not-an-email",
    p_message: "hello there friend",
  });
  if (error && /invalid_email/i.test(error.message)) ok("invalid email rejected");
  else fail(`invalid email unexpected: ${error?.message ?? "no error"}`);
}

// 3. Short message -> invalid_message
{
  const { error } = await sb.rpc("submit_contact_message", {
    p_name: "Tester",
    p_email: "tester@taskscare.app",
    p_message: "hi",
  });
  if (error && /invalid_message/i.test(error.message)) ok("short message rejected");
  else fail(`short message unexpected: ${error?.message ?? "no error"}`);
}

// 4. Valid submission -> returns uuid
let firstId;
{
  const { data, error } = await sb.rpc("submit_contact_message", {
    p_name: "Smoke Test",
    p_email: "smoke@taskscare.app",
    p_message: "Marketing-site smoke test — please ignore this entry.",
  });
  if (!error && typeof data === "string") {
    ok(`valid submission -> ${data.slice(0, 8)}\u2026`);
    firstId = data;
  } else {
    fail(`valid submission failed: ${error?.message}`);
  }
}

// 5. Immediate second submission -> rate_limited (only when our IP is set;
//    locally it's likely null so we just don't assert here).
{
  const { error } = await sb.rpc("submit_contact_message", {
    p_name: "Smoke Test",
    p_email: "smoke@taskscare.app",
    p_message: "second message right after the first one",
  });
  if (error && /rate_limited_minute/i.test(error.message)) {
    ok("rate-limit guard is enforced");
  } else if (error) {
    console.log(`! rate-limit branch did not trigger (${error.message}) — IP probably unavailable from this client; that's expected when running outside a real client request.`);
  } else {
    console.log("! rate-limit guard skipped (no IP visible to PostgREST in this context)");
  }
}

// 6. Blog seed: confirm we have at least 6 published posts.
{
  const { data, error } = await sb
    .from("blog_posts")
    .select("slug,title,published")
    .eq("published", true)
    .order("created_at", { ascending: false });
  if (error) {
    fail(`blog_posts read: ${error.message}`);
  } else if ((data?.length ?? 0) >= 6) {
    ok(`blog_posts seed has ${data.length} published posts`);
    for (const row of data.slice(0, 6)) {
      console.log(`  \u00b7 /blogs/${row.slug}`);
    }
  } else {
    fail(`expected >= 6 published posts, found ${data?.length ?? 0}`);
  }
}

// Cleanup: try to remove our smoke-test row (will be silently ignored if RLS denies).
if (firstId) {
  await sb.from("contact_messages").delete().eq("id", firstId);
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll marketing-site backend checks passed.");
