/**
 * Money-flow live e2e for TasksCare.
 *
 * Validates the full escrow flow against the live Supabase project:
 *   1. Agent funds a campaign  → wallet locked at task creation (escrow)
 *   2. Worker submits a proof  → reward sourced server-side
 *   3. Agent approves          → worker credited from the reserve, slots tick
 *   4. Slots fill              → task auto-flips to 'expired'
 *   5. Half-spent task archive → unspent budget refunded to the agent
 *
 * Skipped automatically when the required secrets are absent so the standard
 * `npm run test` pipeline never tries to run this. To run locally:
 *
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<service role>"
 *   npm run test:e2e:money-flow
 *
 * Test users use a timestamped suffix; if the suite is interrupted the same
 * suffix can be cleaned manually by joining on the `e2e-…@example.com` prefix.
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
  process.env.VITE_SUPABASE_URL ??
  process.env.SUPABASE_URL ??
  "https://zrkulovinrubcegrnxwv.supabase.co";
const ANON_KEY =
  process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const SHOULD_RUN = Boolean(ANON_KEY && SERVICE_ROLE_KEY);

const suite = SHOULD_RUN ? describe : describe.skip;

if (!SHOULD_RUN) {
  console.warn(
    "[money-flow.e2e] skipped — set SUPABASE_SERVICE_ROLE_KEY (and VITE_SUPABASE_ANON_KEY) to enable.",
  );
}

suite("money-flow e2e (live Supabase)", () => {
  const ts = Date.now();
  const agent1Email = `e2e-agent-${ts}@example.com`;
  const agent2Email = `e2e-agent2-${ts}@example.com`;
  const worker1Email = `e2e-worker1-${ts}@example.com`;
  const worker2Email = `e2e-worker2-${ts}@example.com`;
  const password = `E2e_pw_${ts}!`;

  // The service-role client bypasses RLS and the wallet guard
  // (`auth.role() = 'service_role'` short-circuits in `guard_profile_sensitive_updates`).
  // Lazy-initialised in beforeAll so describe.skip never instantiates a client
  // when secrets are absent (otherwise vitest's collection phase blows up).
  let admin: SupabaseClient;

  const newAnonClient = (): SupabaseClient =>
    createLiveClient(SUPABASE_URL, ANON_KEY!);

  let agent1Id = "";
  let agent2Id = "";
  let worker1Id = "";
  let worker2Id = "";
  let agentClient: SupabaseClient;
  let agent2Client: SupabaseClient;
  let worker1Client: SupabaseClient;
  let worker2Client: SupabaseClient;
  let taskId = "";
  let archiveTaskId = "";

  async function getProfile(userId: string) {
    const { data, error } = await retrySupabaseResult(`profile lookup(${userId})`, () =>
      admin
        .from("profiles")
        .select("id, role, wallet_usd, status")
        .eq("id", userId)
        .single(),
    );
    expect(error, "profile lookup").toBeNull();
    return data!;
  }

  async function getTask(id: string) {
    const { data, error } = await retrySupabaseResult(`task lookup(${id})`, () =>
      admin
        .from("tasks")
        .select("id, status, slots_available, total_slots, reward_usd, created_by")
        .eq("id", id)
        .single(),
    );
    expect(error, "task lookup").toBeNull();
    return data!;
  }

  // Agent-created tasks now start in `pending_review` — service-role flips to
  // `available` to simulate an admin approving the task for publish.
  async function publishTaskAsAdmin(id: string) {
    const { error } = await retrySupabaseResult(`publish task(${id})`, () =>
      admin
        .from("tasks")
        .update({ status: "available" })
        .eq("id", id)
        .eq("status", "pending_review"),
    );
    expect(error, "publish task as admin").toBeNull();
  }

  async function createTestUser(email: string, role: "user" | "agent", initialWalletUsd = 0) {
    const id = await createAuthUserWithRetry(admin, {
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: `E2E ${role} ${ts}` },
    });

    const { error: profErr } = await retrySupabaseResult(`profile update(${email})`, () =>
      admin
        .from("profiles")
        .update({ role, wallet_usd: initialWalletUsd })
        .eq("id", id),
    );
    expect(profErr, `profile update(${email})`).toBeNull();
    return id;
  }

  async function signIn(email: string): Promise<SupabaseClient> {
    const client = newAnonClient();
    await signInWithPasswordWithRetry(client, email, password);
    return client;
  }

  beforeAll(async () => {
    admin = createLiveClient(SUPABASE_URL, SERVICE_ROLE_KEY!);

    agent1Id = await createTestUser(agent1Email, "agent", 10);
    agent2Id = await createTestUser(agent2Email, "agent", 5);
    worker1Id = await createTestUser(worker1Email, "user", 0);
    worker2Id = await createTestUser(worker2Email, "user", 0);

    agentClient = await signIn(agent1Email);
    agent2Client = await signIn(agent2Email);
    worker1Client = await signIn(worker1Email);
    worker2Client = await signIn(worker2Email);
  }, 60_000);

  afterAll(async () => {
    const userIds = [agent1Id, agent2Id, worker1Id, worker2Id].filter(Boolean);
    if (userIds.length === 0) return;
    const taskIds = [taskId, archiveTaskId].filter(Boolean);
    for (const id of taskIds) {
      await admin.from("audit_log").delete().eq("target_id", id);
      await admin.from("task_submissions").delete().eq("task_id", id);
      await admin.from("tasks").delete().eq("id", id);
    }
    await admin.from("audit_log").delete().in("actor_id", userIds);
    await admin.from("transactions").delete().in("user_id", userIds);
    await admin.from("task_submissions").delete().in("user_id", userIds);
    await admin.from("tasks").delete().in("created_by", userIds);
    for (const id of userIds) {
      await admin.auth.admin.deleteUser(id);
    }
    await admin.from("profiles").delete().in("id", userIds);
  }, 60_000);

  // ── 1. Negative paths ─────────────────────────────────────────────────────

  it("worker (role=user) cannot create a task", async () => {
    const { error } = await retrySupabaseResult("worker forbidden create_task_atomic", () =>
      worker1Client.rpc("create_task_atomic", {
        p_title: "should fail",
        p_type: "app_install",
        p_description: "x",
        p_reward_usd: 0.5,
        p_difficulty: "easy",
        p_total_slots: 1,
        p_requirements: [],
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/agents or admins/i);
  });

  it("agent cannot create a task that exceeds their wallet", async () => {
    const { error } = await retrySupabaseResult("insufficient wallet create_task_atomic", () =>
      agentClient.rpc("create_task_atomic", {
        p_title: "too expensive",
        p_type: "app_install",
        p_description: "100 USD budget but wallet only has 10",
        p_reward_usd: 50,
        p_difficulty: "easy",
        p_total_slots: 2,
        p_requirements: [],
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/insufficient agent balance/i);
  });

  // ── 2. Happy path: escrow at creation, credit-only at approval ────────────

  it("agent creates a $1 × 2-slot task; budget is reserved; status starts as pending_review", async () => {
    const { data, error } = await agentClient.rpc("create_task_atomic", {
      p_title: `e2e money-flow ${ts}`,
      p_type: "app_install",
      p_description: "auto e2e",
      p_reward_usd: 1,
      p_difficulty: "easy",
      p_total_slots: 2,
      p_requirements: ["complete the app install"],
    });
    expect(error, "create_task_atomic").toBeNull();
    taskId = data as unknown as string;
    expect(taskId).toBeTruthy();

    // Escrow: $10 - ($1 × 2) = $8
    const agent = await getProfile(agent1Id);
    expect(Number(agent.wallet_usd)).toBe(8);

    // Agent tasks now require admin approval before going live
    let task = await getTask(taskId);
    expect(task.status).toBe("pending_review");

    await publishTaskAsAdmin(taskId);

    task = await getTask(taskId);
    expect(task.status).toBe("available");
    expect(task.slots_available).toBe(2);
    expect(task.total_slots).toBe(2);
    expect(Number(task.reward_usd)).toBe(1);
    expect(task.created_by).toBe(agent1Id);

    // Reservation transaction is recorded
    const { data: reserves } = await admin
      .from("transactions")
      .select("type, amount_usd, meta")
      .eq("user_id", agent1Id)
      .eq("type", "adjustment");
    const reservation = (reserves ?? []).find((r) =>
      ((r.meta as Record<string, unknown>)?.kind as string) === "task_budget_reserved",
    );
    expect(reservation, "budget reservation transaction must exist").toBeTruthy();
    expect(Number(reservation!.amount_usd)).toBe(2);
  });

  it("agent (task creator) cannot submit a proof on their own task", async () => {
    const { error } = await retrySupabaseResult("creator forbidden submit_task_proof_atomic", () =>
      agentClient.rpc("submit_task_proof_atomic", {
        p_task_id: taskId,
        p_proof_url: "https://example.com/proof.png",
        p_note: "self-submit attempt",
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/Task creators cannot submit|Only users can submit/i);
  });

  it("worker1 submits a proof; reward_usd is sourced from the task, not the client", async () => {
    const { data: subId, error } = await worker1Client.rpc("submit_task_proof_atomic", {
      p_task_id: taskId,
      p_proof_url: "https://example.com/proof-w1.png",
      p_note: "worker1 submission",
    });
    expect(error, "submit_task_proof_atomic").toBeNull();
    expect(subId).toBeTruthy();

    const { data: row } = await admin
      .from("task_submissions")
      .select("status, reward_usd, user_id, task_id")
      .eq("id", subId as unknown as string)
      .single();
    expect(row!.status).toBe("pending");
    expect(Number(row!.reward_usd)).toBe(1);
    expect(row!.user_id).toBe(worker1Id);
    expect(row!.task_id).toBe(taskId);
  });

  it("worker1 cannot submit a second pending proof on the same task (one pending per user)", async () => {
    const { error } = await retrySupabaseResult("duplicate pending submit_task_proof_atomic", () =>
      worker1Client.rpc("submit_task_proof_atomic", {
        p_task_id: taskId,
        p_proof_url: "https://example.com/proof-w1-dup.png",
      }),
    );
    expect(error).not.toBeNull();
  });

  it("agent_approve_submission credits worker1 from the reserve, decrements slots, leaves agent wallet untouched", async () => {
    const { data: pending } = await admin
      .from("task_submissions")
      .select("id")
      .eq("task_id", taskId)
      .eq("user_id", worker1Id)
      .eq("status", "pending")
      .single();

    const { error } = await agentClient.rpc("agent_approve_submission", {
      p_submission_id: pending!.id,
    });
    expect(error, "agent_approve_submission").toBeNull();

    const agent = await getProfile(agent1Id);
    const worker = await getProfile(worker1Id);
    expect(Number(agent.wallet_usd)).toBe(8); // escrow already debited at create
    expect(Number(worker.wallet_usd)).toBe(1);

    const task = await getTask(taskId);
    expect(task.slots_available).toBe(1);
    expect(task.status).toBe("available");
  });

  it("worker1 cannot re-submit on the same task once approved (anti-fraud)", async () => {
    const { error } = await retrySupabaseResult("approved duplicate submit_task_proof_atomic", () =>
      worker1Client.rpc("submit_task_proof_atomic", {
        p_task_id: taskId,
        p_proof_url: "https://example.com/proof-w1-after-approval.png",
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/already submitted/i);
  });

  it("worker2 takes the second slot; agent approves; task auto-flips to expired with no refund", async () => {
    const { data: subId, error: sErr } = await worker2Client.rpc("submit_task_proof_atomic", {
      p_task_id: taskId,
      p_proof_url: "https://example.com/proof-w2.png",
      p_note: "worker2 submission",
    });
    expect(sErr).toBeNull();

    const { error } = await agentClient.rpc("agent_approve_submission", {
      p_submission_id: subId as unknown as string,
    });
    expect(error).toBeNull();

    const task = await getTask(taskId);
    expect(task.slots_available).toBe(0);
    expect(task.status).toBe("expired");

    const agent = await getProfile(agent1Id);
    expect(Number(agent.wallet_usd)).toBe(8); // budget fully consumed; no change

    const worker2 = await getProfile(worker2Id);
    expect(Number(worker2.wallet_usd)).toBe(1);
  });

  it("a fresh worker cannot submit on a closed (expired) task", async () => {
    const { error } = await retrySupabaseResult("closed task submit_task_proof_atomic", () =>
      worker2Client.rpc("submit_task_proof_atomic", {
        p_task_id: taskId,
        p_proof_url: "https://example.com/proof-late.png",
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/not available|already submitted|no slots|expired/i);
  });

  it("the task cannot be hard-deleted while submissions exist (ON DELETE RESTRICT)", async () => {
    const { error } = await retrySupabaseResult("restricted task delete", () =>
      admin.from("tasks").delete().eq("id", taskId),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/foreign key|violates|restrict/i);
  });

  it("archive_task on an already-expired task is idempotent (no extra refund)", async () => {
    const before = await getProfile(agent1Id);
    const { error } = await agentClient.rpc("archive_task", { p_task_id: taskId });
    expect(error).toBeNull();
    const after = await getProfile(agent1Id);
    expect(Number(after.wallet_usd)).toBe(Number(before.wallet_usd));
  });

  // ── 3. Refund path: archive a half-spent task ─────────────────────────────

  it("archiving a partially-filled task refunds the unspent budget back to the agent", async () => {
    // Agent2 starts at $5, creates a 2-slot $1 task → wallet $3, budget $2 reserved
    const { data: createId, error: cErr } = await agent2Client.rpc("create_task_atomic", {
      p_title: `e2e refund-task ${ts}`,
      p_type: "app_install",
      p_description: "to be archived half-filled",
      p_reward_usd: 1,
      p_difficulty: "easy",
      p_total_slots: 2,
      p_requirements: ["x"],
    });
    expect(cErr).toBeNull();
    archiveTaskId = createId as unknown as string;

    // Publish past the admin-review gate so workers can submit.
    await publishTaskAsAdmin(archiveTaskId);

    let agent2 = await getProfile(agent2Id);
    expect(Number(agent2.wallet_usd)).toBe(3);

    // worker1 submits and agent2 approves once (1 slot consumed)
    const { data: subId, error: sErr } = await worker1Client.rpc("submit_task_proof_atomic", {
      p_task_id: archiveTaskId,
      p_proof_url: "https://example.com/refund-proof.png",
    });
    expect(sErr).toBeNull();
    const { error: aErr } = await agent2Client.rpc("agent_approve_submission", {
      p_submission_id: subId as unknown as string,
    });
    expect(aErr).toBeNull();

    agent2 = await getProfile(agent2Id);
    expect(Number(agent2.wallet_usd)).toBe(3); // unchanged after approval (escrow consumed)

    // Agent archives — 1 slot remains, $1 reserved → refund $1
    const { error: archErr } = await agent2Client.rpc("archive_task", {
      p_task_id: archiveTaskId,
    });
    expect(archErr).toBeNull();

    agent2 = await getProfile(agent2Id);
    expect(Number(agent2.wallet_usd)).toBe(4); // $3 + $1 refund

    const task = await getTask(archiveTaskId);
    expect(task.status).toBe("expired");
    expect(task.slots_available).toBe(0);

    // Refund transaction recorded
    const { data: refundTx } = await admin
      .from("transactions")
      .select("type, amount_usd, meta")
      .eq("user_id", agent2Id)
      .eq("type", "adjustment");
    const refund = (refundTx ?? []).find((r) =>
      ((r.meta as Record<string, unknown>)?.kind as string) === "task_budget_refund",
    );
    expect(refund, "refund transaction must exist").toBeTruthy();
    expect(Number(refund!.amount_usd)).toBe(1);
  });
});
