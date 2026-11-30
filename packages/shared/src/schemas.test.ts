import { describe, expect, it } from "vitest";
import {
  Child,
  ChildInput,
  ENTRY_TYPES,
  Entry,
  NewEntry,
  Settings,
  entryUpdate,
  isCategoryEnabled,
} from "./index.js";

const child = { id: 1, name: "Robin", createdAt: "2026-01-05T09:31:00.000Z" };

const entry = {
  id: 7,
  childId: 1,
  type: "bottle",
  occurredAt: "05/01/2026 - 09:30",
  createdBy: "Sam",
  createdAt: "2026-01-05T09:31:00.000Z",
  data: { source: "formula", volume: 120, notes: "" },
};

describe("Child", () => {
  it("accepts a valid child", () => {
    expect(Child.parse(child)).toEqual(child);
  });

  it.each([
    ["a non-integer id", { ...child, id: 1.5 }],
    ["a zero id", { ...child, id: 0 }],
    ["an id too big for Postgres", { ...child, id: 2147483648 }],
    ["an empty name", { ...child, name: "" }],
    ["a non-ISO createdAt", { ...child, createdAt: "05/01/2026" }],
    ["an extra field", { ...child, nickname: "Rob" }],
  ])("rejects %s", (_label, value) => {
    expect(Child.safeParse(value).success).toBe(false);
  });
});

describe("ChildInput", () => {
  it("trims the name", () => {
    expect(ChildInput.parse({ name: "  Robin " })).toEqual({ name: "Robin" });
  });

  it.each([
    ["missing", {}],
    ["blank", { name: "  " }],
    ["over 100 characters", { name: "a".repeat(101) }],
  ])("rejects a name that is %s", (_label, value) => {
    expect(ChildInput.safeParse(value).success).toBe(false);
  });
});

describe("Entry", () => {
  it("accepts a valid entry", () => {
    expect(Entry.parse(entry)).toEqual(entry);
  });

  it("has a variant for every entry type", () => {
    expect(Entry.options.map((o) => o.shape.type.value).sort()).toEqual([...ENTRY_TYPES].sort());
  });

  it("checks data against the entry's type", () => {
    expect(Entry.safeParse({ ...entry, data: { kind: "wet", notes: "" } }).success).toBe(false);
    expect(
      Entry.safeParse({ ...entry, type: "diaper", data: { kind: "wet", notes: "" } }).success
    ).toBe(true);
  });

  it("allows a null createdBy but not an empty one", () => {
    expect(Entry.safeParse({ ...entry, createdBy: null }).success).toBe(true);
    expect(Entry.safeParse({ ...entry, createdBy: "" }).success).toBe(false);
  });
});

describe("NewEntry", () => {
  const input = {
    type: "bottle",
    occurredAt: "05/01/2026 - 09:30",
    data: { source: "formula", volume: 120, notes: "" },
  };

  it.each([
    [undefined, null],
    [null, null],
    ["", null],
    ["  ", null],
    [" Sam ", "Sam"],
  ])("normalises createdBy %j to %j", (createdBy, expected) => {
    expect(NewEntry.parse({ ...input, createdBy }).createdBy).toBe(expected);
  });

  it("rejects id, childId and createdAt (the server sets those)", () => {
    expect(NewEntry.safeParse({ ...input, id: 1 }).success).toBe(false);
    expect(NewEntry.safeParse({ ...input, childId: 1 }).success).toBe(false);
    expect(NewEntry.safeParse({ ...input, createdAt: entry.createdAt }).success).toBe(false);
  });
});

describe("entryUpdate", () => {
  it("checks data against the given type", () => {
    const update = { occurredAt: "05/01/2026 - 09:30", data: { kind: "wet", notes: "" } };
    expect(entryUpdate("diaper").safeParse(update).success).toBe(true);
    expect(entryUpdate("bottle").safeParse(update).success).toBe(false);
  });

  it("doesn't accept a type", () => {
    expect(
      entryUpdate("diaper").safeParse({
        type: "diaper",
        occurredAt: "05/01/2026 - 09:30",
        data: { kind: "wet", notes: "" },
      }).success
    ).toBe(false);
  });
});

describe("Settings", () => {
  it("accepts empty settings", () => {
    expect(Settings.parse({ defaults: {}, enabledCategories: {} })).toEqual({
      defaults: {},
      enabledCategories: {},
    });
  });

  it("accepts partial defaults per type", () => {
    const value = { defaults: { bottle: { volume: 120 } }, enabledCategories: { pump: false } };
    expect(Settings.parse(value)).toEqual(value);
  });
});

describe("isCategoryEnabled", () => {
  it("treats missing categories as enabled", () => {
    expect(isCategoryEnabled({}, "pump")).toBe(true);
    expect(isCategoryEnabled({ pump: true }, "pump")).toBe(true);
    expect(isCategoryEnabled({ pump: false }, "pump")).toBe(false);
  });
});
