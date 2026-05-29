/**
 * Withdrawal-flow live e2e for TasksCare.
 *
 * Closes audit P1 row "withdrawal request" by exercising the production
 * SECURITY DEFINER chain end-to-end against the linked Supabase project:
 *
 *   1. User sign-in            → request_withdrawal_atomic (escrow debit)
 *   2. Admin approval          → approve_withdrawal_atomic (status='approved')
 *   3. Refund / reject path    → reject_withdrawal_atomic  (status='rejected')
 *   4. Negative paths          → suspended account, withdrawals_disabled, > balance
 *
 * Skipped automatically when secrets are absent so the standard `npm run test`
 * pipeline never touches the network. To run locally:
 *
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<service role>"
 *   npm run test:e2e:money-flow
 *   # withdrawal-flow uses the same vitest.e2e config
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
    "[withdrawal-flow.e2e] skipped — set SUPABASE_SERVICE_ROLE_KEY (and VITE_SUPABASE_ANON_KEY) to enable.",
  );
}

suite("withdrawal-flow e2e (live Supabase)", () => {
  const ts = Date.now();
  const userEmail = `e2e-w-user-${ts}@example.com`;
  const adminEmail = `e2e-w-admin-${ts}@example.com`;
  const password = `E2e_pw_${ts}!`;

  // service-role bypasses RLS and the wallet guard.
  // Lazy-initialised in beforeAll so describe.skip never instantiates a client
  // when secrets are absent (otherwise vitest's collection phase blows up).
  let admin: SupabaseClient;

  const newAnon = (): SupabaseClient =>
    createLiveClient(SUPABASE_URL, ANON_KEY!);

  let userId = "";
  let adminUserId = "";
  let userClient: SupabaseClient;
  let adminClient: SupabaseClient;
  const txIds: string[] = [];

  async function getProfile(id: string) {
    const { data, error } = await retrySupabaseResult(`profile lookup(${id})`, () =>
      admin
        .from("profiles")
        .select("id, role, wallet_usd, status, withdrawals_disabled")
        .eq("id", id)
        .single(),
    );
    expect(error, "profile lookup").toBeNull();
    return data!;
  }

  async function getTransaction(id: string) {
    const { data, error } = await retrySupabaseResult(`tx lookup(${id})`, () =>
      admin
        .from("transactions")
        .select("id, status, type, amount_usd, user_id")
        .eq("id", id)
        .single(),
    );
    expect(error, "tx lookup").toBeNull();
    return data!;
  }

  async function setProfileFlags(
    id: string,
    flags: { status?: string; withdrawals_disabled?: boolean; wallet_usd?: number },
  ) {
    const { error } = await retrySupabaseResult(`set profile flags(${id})`, () =>
      admin.from("profiles").update(flags).eq("id", id),
    );
    expect(error, `set profile flags(${id})`).toBeNull();
  }

  async function createUser(email: string, role: "user" | "admin", wallet = 0) {
    const id = await createAuthUserWithRetry(admin, {
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: `E2E ${role} ${ts}` },
    });
    const { error: profErr } = await retrySupabaseResult(`profile update(${email})`, () =>
      admin
        .from("profiles")
        .update({ role, wallet_usd: wallet, status: "active", withdrawals_disabled: false })
        .eq("id", id),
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

    userId = await createUser(userEmail, "user", 25);
    adminUserId = await createUser(adminEmail, "admin", 0);

    userClient = await signIn(userEmail);
    adminClient = await signIn(adminEmail);
  }, 60_000);

  afterAll(async () => {
    const ids = [userId, adminUserId].filter(Boolean);
    if (ids.length === 0) return;
    if (txIds.length > 0) {
      await admin.from("audit_log").delete().in("target_id", txIds);
    }
    await admin.from("audit_log").delete().in("actor_id", ids);
    await admin.from("transactions").delete().in("user_id", ids);
    for (const id of ids) {
      await admin.auth.admin.deleteUser(id);
    }
    await admin.from("profiles").delete().in("id", ids);
  }, 60_000);

  // ── 1. Negative paths ─────────────────────────────────────────────────────

  it("rejects withdrawal of more than wallet balance", async () => {
    const { error } = await retrySupabaseResult("over-balance withdrawal rejection", () =>
      userClient.rpc("request_withdrawal_atomic", {
        p_user: userId,
        p_amount: 999,
        p_method: "bkash",
        p_account_number: "01700000000",
        p_account_name: "Test User",
        p_note: null,
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/insufficient|balance/i);
  });

  it("rejects withdrawal when withdrawals_disabled = true", async () => {
    await setProfileFlags(userId, { withdrawals_disabled: true });
    const { error } = await retrySupabaseResult("disabled withdrawal rejection", () =>
      userClient.rpc("request_withdrawal_atomic", {
        p_user: userId,
        p_amount: 5,
        p_method: "bkash",
        p_account_number: "01700000000",
        p_account_name: "Test User",
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/disabled/i);
    await setProfileFlags(userId, { withdrawals_disabled: false });
  });

  it("rejects withdrawal when status = suspended", async () => {
    await setProfileFlags(userId, { status: "suspended" });
    const { error } = await retrySupabaseResult("suspended withdrawal rejection", () =>
      userClient.rpc("request_withdrawal_atomic", {
        p_user: userId,
        p_amount: 5,
        p_method: "bkash",
        p_account_number: "01700000000",
        p_account_name: "Test User",
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/active|suspended/i);
    await setProfileFlags(userId, { status: "active" });
  });

  it("rejects user A withdrawing from user B's account (auth.uid mismatch)", async () => {
    const { error } = await retrySupabaseResult("foreign account withdrawal rejection", () =>
      userClient.rpc("request_withdrawal_atomic", {
        p_user: adminUserId,
        p_amount: 5,
        p_method: "bkash",
        p_account_number: "01700000000",
        p_account_name: "Other",
      }),
    );
    expect(error).not.toBeNull();
    expect(error!.message).toMatch(/own account/i);
  });

  // ── 2. Happy path ─────────────────────────────────────────────────────────

  it("user requests $5 withdrawal; wallet debited; pending tx row created", async () => {
    const before = await getProfile(userId);
    const { data, error } = await userClient.rpc("request_withdrawal_atomic", {
      p_user: userId,
      p_amount: 5,
      p_method: "bkash",
      p_account_number: "01700000001",
      p_account_name: "Test User",
      p_note: "rent",
    });
    expect(error, "request_withdrawal_atomic").toBeNull();
    const txId = data as unknown as string;
    expect(txId).toBeTruthy();
    txIds.push(txId);

    const after = await getProfile(userId);
    expect(Number(after.wallet_usd)).toBe(Number(before.wallet_usd) - 5);

    const tx = await getTransaction(txId);
    expect(tx.type).toBe("withdrawal");
    expect(tx.status).toBe("pending");
    expect(Number(tx.amount_usd)).toBe(5);
    expect(tx.user_id).toBe(userId);
  });

  // ── 3. Admin approval finalizes the pending row, no double-debit ──────────

  it("admin approves the pending withdrawal; wallet stays debited; status flips to approved", async () => {
    const txId = txIds[txIds.length - 1];
    const before = await getProfile(userId);
    const { error } = await adminClient.rpc("approve_withdrawal_atomic", {
      p_tx: txId,
    });
    expect(error, "approve_withdrawal_atomic").toBeNull();

    const tx = await getTransaction(txId);
    expect(tx.status).toBe("approved");

    const after = await getProfile(userId);
    expect(Number(after.wallet_usd)).toBe(Number(before.wallet_usd));
  });

  // ── 4. Refund path: reject returns the funds to the user ──────────────────

  it("admin rejects a fresh withdrawal; reserved funds are refunded to the user", async () => {
    const before = await getProfile(userId);
    const { data: txId, error: rErr } = await userClient.rpc(
      "request_withdrawal_atomic",
      {
        p_user: userId,
        p_amount: 7,
        p_method: "bkash",
        p_account_number: "01700000002",
        p_account_name: "Test User",
      },
    );
    expect(rErr).toBeNull();
    txIds.push(txId as unknown as string);

    const debited = await getProfile(userId);
    expect(Number(debited.wallet_usd)).toBe(Number(before.wallet_usd) - 7);

    const { error: rejErr } = await adminClient.rpc("reject_withdrawal_atomic", {
      p_tx: txId as unknown as string,
      p_reason: "test reject",
    });
    expect(rejErr, "reject_withdrawal_atomic").toBeNull();

    const refunded = await getProfile(userId);
    expect(Number(refunded.wallet_usd)).toBe(Number(before.wallet_usd));

    const tx = await getTransaction(txId as unknown as string);
    expect(tx.status).toBe("rejected");
  });

  it("approve_withdrawal_atomic is idempotent on an already-approved tx (no double-debit)", async () => {
    const txId = txIds[0]; // first happy-path tx, already approved
    const before = await getProfile(userId);
    // Re-running approve must not move the wallet.
    const { error } = await adminClient.rpc("approve_withdrawal_atomic", {
      p_tx: txId,
    });
    // RPC may either no-op or raise — either is acceptable. The invariant
    // is the wallet does not move.
    if (error) {
      expect(error.message).toMatch(/already|status|pending/i);
    }
    const after = await getProfile(userId);
    expect(Number(after.wallet_usd)).toBe(Number(before.wallet_usd));
  });
});
