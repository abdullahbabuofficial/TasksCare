import { afterEach, describe, expect, it, vi } from "vitest";

const { rpc, from, select, eq, single } = vi.hoisted(() => {
  const single = vi.fn();
  const eq = vi.fn(() => ({ single }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  const rpc = vi.fn();
  return { rpc, from, select, eq, single };
});

vi.mock("./supabaseClient", () => ({
  getSupabaseBrowserClient: () => ({ rpc, from }),
}));

vi.mock("./mappers", () => ({
  mapTaskRow: (row: unknown) => ({ mapped: row }),
}));

import { createTaskRemote, type CreateTaskPayload } from "./safeTaskApi";

const payload: CreateTaskPayload = {
  title: "Install App",
  type: "app_install",
  description: "Install and sign up",
  reward_usd: 0.5,
  difficulty: "easy",
  slots_available: 100,
  total_slots: 100,
  requirements: ["Install", "Sign up"],
  expires_at: "2026-12-31",
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("createTaskRemote", () => {
  it("calls create_task_atomic with mapped params and returns the mapped inserted row", async () => {
    rpc.mockResolvedValueOnce({ data: "task-123", error: null });
    single.mockResolvedValueOnce({ data: { id: "task-123" }, error: null });

    const result = await createTaskRemote(payload);

    expect(rpc).toHaveBeenCalledWith("create_task_atomic", {
      p_title: "Install App",
      p_type: "app_install",
      p_description: "Install and sign up",
      p_reward_usd: 0.5,
      p_difficulty: "easy",
      p_total_slots: 100,
      p_requirements: ["Install", "Sign up"],
      p_expires_at: "2026-12-31",
    });
    expect(from).toHaveBeenCalledWith("tasks");
    expect(eq).toHaveBeenCalledWith("id", "task-123");
    expect(result).toEqual({ mapped: { id: "task-123" } });
  });

  it("throws when the RPC returns an error (e.g. insufficient budget / wrong role)", async () => {
    rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "Insufficient wallet balance" },
    });

    await expect(createTaskRemote(payload)).rejects.toThrow("Insufficient wallet balance");
    // No follow-up fetch should happen on RPC failure.
    expect(from).not.toHaveBeenCalled();
  });

  it("throws when the RPC succeeds but returns no id", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });

    await expect(createTaskRemote(payload)).rejects.toThrow(
      "Task creation did not return an id.",
    );
  });

  it("propagates an error from the follow-up row fetch", async () => {
    rpc.mockResolvedValueOnce({ data: "task-123", error: null });
    single.mockResolvedValueOnce({ data: null, error: { message: "row not found" } });

    await expect(createTaskRemote(payload)).rejects.toThrow("row not found");
  });
});
