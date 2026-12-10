import { Router } from "express";
import { NewEntry, entryUpdate, type Entry } from "@beansprout/shared";
import type { Infrastructure } from "../infra/types.js";
import { parseId, sendNotFound, sendValidationError } from "../http.js";

/**
 * Entries of one child. Mounted at /api/children/:childId/entries by the children
 * router, which 404s unknown children and sets `res.locals.childId`. Every route here
 * only ever touches that child's entries.
 */
export function entriesRouter(infra: Infrastructure): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const entries = await infra.entries.getAllByChildId(res.locals.childId);
    res.json(entries satisfies Entry[]);
  });

  router.post("/", async (req, res) => {
    const input = NewEntry.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }

    const { type, occurredAt, createdBy, data } = input.data;
    const entry = await infra.entries.create({
      type,
      childId: res.locals.childId,
      occurredAt,
      createdBy,
      createdAt: new Date().toISOString(),
      data,
    });
    res.status(201).json(entry satisfies Entry);
  });

  router.put("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) {
      sendNotFound(res);
      return;
    }

    const existing = await infra.entries.getById(id);
    if (!existing || existing.childId !== res.locals.childId) {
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
    const entry = await infra.entries.update(id, {
      occurredAt,
      createdBy,
      data,
    });
    res.json(entry satisfies Entry);
  });

  router.delete("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) {
      sendNotFound(res);
      return;
    }

    const existing = await infra.entries.getById(id);
    if (!existing || existing.childId !== res.locals.childId) {
      sendNotFound(res);
      return;
    }

    await infra.entries.delete(id);
    res.status(204).send();
  });

  return router;
}
