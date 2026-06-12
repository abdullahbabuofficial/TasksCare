import { describe, expect, it } from "vitest";
import {
  mapAnnouncementRow,
  mapLeaderboardRows,
  mapProfileToUser,
  mapSubmissionRow,
  mapTaskRow,
  mapTransactionRow,
  type AnnouncementRow,
  type LeaderboardRow,
  type ProfileRow,
  type SubmissionRow,
  type TaskRow,
  type TransactionRow,
} from "./mappers";

function profileRow(overrides: Partial<ProfileRow> = {}): ProfileRow {
  return {
    id: "u1",
    email: "worker@example.com",
    full_name: "Worker One",
    role: "user",
    kyc_status: "pending",
    status: "active",
    wallet_usd: 12.5,
    wallet_bdt: 1500,
    ...overrides,
  };
}

describe("mapProfileToUser", () => {
  it("maps core fields and renames role='user' workers in the DB faithfully", () => {
    const user = mapProfileToUser(profileRow());
    expect(user.id).toBe("u1");
    expect(user.role).toBe("user");
    expect(user.walletUSD).toBe(12.5);
    expect(user.kycStatus).toBe("pending");
    expect(user.status).toBe("active");
  });

  it("falls back to safe defaults for unknown enum values", () => {
    const user = mapProfileToUser(
      profileRow({ role: "superuser", kyc_status: "weird", status: "frozen" }),
    );
    expect(user.role).toBe("user");
    expect(user.kycStatus).toBe("pending");
    expect(user.status).toBe("active");
  });

  it("preserves explicit suspended status and rejected KYC", () => {
    const user = mapProfileToUser(
      profileRow({ status: "suspended", kyc_status: "rejected", role: "agent" }),
    );
    expect(user.status).toBe("suspended");
    expect(user.kycStatus).toBe("rejected");
    expect(user.role).toBe("agent");
  });

  it("reconstructs a bank payment method only when all three parts are present", () => {
    const complete = mapProfileToUser(
      profileRow({
        platform_settings: {
          payment_bank_name: "DBBL",
          payment_bank_account_number: "1234567890",
          payment_bank_account_name: "Worker One",
        },
      }),
    );
    expect(complete.paymentMethods?.bank).toEqual({
      bankName: "DBBL",
      accountNumber: "1234567890",
      accountName: "Worker One",
      branchName: undefined,
    });

    const partial = mapProfileToUser(
      profileRow({
        platform_settings: {
          payment_bank_name: "DBBL",
          payment_bank_account_number: "1234567890",
          // missing account name
        },
      }),
    );
    expect(partial.paymentMethods?.bank).toBeUndefined();
  });

  it("leaves paymentMethods undefined when none are saved", () => {
    expect(mapProfileToUser(profileRow()).paymentMethods).toBeUndefined();
  });

  it("reads notification prefs from platform_settings with documented defaults", () => {
    const user = mapProfileToUser(
      profileRow({ platform_settings: { notif_promotions: true, notif_tasks: false } }),
    );
    expect(user.notificationPrefs?.promotions).toBe(true); // overridden
    expect(user.notificationPrefs?.tasks).toBe(false); // overridden
    expect(user.notificationPrefs?.push).toBe(true); // default
    expect(user.notificationPrefs?.email).toBe(false); // default
  });
});

function taskRow(overrides: Partial<TaskRow> = {}): TaskRow {
  return {
    id: "t1",
    created_by: "agent1",
    title: "Install our app",
    type: "app_install",
    description: "Do the thing",
    reward_usd: 0.5,
    status: "available",
    difficulty: "easy",
    slots_available: 10,
    total_slots: 10,
    time_left_label: "2 days",
    created_at: "2026-01-01T00:00:00.000Z",
    expires_at: "2026-01-08T00:00:00.000Z",
    requirements: ["step 1", "step 2"],
    ...overrides,
  };
}

