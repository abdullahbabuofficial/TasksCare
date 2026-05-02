#!/usr/bin/env node
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://zrkulovinrubcegrnxwv.supabase.co";
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inpya3Vsb3ZpbnJ1YmNlZ3JueHd2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMzQ5MjYsImV4cCI6MjA5MjgxMDkyNn0.mxIn3fVbCbqj4OrG8RbUT1fvXUmuDm6UxurAqTHs_U0";

const ACCOUNTS = [
  { email: "test@user.com",       expected: "user"  },
  { email: "test@agents.com",     expected: "agent" },
  { email: "test@superadmin.com", expected: "admin", superAdmin: true },
  { email: "test@admin.com",      expected: "admin" },
];

for (const acct of ACCOUNTS) {
  const sb = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.signInWithPassword({ email: acct.email, password: "Test@1234" });
  if (error) {
    console.log(`  ❌ ${acct.email.padEnd(26)} sign-in failed: ${error.message}`);
    continue;
  }
  const userId = data.user.id;
  const { data: profile } = await sb.from("profiles").select("role").eq("id", userId).single();
  const flag = acct.superAdmin ? " (super admin)" : "";
  const ok = profile?.role === acct.expected;
  const icon = ok ? "✅" : "❌";
  console.log(`  ${icon} ${acct.email.padEnd(26)} signed in, role=${profile?.role}${flag}`);
  await sb.auth.signOut();
}
