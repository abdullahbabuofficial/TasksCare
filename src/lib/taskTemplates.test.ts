import { describe, expect, it } from "vitest";
import {
  applyTemplate,
  CATEGORY_LABELS,
  getTemplatesByCategory,
  TASK_TEMPLATES,
  type TaskTemplate,
  type TaskTemplateCategory,
} from "./taskTemplates";

describe("TASK_TEMPLATES registry", () => {
  it("has at least one template with unique ids", () => {
    expect(TASK_TEMPLATES.length).toBeGreaterThan(0);
    const ids = TASK_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only references categories that have a label", () => {
    for (const t of TASK_TEMPLATES) {
      expect(CATEGORY_LABELS[t.category]).toBeTruthy();
    }
  });

  it("declares a variable for every placeholder used in its text", () => {
    const placeholders = (text: string): string[] =>
      Array.from(text.matchAll(/\{([a-z_]+)\}/g)).map((m) => m[1]);

    for (const t of TASK_TEMPLATES) {
      const declared = new Set(t.variables.map((v) => v.key));
      const used = new Set([
        ...placeholders(t.titleTemplate),
        ...placeholders(t.descriptionTemplate),
        ...t.requirementsTemplate.flatMap(placeholders),
      ]);
      for (const key of used) {
        expect(declared.has(key), `template ${t.id} uses undeclared {${key}}`).toBe(true);
      }
    }
  });
});

describe("getTemplatesByCategory", () => {
  it("returns only templates in the requested category", () => {
    const categories = Object.keys(CATEGORY_LABELS) as TaskTemplateCategory[];
    for (const category of categories) {
      const result = getTemplatesByCategory(category);
      expect(result.every((t) => t.category === category)).toBe(true);
    }
  });

  it("partitions the whole registry across categories with no loss", () => {
    const categories = Object.keys(CATEGORY_LABELS) as TaskTemplateCategory[];
    const total = categories.reduce((n, c) => n + getTemplatesByCategory(c).length, 0);
    expect(total).toBe(TASK_TEMPLATES.length);
  });
});

describe("applyTemplate", () => {
  const template: TaskTemplate = {
    id: "test-tpl",
    category: "search",
    type: "google_search_visit",
    icon: (() => null) as unknown as TaskTemplate["icon"],
    label: "Test",
    tagline: "A test template",
    suggestedReward: 0.42,
    suggestedDifficulty: "medium",
    suggestedDurationDays: 7,
    suggestedSlots: 25,
    variables: [
      { key: "keyword", label: "Keyword", type: "text" },
      { key: "target_url", label: "URL", type: "url" },
    ],
    titleTemplate: "Search {keyword}",
    descriptionTemplate: "Find {keyword} then visit {target_url}",
    requirementsTemplate: ["Search for {keyword}", "Open {target_url}"],
  };

  it("substitutes every placeholder when all values are provided", () => {
    const result = applyTemplate(template, {
      keyword: "best vpn",
      target_url: "https://example.com",
    });
    expect(result.title).toBe("Search best vpn");
    expect(result.description).toBe("Find best vpn then visit https://example.com");
    expect(result.requirements).toEqual([
      "Search for best vpn",
      "Open https://example.com",
    ]);
  });

  it("leaves unfilled placeholders intact so drafts still preview", () => {
    const result = applyTemplate(template, { keyword: "shoes" });
    expect(result.title).toBe("Search shoes");
    expect(result.description).toBe("Find shoes then visit {target_url}");
  });

  it("carries the template's suggested defaults through to the draft", () => {
    const result = applyTemplate(template, {});
    expect(result.type).toBe("google_search_visit");
    expect(result.rewardUsd).toBe(0.42);
    expect(result.difficulty).toBe("medium");
    expect(result.durationDays).toBe(7);
    expect(result.totalSlots).toBe(25);
  });
});
