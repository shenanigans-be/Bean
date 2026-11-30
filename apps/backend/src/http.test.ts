import { describe, expect, it } from "vitest";
import { parseId } from "./http.js";

describe("parseId", () => {
  it.each([
    ["1", 1],
    ["42", 42],
    ["2147483647", 2147483647],
  ])("parses %s", (raw, expected) => {
    expect(parseId(raw)).toBe(expected);
  });

  it.each([
    ["zero", "0"],
    ["negative", "-1"],
    ["leading zero", "01"],
    ["decimal", "1.5"],
    ["exponent", "1e3"],
    ["letters", "abc"],
    ["trailing letters", "12abc"],
    ["whitespace", " 1"],
    ["empty", ""],
    ["too big for a Postgres INTEGER", "2147483648"],
    ["way too big", "99999999999999999999"],
    ["not a string", 1],
    ["undefined", undefined],
  ])("returns null for %s", (_label, raw) => {
    expect(parseId(raw)).toBeNull();
  });
});
