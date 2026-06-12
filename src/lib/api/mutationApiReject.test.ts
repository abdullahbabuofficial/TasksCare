import { afterEach, describe, expect, it, vi } from "vitest";

const { from, update, eqUpdate, insert, getSession } = vi.hoisted(() => {
  const eqUpdate = vi.fn();
  const update = vi.fn(() => ({ eq: eqUpdate }));
  const insert = vi.fn();
  const from = vi.fn(() => ({ update, insert }));
  const getSession = vi.fn();
  return { from, update, eqUpdate, insert, getSession };
});

vi.mock("./supabaseClient", () => ({
  getSupabaseBrowserClient: () => ({ from, auth: { getSession } }),
}));

import { rejectDepositRemote, rejectSubmissionRemote } from "./mutationApi";

function authedAs(actorId: string | undefined) {
  getSession.mockResolvedValueOnce({
    data: { session: actorId ? { user: { id: actorId } } : null },
  });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("rejectSubmissionRemote", () => {
  it("rejects the submission and writes an audit log row", async () => {
    eqUpdate.mockResolvedValueOnce({ error: null });
    authedAs("admin-1");
    insert.mockResolvedValueOnce({ error: null });

    await rejectSubmissionRemote("sub-1", "Blurry screenshot");

    expect(from).toHaveBeenNthCalledWith(1, "task_submissions");
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ status: "rejected", rejection_reason: "Blurry screenshot" }),
    );
    expect(eqUpdate).toHaveBeenCalledWith("id", "sub-1");
    expect(from).toHaveBeenNthCalledWith(2, "audit_log");
    expect(insert).toHaveBeenCalledWith({
      actor_id: "admin-1",
      action: "reject_submission",
      target_table: "task_submissions",
      target_id: "sub-1",
      details: { reason: "Blurry screenshot" },
    });
  });

  it("throws and skips the audit when the update fails", async () => {
    eqUpdate.mockResolvedValueOnce({ error: { message: "permission denied" } });

    await expect(rejectSubmissionRemote("sub-1", "reason")).rejects.toThrow("permission denied");
    expect(insert).not.toHaveBeenCalled();
  });

  it("does not throw when the audit insert fails (best-effort)", async () => {
    eqUpdate.mockResolvedValueOnce({ error: null });
    authedAs("admin-1");
    insert.mockResolvedValueOnce({ error: { message: "audit table offline" } });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(rejectSubmissionRemote("sub-1", "reason")).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("rejectDepositRemote", () => {
  it("rejects the deposit and writes an audit log row", async () => {
    eqUpdate.mockResolvedValueOnce({ error: null });
    authedAs("admin-2");
    insert.mockResolvedValueOnce({ error: null });

    await rejectDepositRemote("tx-1", "No receipt attached");

    expect(from).toHaveBeenNthCalledWith(1, "transactions");
    expect(eqUpdate).toHaveBeenCalledWith("id", "tx-1");
    expect(from).toHaveBeenNthCalledWith(2, "audit_log");
    expect(insert).toHaveBeenCalledWith({
      actor_id: "admin-2",
      action: "reject_deposit",
      target_table: "transactions",
      target_id: "tx-1",
      details: { reason: "No receipt attached" },
    });
  });

  it("throws and skips the audit when the update fails", async () => {
    eqUpdate.mockResolvedValueOnce({ error: { message: "row locked" } });

    await expect(rejectDepositRemote("tx-1", "reason")).rejects.toThrow("row locked");
    expect(insert).not.toHaveBeenCalled();
  });
});
