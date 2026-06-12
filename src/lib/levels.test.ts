import { describe, expect, it } from "vitest";
import { getLevelData, getLevelTiers } from "./levels";

describe("getLevelTiers", () => {
  it("exposes six ascending, contiguous tiers", () => {
    const tiers = getLevelTiers();
    expect(tiers).toHaveLength(6);
    expect(tiers[0].level).toBe(1);
    expect(tiers[tiers.length - 1].level).toBe(6);
    // each tier picks up exactly where the previous one ended
    for (let i = 1; i < tiers.length; i++) {
      expect(tiers[i].minTasks).toBe(tiers[i - 1].maxTasks + 1);
    }
  });
});

describe("getLevelData", () => {
  it("places a brand-new worker in tier 1 with the next tier ahead", () => {
    const { current, next, tasksNeeded } = getLevelData(0);
    expect(current.level).toBe(1);
    expect(next?.level).toBe(2);
    expect(tasksNeeded).toBe(11);
  });

  it("promotes exactly at a tier boundary", () => {
    // 11 completed tasks is the first task of tier 2 ("Starter")
    expect(getLevelData(11).current.level).toBe(2);
    // 10 is still the last task of tier 1
    expect(getLevelData(10).current.level).toBe(1);
  });

  it("computes tasks needed to reach the next tier", () => {
    // tier 2 spans 11..20; at 15 you need 21 - 15 = 6 to reach tier 3
    expect(getLevelData(15).tasksNeeded).toBe(6);
  });

  it("never lets progress exceed 100%", () => {
    const { progress } = getLevelData(20);
    expect(progress).toBeLessThanOrEqual(100);
    expect(progress).toBeGreaterThanOrEqual(0);
  });

  it("caps out at the top tier with full progress and no next tier", () => {
    const top = getLevelData(101);
    expect(top.current.level).toBe(6);
    expect(top.next).toBeNull();
    expect(top.progress).toBe(100);
    expect(top.tasksNeeded).toBe(0);
  });

  it("stays in the top tier far beyond its max", () => {
    expect(getLevelData(100000).current.level).toBe(6);
  });
});
