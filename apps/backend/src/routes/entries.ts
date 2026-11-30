import { Router } from "express";
import type { Db } from "../db.js";
import {
  ENTRY_TYPES,
  isValidOccurredAt,
  parseId,
  toEntry,
  toSortKey,
  type EntryRow,
} from "../types.js";

const INVALID_OCCURRED_AT_ERROR = "occurredAt must match dd/mm/yyyy - HH:MM and be a real date";

function cleanCreatedBy(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Entries of one child. Mounted at /api/children/:childId/entries by the children
 * router, which 404s unknown children and sets `res.locals.childId`. Every route here
 * only ever touches that child's entries.
 */
export function entriesRouter(db: Db): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { rows } = await db.query<EntryRow>(
      "SELECT * FROM entries WHERE child_id = $1 ORDER BY occurred_at_sort DESC, id DESC",
      [res.locals.childId]
    );
    res.json(rows.map(toEntry));
  });

  router.post("/", async (req, res) => {
    const { type, occurredAt, createdBy, data } = req.body ?? {};

    if (!ENTRY_TYPES.includes(type)) {
      res.status(400).json({ error: "Invalid or missing type" });
      return;
    }
    if (!isValidOccurredAt(occurredAt)) {
      res.status(400).json({ error: INVALID_OCCURRED_AT_ERROR });
      return;
    }
    if (typeof data !== "object" || data === null) {
      res.status(400).json({ error: "data must be an object" });
      return;
    }

    const { rows } = await db.query<EntryRow>(
      `INSERT INTO entries (child_id, type, occurred_at, occurred_at_sort, created_by, created_at, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        res.locals.childId,
        type,
        occurredAt,
        toSortKey(occurredAt),
        cleanCreatedBy(createdBy),
        new Date(),
        JSON.stringify(data),
      ]
    );
    res.status(201).json(toEntry(rows[0]));
  });

  router.put("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const { rows: existing } =
      id === null
        ? { rows: [] }
        : await db.query<EntryRow>("SELECT id FROM entries WHERE id = $1 AND child_id = $2", [
            id,
            res.locals.childId,
          ]);
    if (existing.length === 0) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const { occurredAt, createdBy, data } = req.body ?? {};

    if (!isValidOccurredAt(occurredAt)) {
      res.status(400).json({ error: INVALID_OCCURRED_AT_ERROR });
      return;
    }
    if (typeof data !== "object" || data === null) {
      res.status(400).json({ error: "data must be an object" });
      return;
    }

    const { rows } = await db.query<EntryRow>(
      `UPDATE entries SET occurred_at = $1, occurred_at_sort = $2, created_by = $3, data = $4
       WHERE id = $5 AND child_id = $6 RETURNING *`,
      [
        occurredAt,
        toSortKey(occurredAt),
        cleanCreatedBy(createdBy),
        JSON.stringify(data),
        id,
        res.locals.childId,
      ]
    );
    res.json(toEntry(rows[0]));
  });

  router.delete("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    const result =
      id === null
        ? { rowCount: 0 }
        : await db.query("DELETE FROM entries WHERE id = $1 AND child_id = $2", [
            id,
            res.locals.childId,
          ]);
    if (result.rowCount === 0) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.status(204).send();
  });

  return router;
}
