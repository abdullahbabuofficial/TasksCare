/**
 * Referral-flow live e2e for TasksCare.
 *
 * Validates the production referral chain end-to-end against the linked
 * Supabase project:
 *   1. Create an isolated L3 -> L2 -> L1 -> worker referral tree
 *   2. Verify `referral_network` returns the expected level for each referrer
 *   3. Approve a referred worker submission and assert L1/L2/L3 commissions
 *   4. Disable L2/L3 referral toggles and assert only L1 continues earning
 *
 * Skipped automatically when the required secrets are absent so the standard
 * `npm run test` pipeline never touches the network. To run locally:
 *
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<service role>"
 *   $env:VITE_SUPABASE_ANON_KEY = "<anon key>"
 *   npm run test:e2e:money-flow -- tests/e2e/referral-flow.e2e.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "https://zrkulovinrubcegrnxwv.supabase.co";
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SHOULD_RUN = Boolean(ANON_KEY && SERVICE_ROLE_KEY);
const RETRYABLE_FETCH_STATUSES = new Set([
  408, 425, 429, 500, 502, 503, 504, 520, 521, 522, 523, 524, 525, 526, 527,
]);

const suite = SHOULD_RUN ? describe : describe.skip;

if (!SHOULD_RUN) {
  console.warn(
    "[referral-flow.e2e] skipped — set SUPABASE_SERVICE_ROLE_KEY (and VITE_SUPABASE_ANON_KEY) to enable.",
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const retryingFetch: typeof fetch = async (input, init) => {
  const method = (init?.method ?? "GET").toUpperCase();
  const canRetry = method === "GET" || method === "HEAD";
  let lastResponse: Response | undefined;
  let lastError: unknown;

  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(input, init);
      if (!canRetry || !RETRYABLE_FETCH_STATUSES.has(response.status) || attempt === 4) {
        return response;
      }
      lastResponse = response;
    } catch (error) {
      lastError = error;
      if (!canRetry || attempt === 4) {
        throw error;
      }
    }

    await sleep(400 * attempt);
  }

  if (lastResponse) {
    return lastResponse;
  }
  throw lastError ?? new Error("Supabase fetch failed before receiving a response");
};

suite("referral-flow e2e (live Supabase)", () => {
  const ts = Date.now();
  const password = `E2e_ref_${ts}!`;
  const settingKeys = [
    "referral_level1_pct",
    "referral_level2_pct",
    "referral_level3_pct",
    "referral_enabled",
    "referral_level2_enabled",
    "referral_level3_enabled",
  ];

  let admin: SupabaseClient;
  const newAnonClient = (): SupabaseClient =>
    createClient(SUPABASE_URL, ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: retryingFetch },
    });

  const createdUserIds: string[] = [];
  const createdTaskIds: string[] = [];
  let originalSettings: Array<{ key: string; value: unknown }> = [];

  let agentId = "";
  let l1Id = "";
  let l2Id = "";
  let l3Id = "";
  let workerAId = "";
  let workerBId = "";
  let adminUserId = "";

  let adminUserClient: SupabaseClient;
  let agentClient: SupabaseClient;
  let l1Client: SupabaseClient;
  let l2Client: SupabaseClient;
  let l3Client: SupabaseClient;
  let workerAClient: SupabaseClient;
  let workerBClient: SupabaseClient;

  async function createUser(email: string, role: "user" | "agent" | "admin", walletUsd = 0) {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: `Referral ${role} ${ts}` },
    });
    expect(error, `createUser(${email})`).toBeNull();
    const id = data!.user.id;
    createdUserIds.push(id);

    const patch: Record<string, unknown> = {
      role,
      status: "active",
      wallet_usd: walletUsd,
      withdrawals_disabled: false,
      tasks_disabled: false,
      kyc_status: "approved",
    };

    const { error: profErr } = await admin.from("profiles").update(patch).eq("id", id);
    expect(profErr, `profile update(${email})`).toBeNull();

    const { data: profile, error: readErr } = await admin
      .from("profiles")
      .select("id, referral_code")
      .eq("id", id)
      .single();
    expect(readErr, `profile read(${email})`).toBeNull();

    return { id, email, referralCode: profile!.referral_code as string };
  }

  async function signIn(email: string): Promise<SupabaseClient> {
    const client = newAnonClient();
    const { error } = await client.auth.signInWithPassword({ email, password });
    expect(error, `sign-in(${email})`).toBeNull();
    return client;
  }

  async function totalTransactions(userId: string, type: "earning" | "commission") {
    const { data, error } = await admin
      .from("transactions")
      .select("amount_usd")
      .eq("user_id", userId)
      .eq("type", type);
    expect(error, `transactions(${userId}, ${type})`).toBeNull();
    return (data ?? []).reduce((sum, row) => sum + Number(row.amount_usd ?? 0), 0);
  }

  async function duplicateReferralGroups() {
    const { data, error } = await adminUserClient.rpc("admin_referral_overview");
    expect(error, "admin_referral_overview").toBeNull();
    const row = Array.isArray(data) ? data[0] : data;
    return Number(row?.duplicate_relationship_groups ?? 0);
  }

  async function createTask(agent: SupabaseClient, title: string) {
    const { data, error } = await agent.rpc("create_task_atomic", {
      p_title: title,
      p_type: "app_install",
      p_description: "referral e2e",
      p_reward_usd: 1,
      p_difficulty: "easy",
      p_total_slots: 1,
      p_requirements: ["complete the referral test action"],
    });
    expect(error, "create_task_atomic").toBeNull();
    const taskId = data as unknown as string;
    createdTaskIds.push(taskId);

    const { error: publishErr } = await admin
      .from("tasks")
      .update({ status: "available" })
      .eq("id", taskId)
      .eq("status", "pending_review");
    expect(publishErr, "publish task").toBeNull();
    return taskId;
  }

  async function submitAndApprove(worker: SupabaseClient, taskId: string) {
    const { data: subId, error: submitErr } = await worker.rpc("submit_task_proof_atomic", {
      p_task_id: taskId,
      p_proof_url: `https://example.com/${taskId}.png`,
      p_note: "referral e2e proof",
    });
    expect(submitErr, "submit_task_proof_atomic").toBeNull();
    expect(subId).toBeTruthy();

    const { error: approveErr } = await agentClient.rpc("agent_approve_submission", {
      p_submission_id: subId as unknown as string,
    });
    expect(approveErr, "agent_approve_submission").toBeNull();
  }

  async function expectReferralLevel(
    client: SupabaseClient,
    rootReferrer: string,
    userId: string,
    level: number,
  ) {
    const { data, error } = await client.rpc("referral_network", { root_referrer: rootReferrer });
    expect(error, `referral_network(${rootReferrer})`).toBeNull();
    const hit = (data ?? []).find((row) => row.user_id === userId && Number(row.level) === level);
    expect(hit, `missing referral user ${userId} at level ${level}`).toBeTruthy();
  }

  beforeAll(async () => {
    admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: retryingFetch },
    });

    const { data: settings, error: settingsErr } = await admin
      .from("platform_settings")
      .select("key, value")
      .in("key", settingKeys);
    expect(settingsErr, "platform settings lookup").toBeNull();
    originalSettings = (settings ?? []) as Array<{ key: string; value: unknown }>;

    const agent = await createUser(`e2e-ref-agent-${ts}@example.com`, "agent", 10);
    const l3 = await createUser(`e2e-ref-l3-${ts}@example.com`, "user", 0);
    const l2 = await createUser(`e2e-ref-l2-${ts}@example.com`, "user", 0);
    const l1 = await createUser(`e2e-ref-l1-${ts}@example.com`, "user", 0);
    const workerA = await createUser(`e2e-ref-worker-a-${ts}@example.com`, "user", 0);
    const workerB = await createUser(`e2e-ref-worker-b-${ts}@example.com`, "user", 0);
    const adminUser = await createUser(`e2e-ref-admin-${ts}@example.com`, "admin", 0);

    agentId = agent.id;
    l1Id = l1.id;
    l2Id = l2.id;
    l3Id = l3.id;
    workerAId = workerA.id;
    workerBId = workerB.id;
    adminUserId = adminUser.id;

    const profileChain = [
      { id: l1Id, referred_by: l2Id },
      { id: l2Id, referred_by: l3Id },
      { id: workerAId, referred_by: l1Id },
      { id: workerBId, referred_by: l1Id },
    ];
    for (const row of profileChain) {
      const { error } = await admin
        .from("profiles")
        .update({ referred_by: row.referred_by })
        .eq("id", row.id);
      expect(error, `set referred_by for ${row.id}`).toBeNull();
    }

    for (const userId of [workerAId, workerBId]) {
      const { data, error } = await admin.rpc("sync_referral_chain_for_user", { p_user_id: userId });
      expect(error, `sync_referral_chain_for_user(${userId})`).toBeNull();
      expect(Number(data)).toBe(3);
    }

    const { error: settingsWriteErr } = await admin.from("platform_settings").upsert(
      [
        { key: "referral_level1_pct", value: "20" },
        { key: "referral_level2_pct", value: "5" },
        { key: "referral_level3_pct", value: "2" },
        { key: "referral_enabled", value: "true" },
        { key: "referral_level2_enabled", value: "true" },
        { key: "referral_level3_enabled", value: "true" },
      ],
      { onConflict: "key" },
    );
    expect(settingsWriteErr, "seed referral settings").toBeNull();

    adminUserClient = await signIn(adminUser.email);
    agentClient = await signIn(agent.email);
    l1Client = await signIn(l1.email);
    l2Client = await signIn(l2.email);
    l3Client = await signIn(l3.email);
    workerAClient = await signIn(workerA.email);
    workerBClient = await signIn(workerB.email);
  }, 120_000);

  afterAll(async () => {
    if (originalSettings.length > 0) {
      await admin.from("platform_settings").upsert(originalSettings, { onConflict: "key" });
    }

    if (createdTaskIds.length > 0) {
      await admin.from("audit_log").delete().in("target_id", createdTaskIds);
      await admin.from("task_submissions").delete().in("task_id", createdTaskIds);
      await admin.from("tasks").delete().in("id", createdTaskIds);
    }

    if (createdUserIds.length > 0) {
      await admin.from("audit_log").delete().in("actor_id", createdUserIds);
      await admin.from("referrals").delete().in("user_id", createdUserIds);
      await admin.from("referrals").delete().in("referrer_id", createdUserIds);
      await admin.from("transactions").delete().in("user_id", createdUserIds);
      for (const id of createdUserIds) {
        await admin.auth.admin.deleteUser(id);
      }
    }
  }, 120_000);

  it("returns the correct levels in referral_network for each referrer", async () => {
    await expectReferralLevel(l1Client, l1Id, workerAId, 1);
    await expectReferralLevel(l2Client, l2Id, workerAId, 2);
    await expectReferralLevel(l3Client, l3Id, workerAId, 3);
    expect(await duplicateReferralGroups()).toBe(0);
  });

  it("credits L1, L2, and L3 commissions when all referral levels are enabled", async () => {
    const taskId = await createTask(agentClient, `e2e referral commissions ${ts}`);
    await submitAndApprove(workerAClient, taskId);

    const workerEarnings = await totalTransactions(workerAId, "earning");
    const l1Commission = await totalTransactions(l1Id, "commission");
    const l2Commission = await totalTransactions(l2Id, "commission");
    const l3Commission = await totalTransactions(l3Id, "commission");

    expect(workerEarnings).toBe(1);
    expect(l1Commission).toBe(0.2);
    expect(l2Commission).toBe(0.05);
    expect(l3Commission).toBe(0.02);
  });

  it("stops L2 and L3 commissions when the admin toggles are disabled", async () => {
    const { error: toggleErr } = await adminUserClient.rpc("admin_update_referral_settings", {
      p_level1_pct: 20,
      p_level2_pct: 5,
      p_level3_pct: 2,
      p_referral_enabled: true,
      p_level2_enabled: false,
      p_level3_enabled: false,
      p_fraud_detection: true,
    });
    expect(toggleErr, "disable L2/L3 toggles").toBeNull();

    const taskId = await createTask(agentClient, `e2e referral toggles ${ts}`);
    await submitAndApprove(workerBClient, taskId);

    const l1Commission = await totalTransactions(l1Id, "commission");
    const l2Commission = await totalTransactions(l2Id, "commission");
    const l3Commission = await totalTransactions(l3Id, "commission");

    expect(l1Commission).toBe(0.4);
    expect(l2Commission).toBe(0.05);
    expect(l3Commission).toBe(0.02);
  });

  it("audits referral settings changes and rejects invalid percentages", async () => {
    const { error } = await adminUserClient.rpc("admin_update_referral_settings", {
      p_level1_pct: 20,
      p_level2_pct: 5,
      p_level3_pct: 2,
      p_referral_enabled: true,
      p_level2_enabled: true,
      p_level3_enabled: true,
      p_fraud_detection: true,
    });
    expect(error, "admin_update_referral_settings").toBeNull();

    const { data: auditRows, error: auditErr } = await admin
      .from("audit_log")
      .select("id")
      .eq("actor_id", adminUserId)
      .eq("action", "admin_update_referral_settings")
      .limit(1);
    expect(auditErr, "settings audit lookup").toBeNull();
    expect(auditRows ?? []).toHaveLength(1);

    const { error: invalidErr } = await adminUserClient.rpc("admin_update_referral_settings", {
      p_level1_pct: 101,
      p_level2_pct: 5,
      p_level3_pct: 2,
      p_referral_enabled: true,
      p_level2_enabled: true,
      p_level3_enabled: true,
      p_fraud_detection: true,
    });
    expect(invalidErr).not.toBeNull();
  });

  it("keeps the agent wallet at the escrowed amount after approvals", async () => {
    const { data, error } = await admin.from("profiles").select("wallet_usd").eq("id", agentId).single();
    expect(error, "agent wallet lookup").toBeNull();
    expect(Number(data!.wallet_usd)).toBe(8);
  });
});
