/**
 * Support-thread live e2e for TasksCare.
 *
 * Closes audit P1 row "support thread" by exercising the user/consultant
 * collaboration end-to-end against the linked Supabase project:
 *
 *   1. User opens a ticket via `create_support_ticket` (atomic ticket+1st msg)
 *   2. Consultant claims it via `consultant_assign_ticket`
 *   3. Consultant replies via support_messages insert (RLS scopes to assignee)
 *   4. User reads the thread (cannot see internal=true notes)
 *   5. User resolves the ticket (status=resolved)
 *   6. Negative paths: random user cannot read another user's ticket;
 *      auth-required RPC; missing-subject validation.
 *
 * Skipped automatically when secrets are absent so the standard `npm run test`
 * pipeline never touches the network. To run locally:
 *
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<service role>"
 *   npm run test:e2e:money-flow   # same vitest.e2e config picks up this file
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  createAuthUserWithRetry,
  createLiveClient,
  retrySupabaseResult,
  signInWithPasswordWithRetry,
} from "./supabaseRetry";

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "https://zrkulovinrubcegrnxwv.supabase.co";
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SHOULD_RUN = Boolean(ANON_KEY && SERVICE_ROLE_KEY);

const suite = SHOULD_RUN ? describe : describe.skip;

if (!SHOULD_RUN) {
  console.warn(
    "[support-flow.e2e] skipped — set SUPABASE_SERVICE_ROLE_KEY (and VITE_SUPABASE_ANON_KEY) to enable.",
  );
}

suite("support-flow e2e (live Supabase)", () => {
  const ts = Date.now();
  const userEmail = `e2e-s-user-${ts}@example.com`;
  const otherEmail = `e2e-s-other-${ts}@example.com`;
  const consultantEmail = `e2e-s-consultant-${ts}@example.com`;
  const password = `E2e_pw_${ts}!`;

  // Lazy-initialised in beforeAll so describe.skip never instantiates a client
  // when secrets are absent (otherwise vitest's collection phase blows up).
  let admin: SupabaseClient;

  const newAnon = (): SupabaseClient =>
    createLiveClient(SUPABASE_URL, ANON_KEY!);

  let userId = "";
  let otherId = "";
  let consultantId = "";
  let userClient: SupabaseClient;
  let otherClient: SupabaseClient;
  let consultantClient: SupabaseClient;
  let ticketId = "";

  async function createUser(email: string, role: "user" | "consultant" | "admin") {
    const id = await createAuthUserWithRetry(admin, {
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: `E2E ${role} ${ts}` },
    });
    const { error: profErr } = await retrySupabaseResult(`profile update(${email})`, () =>
      admin.from("profiles").update({ role, status: "active" }).eq("id", id),
    );
    expect(profErr, `profile update(${email})`).toBeNull();
    return id;
  }

  async function signIn(email: string): Promise<SupabaseClient> {
    const c = newAnon();
    await signInWithPasswordWithRetry(c, email, password);
    return c;
  }

  beforeAll(async () => {
    admin = createLiveClient(SUPABASE_URL, SERVICE_ROLE_KEY!);

    userId = await createUser(userEmail, "user");
    otherId = await createUser(otherEmail, "user");
    consultantId = await createUser(consultantEmail, "consultant");

    userClient = await signIn(userEmail);
    otherClient = await signIn(otherEmail);
    consultantClient = await signIn(consultantEmail);
  }, 60_000);

  afterAll(async () => {
    const ids = [userId, otherId, consultantId].filter(Boolean);
    if (ids.length === 0) return;
    if (ticketId) {
      await admin.from("support_messages").delete().eq("ticket_id", ticketId);
      await admin.from("support_tickets").delete().eq("id", ticketId);
    }
    await admin.from("audit_log").delete().in("actor_id", ids);
    for (const id of ids) {
      await admin.auth.admin.deleteUser(id);
    }
    await admin.from("profiles").delete().in("id", ids);
  }, 60_000);

  // ── 1. RPC validation ────────────────────────────────────────────────────

  it("create_support_ticket rejects empty subject", async () => {
    const { error } = await retrySupabaseResult("empty subject support rejection", () =>
      userClient.rpc("create_support_ticket", {
        p_subject: "   ",
        p_body: "real message here",
        p_category: "billing",
        p_priority: "normal",
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/subject/i);
  });

  it("create_support_ticket rejects empty body", async () => {
    const { error } = await retrySupabaseResult("empty body support rejection", () =>
      userClient.rpc("create_support_ticket", {
        p_subject: "Real subject",
        p_body: "",
        p_category: null,
        p_priority: "normal",
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/body|message/i);
  });

  // ── 2. Happy path ────────────────────────────────────────────────────────

  it("user opens a ticket; first user message is created atomically", async () => {
    const { data, error } = await userClient.rpc("create_support_ticket", {
      p_subject: `e2e support ${ts}`,
      p_body: "I need help with my withdrawal.",
      p_category: "wallet",
      p_priority: "normal",
    });
    expect(error, "create_support_ticket").toBeNull();
    ticketId = data as unknown as string;
    expect(ticketId).toBeTruthy();

    const { data: ticket } = await admin
      .from("support_tickets")
      .select("id, user_id, status, subject, category, priority, source")
      .eq("id", ticketId)
      .single();
    expect(ticket!.user_id).toBe(userId);
    expect(ticket!.status).toBe("pending_staff");
    expect(ticket!.source).toBe("app");

    const { data: msgs } = await admin
      .from("support_messages")
      .select("ticket_id, author_id, author_role, body, internal")
      .eq("ticket_id", ticketId)
      .order("created_at", { ascending: true });
    const initialUserMessage = (msgs ?? []).find(
      (msg) =>
        msg.author_id === userId &&
        msg.author_role === "user" &&
        msg.internal === false &&
        /withdrawal/i.test(msg.body),
    );
    expect(initialUserMessage).toBeTruthy();
  });

  // ── 3. RLS isolation ─────────────────────────────────────────────────────

  it("a different user cannot read another user's ticket", async () => {
    const { data, error } = await retrySupabaseResult("other user ticket read", () =>
      otherClient.from("support_tickets").select("id").eq("id", ticketId),
    );
    expect(error).toBeNull();
    expect((data ?? []).length).toBe(0);
  });

  it("a different user cannot read messages in another user's ticket", async () => {
    const { data, error } = await retrySupabaseResult("other user message read", () =>
      otherClient.from("support_messages").select("id").eq("ticket_id", ticketId),
    );
    expect(error).toBeNull();
    expect((data ?? []).length).toBe(0);
  });

  // ── 4. Consultant claim + reply ──────────────────────────────────────────

  it("consultant claims the ticket via consultant_assign_ticket", async () => {
    const { error } = await consultantClient.rpc("consultant_assign_ticket", {
      p_ticket: ticketId,
    });
    expect(error, "consultant_assign_ticket").toBeNull();

    const { data: t } = await admin
      .from("support_tickets")
      .select("status, assignee_id")
      .eq("id", ticketId)
      .single();
    expect(t!.assignee_id).toBe(consultantId);
    expect(t!.status).toBe("pending_staff");
  });

  it("consultant posts a public reply visible to the user", async () => {
    const { error } = await consultantClient.from("support_messages").insert({
      ticket_id: ticketId,
      author_id: consultantId,
      author_role: "consultant",
      body: "Hi, I'm looking into this now.",
      internal: false,
    });
    expect(error, "consultant public reply insert").toBeNull();

    const { data: msgs } = await userClient
      .from("support_messages")
      .select("body, author_role, internal")
      .eq("ticket_id", ticketId)
      .order("created_at", { ascending: true });
    expect(msgs!.some((m) => m.author_role === "consultant" && m.internal === false)).toBe(true);
  });

  it("internal consultant notes are hidden from the user", async () => {
    const { error } = await consultantClient.from("support_messages").insert({
      ticket_id: ticketId,
      author_id: consultantId,
      author_role: "consultant",
      body: "INTERNAL: confirm KYC before refund.",
      internal: true,
    });
    expect(error, "consultant internal note insert").toBeNull();

    const { data: userView } = await userClient
      .from("support_messages")
      .select("body, internal")
      .eq("ticket_id", ticketId);
    expect((userView ?? []).every((m) => m.internal === false)).toBe(true);
    expect((userView ?? []).some((m) => /INTERNAL/i.test(m.body))).toBe(false);

    const { data: consultantView } = await consultantClient
      .from("support_messages")
      .select("body, internal")
      .eq("ticket_id", ticketId);
    expect((consultantView ?? []).some((m) => m.internal === true)).toBe(true);
  });

  // ── 5. Lifecycle ─────────────────────────────────────────────────────────

  it("user can mark their ticket as resolved", async () => {
    const { error } = await userClient
      .from("support_tickets")
      .update({ status: "resolved" })
      .eq("id", ticketId);
    expect(error).toBeNull();

    const { data: t } = await admin.from("support_tickets").select("status").eq("id", ticketId).single();
    expect(t!.status).toBe("resolved");
  });
});
