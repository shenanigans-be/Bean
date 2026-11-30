import { Router } from "express";
import { NewEntry, entryUpdate, toSortKey, type Entry } from "@beansprout/shared";
import { ENTRY_COLUMNS, type Db } from "../db.js";
import { parseId, sendNotFound, sendValidationError } from "../http.js";

/**
 * Entries of one child. Mounted at /api/children/:childId/entries by the children
 * router, which 404s unknown children and sets `res.locals.childId`. Every route here
 * only ever touches that child's entries.
 */
export function entriesRouter(db: Db): Router {
  const router = Router();

  async function findEntry(childId: number, rawId: unknown): Promise<Entry | undefined> {
    const id = parseId(rawId);
    if (id === null) return undefined;
    const { rows } = await db.query<Entry>(
      `SELECT ${ENTRY_COLUMNS} FROM entries WHERE id = $1 AND child_id = $2`,
      [id, childId]
    );
    return rows[0];
  }

  router.get("/", async (_req, res) => {
    const { rows } = await db.query<Entry>(
      `SELECT ${ENTRY_COLUMNS} FROM entries
       WHERE child_id = $1 ORDER BY occurred_at_sort DESC, id DESC`,
      [res.locals.childId]
    );
    res.json(rows satisfies Entry[]);
  });

  router.post("/", async (req, res) => {
    const input = NewEntry.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }

    const { type, occurredAt, createdBy, data } = input.data;
    const { rows } = await db.query<Entry>(
      `INSERT INTO entries (child_id, type, occurred_at, occurred_at_sort, created_by, created_at, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${ENTRY_COLUMNS}`,
      [
        res.locals.childId,
        type,
        occurredAt,
        toSortKey(occurredAt),
        createdBy,
        new Date(),
        JSON.stringify(data),
      ]
    );
    res.status(201).json(rows[0] satisfies Entry);
  });

  router.put("/:id", async (req, res) => {
    const existing = await findEntry(res.locals.childId, req.params.id);
    if (!existing) {
      sendNotFound(res);
      return;
    }

    // The type can't change, so data is checked against the existing entry's type.
    const input = entryUpdate(existing.type).safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }

    const { occurredAt, createdBy, data } = input.data;
    const { rows } = await db.query<Entry>(
      `UPDATE entries SET occurred_at = $1, occurred_at_sort = $2, created_by = $3, data = $4
       WHERE id = $5 AND child_id = $6 RETURNING ${ENTRY_COLUMNS}`,
      [
        occurredAt,
        toSortKey(occurredAt),
        createdBy,
        JSON.stringify(data),
        existing.id,
        res.locals.childId,
      ]
    );
    res.json(rows[0] satisfies Entry);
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
      sendNotFound(res);
      return;
    }
    res.status(204).send();
  });

  return router;
}
