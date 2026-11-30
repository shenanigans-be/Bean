import { z } from "zod";

const OCCURRED_AT_RE = /^(\d{2})\/(\d{2})\/(\d{4}) - (\d{2}):(\d{2})$/;

/**
 * True for a "dd/mm/yyyy - HH:MM" string that is a real date and time (so no 31/02,
 * no 24:00). This is local time on purpose, without a time zone: see
 * docs/TECHNICAL.md.
 */
export function isValidOccurredAt(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = OCCURRED_AT_RE.exec(value);
  if (!match) return false;
  const [, dd, mm, yyyy, hh, min] = match;
  const day = Number(dd);
  const month = Number(mm);
  const hour = Number(hh);
  const minute = Number(min);
  if (month < 1 || month > 12) return false;
  if (hour > 23 || minute > 59) return false;
  const daysInMonth = new Date(Number(yyyy), month, 0).getDate();
  return day >= 1 && day <= daysInMonth;
}

/**
 * Converts "dd/mm/yyyy - HH:MM" into "yyyy-mm-dd HH:MM", which sorts chronologically
 * as a plain string. Returns the input unchanged if it isn't in that format.
 */
export function toSortKey(occurredAt: string): string {
  const match = OCCURRED_AT_RE.exec(occurredAt);
  if (!match) return occurredAt;
  const [, dd, mm, yyyy, hh, min] = match;
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

/** When something happened, as entered: local time "dd/mm/yyyy - HH:MM". */
export const OccurredAt = z
  .string()
  .refine(isValidOccurredAt, "must match dd/mm/yyyy - HH:MM and be a real date and time");
export type OccurredAt = z.infer<typeof OccurredAt>;