describe("mapTaskRow", () => {
  it("maps a well-formed task", () => {
    const task = mapTaskRow(taskRow());
    expect(task.type).toBe("app_install");
    expect(task.rewardUSD).toBe(0.5);
    expect(task.difficulty).toBe("easy");
    expect(task.requirements).toEqual(["step 1", "step 2"]);
  });

  it("falls back to app_install for unknown task types", () => {
    expect(mapTaskRow(taskRow({ type: "mystery_type" })).type).toBe("app_install");
  });

  it("normalizes legacy 'open' status to 'available'", () => {
    expect(mapTaskRow(taskRow({ status: "open" })).status).toBe("available");
    expect(mapTaskRow(taskRow({ status: "garbage" })).status).toBe("available");
  });

  it("defaults unknown difficulty to medium", () => {
    expect(mapTaskRow(taskRow({ difficulty: "extreme" })).difficulty).toBe("medium");
  });

  it("uses an em-dash placeholder when no time-left label exists", () => {
    expect(mapTaskRow(taskRow({ time_left_label: null })).timeLeft).toBe("—");
  });

  it("falls back expiresAt to createdAt when null, and drops non-array requirements", () => {
    const task = mapTaskRow(
      taskRow({ expires_at: null, requirements: null }),
    );
    expect(task.expiresAt).toBe(task.createdAt);
    expect(task.requirements).toBeUndefined();
  });
});

