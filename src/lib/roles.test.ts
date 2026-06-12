import { describe, expect, it } from "vitest";
import { roleLabel } from "./roles";

describe("roleLabel", () => {
  it("renders the product-facing label for each DB role", () => {
    expect(roleLabel("user")).toBe("Worker");
    expect(roleLabel("agent")).toBe("Agent");
    expect(roleLabel("admin")).toBe("Admin");
  });

  it("defaults unknown or missing roles to 'Worker'", () => {
    expect(roleLabel(undefined)).toBe("Worker");
    expect(roleLabel(null)).toBe("Worker");
    expect(roleLabel("")).toBe("Worker");
    expect(roleLabel("superuser")).toBe("Worker");
  });
});
