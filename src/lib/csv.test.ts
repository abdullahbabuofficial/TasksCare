import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCsv, csvField, escapeCsvCell } from "./csv";
import { datedCsvName } from "./exportCsv";

describe("escapeCsvCell", () => {
  it("returns empty string for null and undefined", () => {
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(undefined)).toBe("");
  });

  it("serializes primitives and Date instances", () => {
    expect(escapeCsvCell("TasksCare")).toBe("TasksCare");
    expect(escapeCsvCell(42)).toBe("42");
    expect(escapeCsvCell(true)).toBe("true");
    expect(escapeCsvCell(new Date("2026-04-29T10:20:30.000Z"))).toBe(
      "2026-04-29T10:20:30.000Z",
    );
  });

  it("exposes csvField as an alias of escapeCsvCell", () => {
    expect(csvField).toBe(escapeCsvCell);
  });

  describe("spreadsheet formula neutralization", () => {
    it.each([
      ["=SUM(A1)", "'=SUM(A1)"],
      ["=SUM(A1:A10)", "'=SUM(A1:A10)"],
      ["+1+1", "'+1+1"],
      ["-cmd|' /C calc'!A0", "'-cmd|' /C calc'!A0"],
      ["@SUM(1+1)", "'@SUM(1+1)"],
      ["\t=1", "'\t=1"],
      ["\tplain", "'\tplain"],
      ["  =1", "'  =1"],
      ["   +cmd", "'   +cmd"],
      ["  -12.50", "'  -12.50"],
      ["-12.50+1", "'-12.50+1"],
      ["+5-2", "'+5-2"],
      ["-12.", "'-12."],
      ["-.5", "'-.5"],
    ])("neutralizes dangerous trigger %j -> %j", (input, expected) => {
      expect(escapeCsvCell(input)).toBe(expected);
    });

    it("neutralizes and RFC-4180 quotes carriage-return triggers", () => {
      expect(escapeCsvCell("\r=1")).toBe(`"'\r=1"`);
      expect(escapeCsvCell("\rplain")).toBe(`"'\rplain"`);
    });

    it("neutralizes formulas that also contain commas or double quotes", () => {
      expect(escapeCsvCell("=1,2")).toBe(`"'=1,2"`);
      expect(escapeCsvCell('=HYPERLINK("https://evil.example","click")')).toBe(
        `"'=HYPERLINK(""https://evil.example"",""click"")"`,
      );
    });

    it("preserves safe plain signed numbers without adding a leading apostrophe", () => {
      expect(escapeCsvCell("-12.50")).toBe("-12.50");
      expect(escapeCsvCell("+5")).toBe("+5");
      expect(escapeCsvCell("-0")).toBe("-0");
      expect(escapeCsvCell("+123.45")).toBe("+123.45");
      expect(escapeCsvCell(-12.5)).toBe("-12.5");
    });
  });

  describe("RFC 4180 quoting", () => {
    it("quotes cells containing commas", () => {
      expect(escapeCsvCell("Dhaka, Bangladesh")).toBe('"Dhaka, Bangladesh"');
    });

    it("doubles embedded double quotes and wraps in quotes", () => {
      expect(escapeCsvCell('He said "ok"')).toBe('"He said ""ok"""');
    });

    it("quotes cells containing LF or CRLF newlines", () => {
      expect(escapeCsvCell("line1\nline2")).toBe('"line1\nline2"');
      expect(escapeCsvCell("line1\r\nline2")).toBe('"line1\r\nline2"');
    });
  });
});

describe("buildCsv", () => {
  it("joins rows with CRLF and escapes both headers and data cells", () => {
    const csv = buildCsv(
      ["=HACK", "Amount, USD", 'Note "A"'],
      [
        ["+1+1", -12.5, 'line1\n"quoted"'],
        ["@SUM(A1)", "+5", null],
      ],
    );

    expect(csv).toBe(
      [
        `'=HACK,"Amount, USD","Note ""A"""`,
        `'+1+1,-12.5,"line1\n""quoted"""`,
        `'@SUM(A1),+5,`,
      ].join("\r\n"),
    );
  });

  it("handles empty data rows while still neutralizing headers", () => {
    expect(buildCsv(["=Header", "Plain"], [])).toBe("'=Header,Plain");
  });
});

describe("datedCsvName", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("appends the current UTC YYYY-MM-DD date and .csv suffix", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-04-29T15:30:00.000Z"));
    expect(datedCsvName("payouts")).toBe("payouts_2026-04-29.csv");
  });
});