function transactionRow(overrides: Partial<TransactionRow> = {}): TransactionRow {
  return {
    id: "tx1",
    user_id: "u1",
    type: "earning",
    amount_usd: 1.25,
    status: "completed",
    description: "Task reward",
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("mapTransactionRow", () => {
  it("coerces amount to a number and preserves valid type/status", () => {
    const tx = mapTransactionRow(transactionRow({ amount_usd: "2.50" as unknown as number }));
    expect(tx.amountUSD).toBe(2.5);
    expect(typeof tx.amountUSD).toBe("number");
  });

  it("falls back unknown type to 'earning' and unknown status to 'completed'", () => {
    const tx = mapTransactionRow(transactionRow({ type: "bonus", status: "void" }));
    expect(tx.type).toBe("earning");
    expect(tx.status).toBe("completed");
  });

  it("supplies a default description when null", () => {
    expect(mapTransactionRow(transactionRow({ description: null })).description).toBe(
      "Transaction update",
    );
  });

  it("only surfaces reviewedAt / rejectionReason when present", () => {
    const plain = mapTransactionRow(transactionRow());
    expect(plain.reviewedAt).toBeUndefined();
    expect(plain.rejectionReason).toBeUndefined();

    const reviewed = mapTransactionRow(
      transactionRow({ reviewed_at: "2026-01-02T00:00:00.000Z", rejection_reason: "Bad proof" }),
    );
    expect(reviewed.reviewedAt).toBeTruthy();
    expect(reviewed.rejectionReason).toBe("Bad proof");
  });
});

describe("mapAnnouncementRow", () => {
  function row(overrides: Partial<AnnouncementRow> = {}): AnnouncementRow {
    return {
      id: "a1",
      title: "Heads up",
      body: "Something happened",
      type: "info",
      created_at: "2026-03-15T10:00:00.000Z",
      data: null,
      ...overrides,
    };
  }

  it("maps body to message and trims the date to YYYY-MM-DD", () => {
    const a = mapAnnouncementRow(row());
    expect(a.message).toBe("Something happened");
    expect(a.date).toBe("2026-03-15");
    expect(a.isRead).toBe(false);
  });

  it("falls back unknown types to 'info' and keeps known ones", () => {
    expect(mapAnnouncementRow(row({ type: "alien" })).type).toBe("info");
    expect(mapAnnouncementRow(row({ type: "warning" })).type).toBe("warning");
    expect(mapAnnouncementRow(row({ type: "promotion" })).type).toBe("promotion");
  });

  it("pulls action metadata only when it is a string", () => {
    const a = mapAnnouncementRow(
      row({ data: { actionLabel: "Open", actionTab: "wallet", noise: 42 } }),
    );
    expect(a.actionLabel).toBe("Open");
    expect(a.actionTab).toBe("wallet");

    const b = mapAnnouncementRow(row({ data: { actionLabel: 5 } }));
    expect(b.actionLabel).toBeUndefined();
  });
});

describe("mapLeaderboardRows", () => {
  function lbRow(category: string, rank: number): LeaderboardRow {
    return {
      category,
      rank,
      user_id: `u${rank}`,
      full_name: `User ${rank}`,
      email: `u${rank}@example.com`,
      avatar_url: null,
      level: null,
      joined_date: "2026-01-01",
      total_earnings: null,
      total_referrals: null,
      completed_tasks: null,
    };
  }

  it("buckets rows by category and defaults nullable numerics to 0 / level 1", () => {
    const data = mapLeaderboardRows([
      lbRow("earners", 1),
      lbRow("referrers", 1),
      lbRow("completers", 1),
      lbRow("earners", 2),
    ]);
    expect(data.topEarners).toHaveLength(2);
    expect(data.topReferrers).toHaveLength(1);
    expect(data.topCompleters).toHaveLength(1);
    expect(data.topEarners[0].totalEarnings).toBe(0);
    expect(data.topEarners[0].level).toBe(1);
  });

  it("ignores rows with an unrecognized category", () => {
    const data = mapLeaderboardRows([lbRow("nonsense", 1)]);
    expect(data.topEarners).toHaveLength(0);
    expect(data.topReferrers).toHaveLength(0);
    expect(data.topCompleters).toHaveLength(0);
  });
});

describe("mapSubmissionRow", () => {
  function subRow(overrides: Partial<SubmissionRow> = {}): SubmissionRow {
    return {
      id: "s1",
      task_id: "t1",
      user_id: "u1",
      proof_url: "https://proof",
      note: "done",
      status: "pending",
      reward_usd: 0.75,
      submitted_at: "2026-01-01T00:00:00.000Z",
      rejection_reason: null,
      ...overrides,
    };
  }

  it("derives a medium fraud risk for pending and low for resolved", () => {
    expect(mapSubmissionRow(subRow({ status: "pending" })).fraudRisk).toBe("medium");
    expect(mapSubmissionRow(subRow({ status: "approved" })).fraudRisk).toBe("low");
    expect(mapSubmissionRow(subRow({ status: "rejected" })).fraudRisk).toBe("low");
  });

  it("marks flagged submissions as high fraud risk", () => {
    const s = mapSubmissionRow(subRow({ status: "flagged" }));
    expect(s.status).toBe("flagged");
    expect(s.fraudRisk).toBe("high");
  });

  it("falls back unknown status to pending", () => {
    expect(mapSubmissionRow(subRow({ status: "weird" })).status).toBe("pending");
  });

  it("flattens single-object and array joins for task/user/agent", () => {
    const fromObjects = mapSubmissionRow(
      subRow({
        task: { title: "Task A", created_by: "agent1", agent: { full_name: "Agent A" } },
        user: { full_name: "Wendy" },
      }),
    );
    expect(fromObjects.taskTitle).toBe("Task A");
    expect(fromObjects.agentName).toBe("Agent A");
    expect(fromObjects.userName).toBe("Wendy");
    expect(fromObjects.userAvatar).toBe("W");

    const fromArrays = mapSubmissionRow(
      subRow({
        tasks: [{ title: "Task B", profiles: [{ full_name: "Agent B" }] }],
        profiles: [{ full_name: "Will" }],
      }),
    );
    expect(fromArrays.taskTitle).toBe("Task B");
    expect(fromArrays.agentName).toBe("Agent B");
    expect(fromArrays.userName).toBe("Will");
  });

  it("uses safe placeholders when joins are missing", () => {
    const s = mapSubmissionRow(subRow({ proof_url: null, note: null }));
    expect(s.taskTitle).toBe("Task");
    expect(s.userName).toBe("User");
    expect(s.userAvatar).toBe("U");
    expect(s.proof).toBe("");
    expect(s.note).toBe("");
  });
});
