export const ENTRY_TYPES = [
  "diaper",
  "bottle",
  "breast",
  "solids",
  "pump",
  "sleep",
  "meds",
  "misc",
] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

/** A `children` row as node-postgres returns it. */
export interface ChildRow {
  id: number;
  name: string;
  created_at: Date;
}

export interface Child {
  id: number;
  name: string;
  createdAt: string;
}

export function toChild(row: ChildRow): Child {
  return { id: row.id, name: row.name, createdAt: row.created_at.toISOString() };
}

export const CHILD_NAME_MAX_LENGTH = 100;

/** Returns the trimmed name if it's a usable child name, otherwise null. */
export function parseChildName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (name.length === 0 || name.length > CHILD_NAME_MAX_LENGTH) return null;
  return name;
}

/** An `entries` row as node-postgres returns it (JSONB parsed, timestamps as Date). */
export interface EntryRow {
  id: number;
  child_id: number;
  type: EntryType;
  occurred_at: string;
  occurred_at_sort: string;
  created_by: string | null;
  created_at: Date;
  data: Record<string, unknown>;
}

export interface Entry {
  id: number;
  childId: number;
  type: EntryType;
  occurredAt: string;
  createdBy: string | null;
  createdAt: string;
  data: Record<string, unknown>;
}

export function toEntry(row: EntryRow): Entry {
  return {
    id: row.id,
    childId: row.child_id,
    type: row.type,
    occurredAt: row.occurred_at,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
    data: row.data,
  };
}

const OCCURRED_AT_RE = /^(\d{2})\/(\d{2})\/(\d{4}) - (\d{2}):(\d{2})$/;

export function isValidOccurredAt(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = OCCURRED_AT_RE.exec(value);
  if (!match) return false;
  const [, dd, mm, yyyy, hh, min] = match;
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  const hour = Number(hh);
  const minute = Number(min);
  if (month < 1 || month > 12) return false;
  if (hour > 23 || minute > 59) return false;
  const daysInMonth = new Date(year, month, 0).getDate();
  if (day < 1 || day > daysInMonth) return false;
  return true;
}

/** Converts "dd/mm/yyyy - HH:MM" into a lexicographically (= chronologically) sortable "yyyy-mm-dd HH:MM" key. */
export function toSortKey(occurredAt: string): string {
  const match = OCCURRED_AT_RE.exec(occurredAt);
  if (!match) return occurredAt;
  const [, dd, mm, yyyy, hh, min] = match;
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

const MAX_POSTGRES_INTEGER = 2147483647;

/**
 * Parses a raw `:id` route param. Returns null unless it's a plain positive integer
 * that fits a Postgres INTEGER, so lookups never hit the database with junk.
 */
export function parseId(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^[1-9]\d{0,9}$/.test(raw)) return null;
  const id = Number(raw);
  return id <= MAX_POSTGRES_INTEGER ? id : null;
}
