import type { Response } from "express";
import type { ZodError } from "@beansprout/shared";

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

export interface ValidationErrorBody {
  error: "Invalid request body";
  issues: { path: string; message: string }[];
}

/** Responds 400 with a flat list of what's wrong with the request body. */
export function sendValidationError(res: Response, error: ZodError): void {
  const body: ValidationErrorBody = {
    error: "Invalid request body",
    issues: error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    })),
  };
  res.status(400).json(body);
}

export function sendNotFound(res: Response): void {
  res.status(404).json({ error: "Not found" });
}
