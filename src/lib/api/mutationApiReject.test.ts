import { afterEach, describe, expect, it, vi } from "vitest";

const {
  rpc,
  from,
  select,
  eq,
  single,
  order,
  getSession,
  storageFrom,
  storageUpload,
  storageRemove,
  storageCreateSignedUrls,
} = vi.hoisted(() => {
  const single = vi.fn();
  const order = vi.fn();
  const eq = vi.fn(() => ({ single, order }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const rpc = vi.fn();
  const getSession = vi.fn(async () => ({ data: { session: { user: { id: "agent-1" } } } }));
  const storageUpload = vi.fn();
  const storageRemove = vi.fn();
  const storageCreateSignedUrls = vi.fn();
  const storageFrom = vi.fn(() => ({
    upload: storageUpload,
    remove: storageRemove,
    createSignedUrls: storageCreateSignedUrls,
  }));
  return {
    rpc,
    from,
    select,
    eq,
    single,
    order,
    getSession,
    storageFrom,
    storageUpload,
    storageRemove,
    storageCreateSignedUrls,
  };
});

vi.mock("./supabaseClient", () => ({
  getSupabaseBrowserClient: () => ({
    rpc,
    from,
    auth: { getSession },
    storage: { from: storageFrom },
  }),
}));

import {
  approveAgentUpgradeRemote,
  approveKYCRemote,
  deleteTaskRemote,
  fetchDepositsForAdmin,
  flagSubmissionRemote,
  rejectAgentUpgradeRemote,
  rejectDepositRemote,
  rejectKYCRemote,
  rejectSubmissionRemote,
  submitDepositRemote,
} from "./mutationApi";
import { buildCsv, escapeCsvCell } from "@/lib/csv";
import { isSafeHttpUrl, isSafeImageUrl, sanitizeWebsiteUrl } from "@/lib/safeUrl";

afterEach(() => {
  vi.clearAllMocks();
});

describe("rejectSubmissionRemote", () => {
  it("calls admin_reject_submission RPC with submission id and reason", async () => {
    rpc.mockResolvedValueOnce({ error: null });

    await rejectSubmissionRemote("sub-1", "Blurry screenshot");

    expect(rpc).toHaveBeenCalledWith("admin_reject_submission", {
      p_submission_id: "sub-1",
      p_reason: "Blurry screenshot",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("propagates RPC errors", async () => {
    rpc.mockResolvedValueOnce({ error: { message: "Admin access required" } });

    await expect(rejectSubmissionRemote("sub-1", "reason")).rejects.toThrow(
      "Admin access required",
    );
  });
});

describe("flagSubmissionRemote", () => {
  it("calls admin_flag_submission RPC with null reason when omitted", async () => {
    rpc.mockResolvedValueOnce({ error: null });

    await flagSubmissionRemote("sub-2");

    expect(rpc).toHaveBeenCalledWith("admin_flag_submission", {
      p_submission_id: "sub-2",
      p_reason: null,
    });
  });

  it("passes an explicit reason to admin_flag_submission RPC", async () => {
    rpc.mockResolvedValueOnce({ error: null });

    await flagSubmissionRemote("sub-2", "Duplicate screenshot");

    expect(rpc).toHaveBeenCalledWith("admin_flag_submission", {
      p_submission_id: "sub-2",
      p_reason: "Duplicate screenshot",
    });
  });

  it("propagates RPC errors", async () => {
    rpc.mockResolvedValueOnce({ error: { message: "Only pending submissions can be flagged" } });

    await expect(flagSubmissionRemote("sub-2", "reason")).rejects.toThrow(
      "Only pending submissions can be flagged",
    );
  });
});

describe("rejectDepositRemote", () => {
  it("calls reject_deposit_atomic RPC without redundant client audit writes", async () => {
    rpc.mockResolvedValueOnce({ error: null });

    await rejectDepositRemote("tx-1", "No receipt attached");

    expect(rpc).toHaveBeenCalledWith("reject_deposit_atomic", {
      p_tx: "tx-1",
      p_reason: "No receipt attached",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("propagates RPC errors", async () => {
    rpc.mockResolvedValueOnce({ error: { message: "Deposit already processed" } });

    await expect(rejectDepositRemote("tx-1", "reason")).rejects.toThrow(
      "Deposit already processed",
    );
  });
});

describe("Wave-1 atomic RPC wrappers", () => {
  it("submitDepositRemote routes through request_deposit_atomic and returns mapped tx", async () => {
    rpc.mockResolvedValueOnce({ data: "tx-55", error: null });
    single.mockResolvedValueOnce({
      data: {
        id: "tx-55",
        user_id: "agent-1",
        type: "deposit",
        amount_usd: 100,
        status: "pending",
        description: "Deposit via bkash",
        created_at: "2026-07-24T00:00:00Z",
        meta: { method: "bkash", transaction_id: "TRX123" },
      },
      error: null,
    });

    const tx = await submitDepositRemote({
      amount_usd: 100,
      method: "bkash",
      transaction_id: "TRX123",
      proof_url: "agent-1/proofs/receipt.png",
    });

    expect(rpc).toHaveBeenCalledWith("request_deposit_atomic", {
      p_amount: 100,
      p_method: "bkash",
      p_transaction_id: "TRX123",
      p_proof_url: "agent-1/proofs/receipt.png",
      p_note: null,
    });
    expect(from).toHaveBeenCalledWith("transactions");
    expect(select).toHaveBeenCalledWith("*");
    expect(eq).toHaveBeenCalledWith("id", "tx-55");
    expect(tx.id).toBe("tx-55");
    expect(tx.amountUSD).toBe(100);
  });

  it("submitDepositRemote uploads data-URI proof to task-proofs and passes short storage path to request_deposit_atomic", async () => {
    const tinyPngDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==";
    storageUpload.mockResolvedValueOnce({ error: null });
    rpc.mockResolvedValueOnce({ data: "tx-77", error: null });
    single.mockResolvedValueOnce({
      data: {
        id: "tx-77",
        user_id: "agent-1",
        type: "deposit",
        amount_usd: 250,
        status: "pending",
        description: "Deposit via bkash",
        created_at: "2026-07-24T00:00:00Z",
        meta: { method: "bkash", transaction_id: "TRX777" },
      },
      error: null,
    });

    const tx = await submitDepositRemote({
      user_id: "agent-1",
      amount_usd: 250,
      method: "bkash",
      transaction_id: "TRX777",
      proof_url: tinyPngDataUrl,
    });

    expect(storageFrom).toHaveBeenCalledWith("task-proofs");
    expect(storageUpload).toHaveBeenCalledTimes(1);
    const uploadedPath = storageUpload.mock.calls[0]?.[0] as string;
    expect(uploadedPath).toMatch(/^agent-1\/deposits\/\d+-[a-z0-9]+\.jpg$/);
    expect(rpc).toHaveBeenCalledWith("request_deposit_atomic", {
      p_amount: 250,
      p_method: "bkash",
      p_transaction_id: "TRX777",
      p_proof_url: uploadedPath,
      p_note: null,
    });
    expect(uploadedPath.startsWith("data:")).toBe(false);
    expect(storageRemove).not.toHaveBeenCalled();
    expect(tx.id).toBe("tx-77");
  });

  it("submitDepositRemote removes uploaded deposit proof from storage if request_deposit_atomic fails", async () => {
    const tinyPngDataUrl =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==";
    storageUpload.mockResolvedValueOnce({ error: null });
    storageRemove.mockResolvedValueOnce({ error: null });
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Duplicate transaction ID" } });

    await expect(
      submitDepositRemote({
        user_id: "agent-1",
        amount_usd: 150,
        method: "nagad",
        transaction_id: "DUP123",
        proof_url: tinyPngDataUrl,
      }),
    ).rejects.toThrow("Duplicate transaction ID");

    const uploadedPath = storageUpload.mock.calls[0]?.[0] as string;
    expect(uploadedPath).toMatch(/^agent-1\/deposits\/\d+-[a-z0-9]+\.jpg$/);
    expect(storageRemove).toHaveBeenCalledWith([uploadedPath]);
  });

  it("fetchDepositsForAdmin batch-signs private task-proofs paths and fails closed on untrusted URLs or failed signing", async () => {
    const legacyDataUri = "data:image/png;base64,iVBORw0KGgo=";
    order.mockResolvedValueOnce({
      data: [
        {
          id: "dep-1",
          user_id: "agent-1",
          type: "deposit",
          amount_usd: 50,
          status: "pending",
          description: "Deposit via bkash",
          created_at: "2026-07-24T00:00:00Z",
          meta: { method: "bkash", proof_url: "agent-1/deposits/ok.jpg" },
        },
        {
          id: "dep-2",
          user_id: "agent-1",
          type: "deposit",
          amount_usd: 60,
          status: "pending",
          description: "Deposit via bkash",
          created_at: "2026-07-24T00:00:00Z",
          meta: { method: "bkash", proof_url: "agent-1/deposits/missing.jpg" },
        },
        {
          id: "dep-3",
          user_id: "agent-1",
          type: "deposit",
          amount_usd: 70,
          status: "pending",
          description: "Deposit via bkash",
          created_at: "2026-07-24T00:00:00Z",
          meta: { method: "bkash", proof_url: "https://evil.example/pixel.png" },
        },
        {
          id: "dep-4",
          user_id: "agent-1",
          type: "deposit",
          amount_usd: 80,
          status: "pending",
          description: "Deposit via bkash",
          created_at: "2026-07-24T00:00:00Z",
          meta: { method: "bkash", proof_url: legacyDataUri },
        },
      ],
      error: null,
    });
    storageCreateSignedUrls.mockResolvedValueOnce({
      data: [
        { path: "agent-1/deposits/ok.jpg", signedUrl: "https://signed.supabase.co/ok", error: null },
        { path: "agent-1/deposits/missing.jpg", signedUrl: "", error: "Object not found" },
      ],
      error: null,
    });

    const deposits = await fetchDepositsForAdmin();

    expect(storageFrom).toHaveBeenCalledWith("task-proofs");
    expect(storageCreateSignedUrls).toHaveBeenCalledWith(
      ["agent-1/deposits/ok.jpg", "agent-1/deposits/missing.jpg"],
      3600,
    );
    expect(deposits.map((d) => (d.meta as Record<string, string>)?.proof_url)).toEqual([
      "https://signed.supabase.co/ok",
      "",
      "",
      legacyDataUri,
    ]);
  });

  it("approveAgentUpgradeRemote and rejectAgentUpgradeRemote call atomic RPCs", async () => {
    rpc.mockResolvedValueOnce({ error: null });
    await approveAgentUpgradeRemote("req-1", "user-1");
    expect(rpc).toHaveBeenCalledWith("admin_approve_agent_upgrade", { p_request_id: "req-1" });

    rpc.mockResolvedValueOnce({ error: null });
    await rejectAgentUpgradeRemote("req-2", "Incomplete documents");
    expect(rpc).toHaveBeenCalledWith("admin_reject_agent_upgrade", {
      p_request_id: "req-2",
      p_reason: "Incomplete documents",
    });
  });

  it("approveKYCRemote and rejectKYCRemote call admin_review_kyc", async () => {
    rpc.mockResolvedValueOnce({ error: null });
    await approveKYCRemote("user-1");
    expect(rpc).toHaveBeenCalledWith("admin_review_kyc", {
      p_user_id: "user-1",
      p_decision: "approved",
    });

    rpc.mockResolvedValueOnce({ error: null });
    await rejectKYCRemote("user-2", "Blurry NID");
    expect(rpc).toHaveBeenCalledWith("admin_review_kyc", {
      p_user_id: "user-2",
      p_decision: "rejected",
      p_reason: "Blurry NID",
    });
  });

  it("deleteTaskRemote delegates to archive_task RPC", async () => {
    rpc.mockResolvedValueOnce({ error: null });
    await deleteTaskRemote("task-9");
    expect(rpc).toHaveBeenCalledWith("archive_task", { p_task_id: "task-9" });
  });
});

describe("CSV formula injection neutralization", () => {
  it("neutralizes formula triggers in headers and cells while preserving plain signed numbers", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("  +1+1")).toBe("'  +1+1");
    expect(escapeCsvCell("-2+3")).toBe("'-2+3");
    expect(escapeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell("\t=1+1")).toBe("'\t=1+1");
    expect(escapeCsvCell("\r=1+1")).toBe("\"'\\r=1+1\"".replace("\\r", "\r"));
    expect(escapeCsvCell("-12.50")).toBe("-12.50");
    expect(escapeCsvCell(-12.5)).toBe("-12.5");
    expect(escapeCsvCell("+5")).toBe("+5");
    expect(escapeCsvCell('a,"b"')).toBe('"a,""b"""');

    const csv = buildCsv(["=Header", "Amount"], [["=HYPERLINK()", -12.5]]);
    expect(csv).toBe("'=Header,Amount\r\n'=HYPERLINK(),-12.5");
  });
});

describe("safeUrl helpers", () => {
  it("accepts safe http(s) and relative paths and blocks dangerous schemes", () => {
    expect(isSafeHttpUrl("https://taskscare.com/path")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:5180/test")).toBe(true);
    expect(isSafeHttpUrl("/uploads/img.png")).toBe(true);
    expect(isSafeImageUrl("/avatars/a.webp")).toBe(true);

    expect(isSafeHttpUrl("//evil.example/a")).toBe(false);
    expect(isSafeHttpUrl("/\\evil.example")).toBe(false);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:image/svg+xml,<svg/>")).toBe(false);
    expect(isSafeHttpUrl("https://example.com/\nfoo")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);

    expect(sanitizeWebsiteUrl("  https://example.com/about  ")).toBe("https://example.com/about");
    expect(sanitizeWebsiteUrl("/relative-path")).toBe("");
    expect(sanitizeWebsiteUrl("javascript:alert(1)")).toBe("");
    expect(sanitizeWebsiteUrl(null)).toBe("");
  });
});
