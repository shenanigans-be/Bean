import { describe, expect, it } from "vitest";
import {
  isValidOccurredAt,
  parseChildName,
  toChild,
  toEntry,
  toSortKey,
  type EntryRow,
} from "./types.js";

describe("isValidOccurredAt", () => {
  it("accepts a well-formed real date and time", () => {
    expect(isValidOccurredAt("05/01/2026 - 09:30")).toBe(true);
    expect(isValidOccurredAt("31/12/2026 - 23:59")).toBe(true);
    expect(isValidOccurredAt("01/01/2026 - 00:00")).toBe(true);
  });

  it("rejects non-strings", () => {
    expect(isValidOccurredAt(undefined)).toBe(false);
    expect(isValidOccurredAt(null)).toBe(false);
    expect(isValidOccurredAt(20260105)).toBe(false);
    expect(isValidOccurredAt(new Date(2026, 0, 5))).toBe(false);
  });

  it("rejects the wrong shape", () => {
    expect(isValidOccurredAt("")).toBe(false);
    expect(isValidOccurredAt("5/1/2026 - 09:30")).toBe(false);
    expect(isValidOccurredAt("05/01/2026 09:30")).toBe(false);
    expect(isValidOccurredAt("2026-01-05T09:30:00Z")).toBe(false);
  });

  it("rejects impossible dates and times", () => {
    expect(isValidOccurredAt("31/02/2026 - 09:30")).toBe(false);
    expect(isValidOccurredAt("00/01/2026 - 09:30")).toBe(false);
    expect(isValidOccurredAt("05/13/2026 - 09:30")).toBe(false);
    expect(isValidOccurredAt("05/01/2026 - 24:00")).toBe(false);
    expect(isValidOccurredAt("05/01/2026 - 09:60")).toBe(false);
  });

  it("handles leap years", () => {
    expect(isValidOccurredAt("29/02/2028 - 12:00")).toBe(true);
    expect(isValidOccurredAt("29/02/2026 - 12:00")).toBe(false);
  });
});

describe("toSortKey", () => {
  it("converts to yyyy-mm-dd HH:MM", () => {
    expect(toSortKey("05/01/2026 - 09:30")).toBe("2026-01-05 09:30");
  });

  it("produces keys that sort chronologically as plain strings", () => {
    const values = [
      "01/02/2026 - 08:00",
      "31/12/2025 - 23:59",
      "05/01/2026 - 09:30",
      "05/01/2026 - 09:05",
    ];
    const sorted = values.map(toSortKey).sort();
    expect(sorted).toEqual([
      "2025-12-31 23:59",
      "2026-01-05 09:05",
      "2026-01-05 09:30",
      "2026-02-01 08:00",
    ]);
  });

  it("returns malformed input unchanged", () => {
    expect(toSortKey("not a date")).toBe("not a date");
  });
});

describe("toEntry", () => {
  it("maps a DB row to the API shape and parses the data JSON", () => {
    const row: EntryRow = {
      id: 7,
      child_id: 3,
      type: "bottle",
      occurred_at: "05/01/2026 - 09:30",
      occurred_at_sort: "2026-01-05 09:30",
      created_by: "Sam",
      created_at: "2026-01-05T09:31:00.000Z",
      data: '{"amountMl":120}',
    };

    expect(toEntry(row)).toEqual({
      id: 7,
      childId: 3,
      type: "bottle",
      occurredAt: "05/01/2026 - 09:30",
      createdBy: "Sam",
      createdAt: "2026-01-05T09:31:00.000Z",
      data: { amountMl: 120 },
    });
  });
});

describe("parseChildName", () => {
  it("returns the trimmed name", () => {
    expect(parseChildName("  Robin ")).toBe("Robin");
  });

  it("accepts up to 100 characters", () => {
    expect(parseChildName("a".repeat(100))).toBe("a".repeat(100));
  });

  it.each([
    ["undefined", undefined],
    ["null", null],
    ["a number", 42],
    ["empty", ""],
    ["whitespace only", "  "],
    ["over 100 characters", "a".repeat(101)],
  ])("returns null for %s", (_label, value) => {
    expect(parseChildName(value)).toBeNull();
  });
});

describe("toChild", () => {
  it("maps a DB row to the API shape", () => {
    expect(
      toChild({ id: 3, name: "Robin", created_at: "2026-01-05T09:00:00.000Z" })
    ).toEqual({ id: 3, name: "Robin", createdAt: "2026-01-05T09:00:00.000Z" });
  });
});
