import { describe, expect, it } from "vitest";

import { buildAgentReportCsv } from "./AgentReports";
import { getAgentPaymentSummary, readAgentNotificationPrefs } from "./AgentSettings";

describe("readAgentNotificationPrefs", () => {
  it("falls back to the expected defaults", () => {
    expect(readAgentNotificationPrefs(undefined)).toEqual({
      submissions: true,
      lowBudget: true,
      completion: true,
      email: false,
    });
  });

  it("reads persisted agent notification settings", () => {
    expect(
      readAgentNotificationPrefs({
        notif_agent_submissions: false,
        notif_agent_low_budget: false,
        notif_agent_completion: true,
        notif_email: true,
      }),
    ).toEqual({
      submissions: false,
      lowBudget: false,
      completion: true,
      email: true,
    });
  });
});

describe("getAgentPaymentSummary", () => {
  it("shows not-added placeholders when no methods exist", () => {
    expect(
      getAgentPaymentSummary({
        paymentMethods: undefined,
      }),
    ).toEqual({
      bkash: "Not added",
      bank: "Not added",
    });
  });

  it("shows saved bKash and bank details", () => {
    expect(
      getAgentPaymentSummary({
        paymentMethods: {
          bkash: "01700000000",
          bank: {
            bankName: "Dutch Bangla Bank",
            accountNumber: "123456789",
            accountName: "Agent User",
          },
        },
      }),
    ).toEqual({
      bkash: "01700000000",
      bank: "Dutch Bangla Bank • 123456789",
    });
  });
});

describe("buildAgentReportCsv", () => {
  it("builds escaped CSV content for approved submissions", () => {
    expect(
      buildAgentReportCsv([
        {
          submittedAt: "2026-06-06T00:00:00.000Z",
          taskTitle: 'Task "A"',
          rewardUSD: 12.5,
          status: "approved",
        },
      ]),
    ).toBe(
      'data:text/csv;charset=utf-8,Submitted At,Task,Approved Payout USD,Status\n"2026-06-06T00:00:00.000Z","Task ""A""","12.5","approved"',
    );
  });
});
