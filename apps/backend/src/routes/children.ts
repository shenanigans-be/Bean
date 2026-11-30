import { Router } from "express";
import type { Db } from "../db.js";
import { entriesRouter } from "./entries.js";
import {
  CHILD_NAME_MAX_LENGTH,
  parseChildName,
  parseId,
  toChild,
  type ChildRow,
} from "../types.js";

const INVALID_NAME_ERROR = `name must be a non-empty string of at most ${CHILD_NAME_MAX_LENGTH} characters`;

async function findChild(db: Db, rawId: unknown): Promise<ChildRow | undefined> {
  const id = parseId(rawId);
  if (id === null) return undefined;
  const { rows } = await db.query<ChildRow>("SELECT * FROM children WHERE id = $1", [id]);
  return rows[0];
}

export function childrenRouter(db: Db): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { rows } = await db.query<ChildRow>("SELECT * FROM children ORDER BY id");
    res.json(rows.map(toChild));
  });

  router.post("/", async (req, res) => {
    const name = parseChildName(req.body?.name);
    if (name === null) {
      res.status(400).json({ error: INVALID_NAME_ERROR });
      return;
    }

    const { rows } = await db.query<ChildRow>(
      "INSERT INTO children (name, created_at) VALUES ($1, $2) RETURNING *",
      [name, new Date()]
    );
    res.status(201).json(toChild(rows[0]));
  });

  router.get("/:childId", async (req, res) => {
    const child = await findChild(db, req.params.childId);
    if (!child) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    res.json(toChild(child));
  });

  router.put("/:childId", async (req, res) => {
    const child = await findChild(db, req.params.childId);
    if (!child) {
      res.status(404).json({ error: "Not found" });
      return;
    }

    const name = parseChildName(req.body?.name);
    if (name === null) {
      res.status(400).json({ error: INVALID_NAME_ERROR });
      return;
    }

    const { rows } = await db.query<ChildRow>(
      "UPDATE children SET name = $1 WHERE id = $2 RETURNING *",
      [name, child.id]
    );
    res.json(toChild(rows[0]));
  });

  router.use(
    "/:childId/entries",
    async (req, res, next) => {
      const child = await findChild(db, req.params.childId);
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
