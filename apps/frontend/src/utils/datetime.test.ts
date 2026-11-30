import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dayKeyOf,
  formatDateTime,
  formatDateTimeInput,
  formatDayHeading,
  isValidDateTime,
  parseOccurredAt,
  timeOf,
} from "./datetime";

describe("formatDateTime", () => {
  it("formats local time as dd/mm/yyyy - HH:MM with zero padding", () => {
    expect(formatDateTime(new Date(2026, 0, 5, 9, 3))).toBe("05/01/2026 - 09:03");
  });

  it("handles end-of-year and end-of-day values", () => {
    expect(formatDateTime(new Date(2026, 11, 31, 23, 59))).toBe("31/12/2026 - 23:59");
  });
});

describe("formatDateTimeInput", () => {
  it("inserts separators as digits are typed", () => {
    expect(formatDateTimeInput("")).toBe("");
    expect(formatDateTimeInput("0")).toBe("0");
    expect(formatDateTimeInput("05")).toBe("05");
    expect(formatDateTimeInput("050")).toBe("05/0");
    expect(formatDateTimeInput("0501")).toBe("05/01");
    expect(formatDateTimeInput("05012")).toBe("05/01/2");
    expect(formatDateTimeInput("05012026")).toBe("05/01/2026");
    expect(formatDateTimeInput("050120260")).toBe("05/01/2026 - 0");
    expect(formatDateTimeInput("0501202609")).toBe("05/01/2026 - 09");
    expect(formatDateTimeInput("05012026093")).toBe("05/01/2026 - 09:3");
    expect(formatDateTimeInput("050120260930")).toBe("05/01/2026 - 09:30");
  });

  it("ignores separators already present, so it can run on every keystroke", () => {
    expect(formatDateTimeInput("05/01/2026 - 09:30")).toBe("05/01/2026 - 09:30");
    expect(formatDateTimeInput("05/")).toBe("05");
  });

  it("drops non-digit characters", () => {
    expect(formatDateTimeInput("ab05cd01")).toBe("05/01");
  });

  it("stops after 12 digits", () => {
    expect(formatDateTimeInput("0501202609301234")).toBe("05/01/2026 - 09:30");
  });
});

describe("isValidDateTime", () => {
  it("accepts a well-formed real date and time", () => {
    expect(isValidDateTime("05/01/2026 - 09:30")).toBe(true);
    expect(isValidDateTime("31/12/2026 - 23:59")).toBe(true);
    expect(isValidDateTime("01/01/2026 - 00:00")).toBe(true);
  });

  it("rejects the wrong shape", () => {
    expect(isValidDateTime("")).toBe(false);
    expect(isValidDateTime("5/1/2026 - 09:30")).toBe(false);
    expect(isValidDateTime("05/01/2026 09:30")).toBe(false);
    expect(isValidDateTime("2026-01-05 09:30")).toBe(false);
    expect(isValidDateTime("05/01/2026 - 09:30 ")).toBe(false);
  });

  it("rejects impossible dates", () => {
    expect(isValidDateTime("31/02/2026 - 09:30")).toBe(false);
    expect(isValidDateTime("00/01/2026 - 09:30")).toBe(false);
    expect(isValidDateTime("05/13/2026 - 09:30")).toBe(false);
    expect(isValidDateTime("05/00/2026 - 09:30")).toBe(false);
  });

  it("handles leap years", () => {
    expect(isValidDateTime("29/02/2028 - 12:00")).toBe(true);
    expect(isValidDateTime("29/02/2026 - 12:00")).toBe(false);
  });

  it("rejects impossible times", () => {
    expect(isValidDateTime("05/01/2026 - 24:00")).toBe(false);
    expect(isValidDateTime("05/01/2026 - 09:60")).toBe(false);
  });
});

describe("dayKeyOf", () => {
  it("returns a sortable yyyy-mm-dd key", () => {
    expect(dayKeyOf("05/01/2026 - 09:30")).toBe("2026-01-05");
  });

  it("returns 'unknown' for malformed input", () => {
    expect(dayKeyOf("not a date")).toBe("unknown");
  });
});

describe("timeOf", () => {
  it("returns the HH:MM part", () => {
    expect(timeOf("05/01/2026 - 09:30")).toBe("09:30");
  });

  it("returns malformed input unchanged", () => {
    expect(timeOf("not a date")).toBe("not a date");
  });
});

describe("parseOccurredAt", () => {
  it("parses into a local-time Date", () => {
    expect(parseOccurredAt("05/01/2026 - 09:30")).toEqual(new Date(2026, 0, 5, 9, 30));
  });

  it("returns null for malformed input", () => {
    expect(parseOccurredAt("not a date")).toBeNull();
  });

  it("round-trips with formatDateTime", () => {
    const value = "29/02/2028 - 23:05";
    const parsed = parseOccurredAt(value);
    expect(parsed).not.toBeNull();
    expect(formatDateTime(parsed!)).toBe(value);
  });
});

describe("formatDayHeading", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("labels today and yesterday, and formats other days as dd/mm/yyyy", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 5, 14, 0));

    expect(formatDayHeading("2026-01-05")).toBe("Today");
    expect(formatDayHeading("2026-01-04")).toBe("Yesterday");
    expect(formatDayHeading("2026-01-03")).toBe("03/01/2026");
  });

  it("works across a month boundary", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 2, 1, 8, 0));

    expect(formatDayHeading("2026-02-28")).toBe("Yesterday");
  });
});
