import { afterEach, describe, expect, it, vi } from "vitest";

const { rpc, from, select, eq, single, getSession } = vi.hoisted(() => {
  const single = vi.fn();
  const eq = vi.fn(() => ({ single }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const rpc = vi.fn();
  const getSession = vi.fn();
  return { rpc, from, select, eq, single, getSession };
});

vi.mock("./supabaseClient", () => ({
  getSupabaseBrowserClient: () => ({ rpc, from, auth: { getSession } }),
}));

vi.mock("./mappers", () => ({
  mapTransactionRow: (row: unknown) => ({ mapped: row }),
}));

import {
  approveDepositRemote,
  approveWithdrawalRemote,
  rejectWithdrawalRemote,
  submitWithdrawalRemote,
  type WithdrawalPayload,
} from "./safeFinancialApi";

const payload: WithdrawalPayload = {
  amount_usd: 25,
  method: "bkash",
  account_number: "017xxxxxxxx",
  account_name: "Jane Doe",
  note: "cash out",
};

function authedAs(userId: string | undefined) {
  getSession.mockResolvedValueOnce({
    data: { session: userId ? { user: { id: userId } } : null },
  });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("submitWithdrawalRemote", () => {
  it("reserves via request_withdrawal_atomic and returns the mapped transaction", async () => {
    authedAs("user-1");
    single.mockResolvedValueOnce({
      data: { status: "active", withdrawals_disabled: false },
      error: null,
    });
    rpc.mockResolvedValueOnce({ data: "tx-9", error: null });
    single.mockResolvedValueOnce({ data: { id: "tx-9" }, error: null });

    const result = await submitWithdrawalRemote(payload);

    expect(rpc).toHaveBeenCalledWith("request_withdrawal_atomic", {
      p_user: "user-1",
      p_amount: 25,
      p_method: "bkash",
      p_account_number: "017xxxxxxxx",
      p_account_name: "Jane Doe",
      p_note: "cash out",
    });
    expect(result).toEqual({ mapped: { id: "tx-9" } });
  });

  it("passes null note when omitted", async () => {
    authedAs("user-1");
    single.mockResolvedValueOnce({
      data: { status: "active", withdrawals_disabled: false },
      error: null,
    });
    rpc.mockResolvedValueOnce({ data: "tx-10", error: null });
    single.mockResolvedValueOnce({ data: { id: "tx-10" }, error: null });

    const { note: _omit, ...withoutNote } = payload;
    await submitWithdrawalRemote(withoutNote);

    expect(rpc).toHaveBeenCalledWith(
      "request_withdrawal_atomic",
      expect.objectContaining({ p_note: null }),
    );
  });

  it("throws when there is no authenticated session", async () => {
    authedAs(undefined);

    await expect(submitWithdrawalRemote(payload)).rejects.toThrow("Not authenticated");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("blocks suspended accounts before any balance reservation", async () => {
    authedAs("user-1");
    single.mockResolvedValueOnce({
      data: { status: "suspended", withdrawals_disabled: false },
      error: null,
    });

    await expect(submitWithdrawalRemote(payload)).rejects.toThrow(
      "Your account is suspended.",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("blocks accounts with withdrawals disabled", async () => {
    authedAs("user-1");
    single.mockResolvedValueOnce({
      data: { status: "active", withdrawals_disabled: true },
      error: null,
    });

    await expect(submitWithdrawalRemote(payload)).rejects.toThrow(
      "Withdrawals are disabled for this account.",
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("propagates an RPC error (e.g. insufficient balance) from the database", async () => {
    authedAs("user-1");
    single.mockResolvedValueOnce({
      data: { status: "active", withdrawals_disabled: false },
      error: null,
    });
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Insufficient balance" } });

    await expect(submitWithdrawalRemote(payload)).rejects.toThrow("Insufficient balance");
  });
});

describe("approveDepositRemote", () => {
  it("calls approve_deposit_atomic with the transaction id", async () => {
    rpc.mockResolvedValueOnce({ error: null });

    await approveDepositRemote("tx-1");

    expect(rpc).toHaveBeenCalledWith("approve_deposit_atomic", { p_tx: "tx-1" });
  });

  it("throws when the RPC errors (e.g. double approval)", async () => {
    rpc.mockResolvedValueOnce({ error: { message: "Already approved" } });

    await expect(approveDepositRemote("tx-1")).rejects.toThrow("Already approved");
  });
});

describe("approveWithdrawalRemote", () => {
  it("calls approve_withdrawal_atomic with the transaction id", async () => {
    rpc.mockResolvedValueOnce({ error: null });

    await approveWithdrawalRemote("tx-2");

    expect(rpc).toHaveBeenCalledWith("approve_withdrawal_atomic", { p_tx: "tx-2" });
  });

  it("throws when the RPC errors", async () => {
    rpc.mockResolvedValueOnce({ error: { message: "Not pending" } });

    await expect(approveWithdrawalRemote("tx-2")).rejects.toThrow("Not pending");
  });
});

describe("rejectWithdrawalRemote", () => {
  it("calls reject_withdrawal_atomic with the id and reason (refund path)", async () => {
    rpc.mockResolvedValueOnce({ error: null });

    await rejectWithdrawalRemote("tx-3", "Invalid account details");

    expect(rpc).toHaveBeenCalledWith("reject_withdrawal_atomic", {
      p_tx: "tx-3",
      p_reason: "Invalid account details",
    });
  });

  it("throws when the RPC errors", async () => {
    rpc.mockResolvedValueOnce({ error: { message: "Not pending" } });

    await expect(rejectWithdrawalRemote("tx-3", "reason")).rejects.toThrow("Not pending");
  });
});
