import { Router } from "express";
import type { Db } from "../db.js";
import {
  ENTRY_TYPES,
  isValidOccurredAt,
  toEntry,
  toSortKey,
  type EntryRow,
} from "../types.js";

/**
 * Entries of one child. Mounted at /api/children/:childId/entries by the children
 * router, which 404s unknown children and sets `res.locals.childId`. Every route here
 * only ever touches that child's entries.
 */
export function entriesRouter(db: Db): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    const rows = db
      .prepare(
        "SELECT * FROM entries WHERE child_id = ? ORDER BY occurred_at_sort DESC, id DESC"
      )
      .all(res.locals.childId) as EntryRow[];
    res.json(rows.map(toEntry));
  });

  router.post("/", (req, res) => {
    const { type, occurredAt, createdBy, data } = req.body ?? {};

    if (!ENTRY_TYPES.includes(type)) {
      res.status(400).json({ error: "Invalid or missing type" });
      return;
    }
    if (!isValidOccurredAt(occurredAt)) {
      res
        .status(400)
        .json({ error: "occurredAt must match dd/mm/yyyy - HH:MM and be a real date" });
      return;
    }
    if (typeof data !== "object" || data === null) {
      res.status(400).json({ error: "data must be an object" });
      return;
    }

    const createdAt = new Date().toISOString();
    const result = db
      .prepare(
        "INSERT INTO entries (child_id, type, occurred_at, occurred_at_sort, created_by, created_at, data) VALUES (?, ?, ?, ?, ?, ?, ?)"
      )
      .run(
        res.locals.childId,
        type,
        occurredAt,
        toSortKey(occurredAt),
        typeof createdBy === "string" && createdBy.trim() ? createdBy.trim() : null,
        createdAt,
        JSON.stringify(data)
      );

    const row = db
      .prepare("SELECT * FROM entries WHERE id = ?")
      .get(result.lastInsertRowid) as EntryRow;
    res.status(201).json(toEntry(row));
  });

  router.put("/:id", (req, res) => {
    const id = Number(req.params.id);
    const existing = db
      .prepare("SELECT * FROM entries WHERE id = ? AND child_id = ?")
      .get(id, res.locals.childId) as EntryRow | undefined;
    if (!existing) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const { occurredAt, createdBy, data } = req.body ?? {};

    if (!isValidOccurredAt(occurredAt)) {
      res
        .status(400)
        .json({ error: "occurredAt must match dd/mm/yyyy - HH:MM and be a real date" });
      return;
    }
    if (typeof data !== "object" || data === null) {
      res.status(400).json({ error: "data must be an object" });
      return;
    }

    db.prepare(
      "UPDATE entries SET occurred_at = ?, occurred_at_sort = ?, created_by = ?, data = ? WHERE id = ?"
    ).run(
      occurredAt,
      toSortKey(occurredAt),
      typeof createdBy === "string" && createdBy.trim() ? createdBy.trim() : null,
      JSON.stringify(data),
      id
    );

    const row = db.prepare("SELECT * FROM entries WHERE id = ?").get(id) as EntryRow;
    res.json(toEntry(row));
  });

  router.delete("/:id", (req, res) => {
    const id = Number(req.params.id);
    const result = db
      .prepare("DELETE FROM entries WHERE id = ? AND child_id = ?")
      .run(id, res.locals.childId);
    if (result.changes === 0) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.status(204).send();
  });

  return router;
}
