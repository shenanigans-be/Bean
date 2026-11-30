import { Router } from "express";
import type { Db } from "../db.js";
import { entriesRouter } from "./entries.js";
import {
  CHILD_NAME_MAX_LENGTH,
  parseChildName,
  toChild,
  type ChildRow,
} from "../types.js";

const INVALID_NAME_ERROR = `name must be a non-empty string of at most ${CHILD_NAME_MAX_LENGTH} characters`;

/** Looks up a child by the raw `:childId` route param. */
function findChild(db: Db, rawId: string): ChildRow | undefined {
  return db.prepare("SELECT * FROM children WHERE id = ?").get(Number(rawId)) as
    | ChildRow
    | undefined;
}

export function childrenRouter(db: Db): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    const rows = db.prepare("SELECT * FROM children ORDER BY id").all() as ChildRow[];
    res.json(rows.map(toChild));
  });

  router.post("/", (req, res) => {
    const name = parseChildName(req.body?.name);
    if (name === null) {
      res.status(400).json({ error: INVALID_NAME_ERROR });
      return;
    }

    const result = db
      .prepare("INSERT INTO children (name, created_at) VALUES (?, ?)")
      .run(name, new Date().toISOString());
    const row = db
      .prepare("SELECT * FROM children WHERE id = ?")
      .get(result.lastInsertRowid) as ChildRow;
    res.status(201).json(toChild(row));
  });

  router.get("/:childId", (req, res) => {
    const child = findChild(db, req.params.childId);
    if (!child) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json(toChild(child));
  });

  router.put("/:childId", (req, res) => {
    const child = findChild(db, req.params.childId);
    if (!child) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const name = parseChildName(req.body?.name);
    if (name === null) {
      res.status(400).json({ error: INVALID_NAME_ERROR });
      return;
    }

    db.prepare("UPDATE children SET name = ? WHERE id = ?").run(name, child.id);
    res.json(toChild({ ...child, name }));
  });

  router.use(
    "/:childId/entries",
    (req, res, next) => {
      const child = findChild(db, String(req.params.childId));
      if (!child) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      res.locals.childId = child.id;
      next();
    },
    entriesRouter(db)
  );

  return router;
}
