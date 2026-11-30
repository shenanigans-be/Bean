import { Router } from "express";
import { ChildInput, type Child } from "@beansprout/shared";
import { CHILD_COLUMNS, type Db } from "../db.js";
import { entriesRouter } from "./entries.js";
import { parseId, sendNotFound, sendValidationError } from "../http.js";

async function findChild(db: Db, rawId: unknown): Promise<Child | undefined> {
  const id = parseId(rawId);
  if (id === null) return undefined;
  const { rows } = await db.query<Child>(
    `SELECT ${CHILD_COLUMNS} FROM children WHERE id = $1`,
    [id]
  );
  return rows[0];
}

export function childrenRouter(db: Db): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { rows } = await db.query<Child>(`SELECT ${CHILD_COLUMNS} FROM children ORDER BY id`);
    res.json(rows satisfies Child[]);
  });

  router.post("/", async (req, res) => {
    const input = ChildInput.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }

    const { rows } = await db.query<Child>(
      `INSERT INTO children (name, created_at) VALUES ($1, $2) RETURNING ${CHILD_COLUMNS}`,
      [input.data.name, new Date()]
    );
    res.status(201).json(rows[0] satisfies Child);
  });

  router.get("/:childId", async (req, res) => {
    const child = await findChild(db, req.params.childId);
    if (!child) {
      sendNotFound(res);
      return;
    }
    res.json(child satisfies Child);
  });

  router.put("/:childId", async (req, res) => {
    const child = await findChild(db, req.params.childId);
    if (!child) {
      sendNotFound(res);
      return;
    }

    const input = ChildInput.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }

    const { rows } = await db.query<Child>(
      `UPDATE children SET name = $1 WHERE id = $2 RETURNING ${CHILD_COLUMNS}`,
      [input.data.name, child.id]
    );
    res.json(rows[0] satisfies Child);
  });

  router.use(
    "/:childId/entries",
    async (req, res, next) => {
      const child = await findChild(db, req.params.childId);
      if (!child) {
        sendNotFound(res);
        return;
      }
      res.locals.childId = child.id;
      next();
    },
    entriesRouter(db)
  );

  return router;
}
