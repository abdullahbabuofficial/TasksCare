import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  approveDepositRemote,
  approveWithdrawalRemote,
  rejectWithdrawalRemote,
  submitWithdrawalRemote,
} from "./safeFinancialApi";
import { getSupabaseBrowserClient } from "./supabaseClient";

vi.mock("./supabaseClient", () => ({ getSupabaseBrowserClient: vi.fn() }));

type ClientOpts = {
  sessionUserId?: string | null;
  profile?: Record<string, unknown> | null;
  profileError?: { message: string } | null;
  rpcData?: unknown;
  rpcError?: { message: string } | null;
  txRow?: Record<string, unknown> | null;
  txError?: { message: string } | null;
};

/** Minimal chainable stand-in for the Supabase browser client. */
function makeClient(opts: ClientOpts) {
  const rpc = vi.fn(async () => ({ data: opts.rpcData ?? null, error: opts.rpcError ?? null }));
  const from = vi.fn((table: string) => {
    const builder: Record<string, unknown> = {};
    builder.select = vi.fn(() => builder);
    builder.eq = vi.fn(() => builder);
    builder.single = vi.fn(async () =>
      table === "profiles"
        ? { data: opts.profile ?? null, error: opts.profileError ?? null }
        : { data: opts.txRow ?? null, error: opts.txError ?? null },
    );
    return builder;
  });
  return {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: opts.sessionUserId ? { user: { id: opts.sessionUserId } } : null },
      })),
    },
    from,
    rpc,
  };
}

function useClient(opts: ClientOpts) {
  const client = makeClient(opts);
  vi.mocked(getSupabaseBrowserClient).mockReturnValue(client as never);
  return client;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("submitWithdrawalRemote", () => {
  const payload = {
    amount_usd: 5,
    method: "bkash",
    account_number: "01712345678",
    account_name: "Worker One",
  };

  it("rejects an unauthenticated caller before touching the database", async () => {
    const client = useClient({ sessionUserId: null });
    await expect(submitWithdrawalRemote(payload)).rejects.toThrow("Not authenticated");
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("refuses to submit for a suspended account", async () => {
    const client = useClient({
      sessionUserId: "u1",
      profile: { status: "suspended", withdrawals_disabled: false },
    });
    await expect(submitWithdrawalRemote(payload)).rejects.toThrow(/suspended/i);
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("refuses when withdrawals are disabled for the account", async () => {
    const client = useClient({
      sessionUserId: "u1",
      profile: { status: "active", withdrawals_disabled: true },
    });
    await expect(submitWithdrawalRemote(payload)).rejects.toThrow(/disabled/i);
    expect(client.rpc).not.toHaveBeenCalled();
  });

  it("surfaces the RPC error from the atomic reservation", async () => {
    useClient({
      sessionUserId: "u1",
      profile: { status: "active", withdrawals_disabled: false },
      rpcError: { message: "insufficient balance" },
    });
    await expect(submitWithdrawalRemote(payload)).rejects.toThrow("insufficient balance");
  });

  it("returns the mapped transaction on the happy path", async () => {
    const client = useClient({
      sessionUserId: "u1",
      profile: { status: "active", withdrawals_disabled: false },
      rpcData: "tx-123",
      txRow: {
        id: "tx-123",
        user_id: "u1",
        type: "withdrawal",
        amount_usd: 5,
        status: "pending",
        description: "Withdrawal request",
        created_at: "2026-01-01T00:00:00.000Z",
      },
    });

    const tx = await submitWithdrawalRemote(payload);
    expect(tx.id).toBe("tx-123");
    expect(tx.type).toBe("withdrawal");
    expect(tx.amountUSD).toBe(5);
    expect(tx.status).toBe("pending");
    // The reservation is delegated to the atomic RPC, not done client-side.
    expect(client.rpc).toHaveBeenCalledWith(
      "request_withdrawal_atomic",
      expect.objectContaining({ p_user: "u1", p_amount: 5 }),
    );
  });
});

describe("admin approval RPCs", () => {
  it("approveDepositRemote calls the atomic RPC and resolves on success", async () => {
    const client = useClient({ rpcError: null });
    await expect(approveDepositRemote("tx-1")).resolves.toBeUndefined();
    expect(client.rpc).toHaveBeenCalledWith("approve_deposit_atomic", { p_tx: "tx-1" });
  });

  it("approveWithdrawalRemote throws when the RPC errors", async () => {
    useClient({ rpcError: { message: "already approved" } });
    await expect(approveWithdrawalRemote("tx-1")).rejects.toThrow("already approved");
  });

  it("rejectWithdrawalRemote forwards the reason to the RPC", async () => {
    const client = useClient({ rpcError: null });
    await rejectWithdrawalRemote("tx-1", "bad account");
    expect(client.rpc).toHaveBeenCalledWith("reject_withdrawal_atomic", {
      p_tx: "tx-1",
      p_reason: "bad account",
    });
  });
});
