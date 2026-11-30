import { z } from "zod";

/** Database id: a positive integer that fits a Postgres INTEGER. */
export const Id = z.int().positive().max(2147483647);
export type Id = z.infer<typeof Id>;

/** An ISO 8601 timestamp with offset, e.g. "2026-01-05T09:31:00.000Z". */
export const Timestamp = z.iso.datetime({ offset: true });
export type Timestamp = z.infer<typeof Timestamp>;

export const CHILD_NAME_MAX_LENGTH = 100;

/** A child's one and only name: trimmed, 1–100 characters. */
export const ChildName = z.string().trim().min(1).max(CHILD_NAME_MAX_LENGTH);

/** A child, exactly as stored and as sent over the API. */
export const Child = z.strictObject({
  id: Id,
  name: ChildName,
  createdAt: Timestamp,
});
export type Child = z.infer<typeof Child>;

/** Request body to create or rename a child. */
export const ChildInput = z.strictObject({
  name: ChildName,
});
export type ChildInput = z.infer<typeof ChildInput>;
