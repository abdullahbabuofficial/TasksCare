import { describe, expect, it } from "vitest";
import type { SupportMessage } from "@/lib/api/supportApi";
import {
  dayLabel,
  groupByDay,
  isOptimisticId,
  makeOptimisticId,
  mergeMessage,
} from "./chat";

function msg(overrides: Partial<SupportMessage> = {}): SupportMessage {
  return {
    id: "m1",
    ticket_id: "tk1",
    author_id: "u1",
    author_role: "user",
    body: "hello",
    internal: false,
    created_at: "2026-01-01T10:00:00.000Z",
    ...overrides,
  };
}

describe("optimistic ids", () => {
  it("mints ids recognized as optimistic", () => {
    const id = makeOptimisticId();
    expect(id.startsWith("opt-")).toBe(true);
    expect(isOptimisticId(id)).toBe(true);
  });

  it("generates distinct ids", () => {
    expect(makeOptimisticId()).not.toBe(makeOptimisticId());
  });

  it("does not treat server ids as optimistic", () => {
    expect(isOptimisticId("550e8400-e29b-41d4-a716-446655440000")).toBe(false);
  });
});

describe("dayLabel", () => {
  it("returns an empty string for an invalid date", () => {
    expect(dayLabel("not-a-date")).toBe("");
  });

  it("labels today and yesterday relative to now", () => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    expect(dayLabel(now.toISOString())).toBe("Today");
    expect(dayLabel(yesterday.toISOString())).toBe("Yesterday");
  });
});

describe("mergeMessage", () => {
  it("replaces an existing message with the same id", () => {
    const list = [msg({ id: "m1", body: "old" })];
    const next = mergeMessage(list, msg({ id: "m1", body: "edited" }));
    expect(next).toHaveLength(1);
    expect(next[0].body).toBe("edited");
  });

  it("reconciles an optimistic message with the server echo", () => {
    const optimistic = msg({
      id: makeOptimisticId(),
      author_id: "u1",
      author_role: "user",
      body: "  hi there  ",
    });
    const server = msg({
      id: "server-id",
      author_id: "u1",
      author_role: "user",
      body: "hi there",
    });
    const next = mergeMessage([optimistic], server);
    expect(next).toHaveLength(1);
    expect(next[0].id).toBe("server-id");
  });

  it("appends a genuinely new message and keeps the list sorted by created_at", () => {
    const list = [msg({ id: "m1", created_at: "2026-01-01T10:00:00.000Z" })];
    const earlier = msg({ id: "m0", created_at: "2026-01-01T09:00:00.000Z" });
    const next = mergeMessage(list, earlier);
    expect(next.map((m) => m.id)).toEqual(["m0", "m1"]);
  });

  it("does not collapse different authors with the same body", () => {
    const optimistic = msg({ id: makeOptimisticId(), author_id: "u1", body: "thanks" });
    const other = msg({ id: "s1", author_id: "consultant1", author_role: "consultant", body: "thanks" });
    const next = mergeMessage([optimistic], other);
    expect(next).toHaveLength(2);
  });
});

describe("groupByDay", () => {
  it("groups consecutive same-day messages and splits across days", () => {
    const messages = [
      msg({ id: "a", created_at: "2026-01-01T08:00:00.000Z" }),
      msg({ id: "b", created_at: "2026-01-01T20:00:00.000Z" }),
      msg({ id: "c", created_at: "2026-01-02T08:00:00.000Z" }),
    ];
    const groups = groupByDay(messages);
    expect(groups).toHaveLength(2);
    expect(groups[0].messages.map((m) => m.id)).toEqual(["a", "b"]);
    expect(groups[1].messages.map((m) => m.id)).toEqual(["c"]);
  });

  it("returns no groups for an empty list", () => {
    expect(groupByDay([])).toEqual([]);
  });
});
