import { Router } from "express";
import { NewEntry, entryUpdate, type Entry } from "@beansprout/shared";
import type { Infrastructure } from "../infra/types.js";
import { parseId, sendNotFound, sendValidationError } from "../http.js";
import {
  handleListEntries,
  handleCreateEntry,
  handleGetEntry,
  handleUpdateEntry,
  handleDeleteEntry,
} from "../commands/entries.js";
import { isNotFound, isAccessDenied } from "../errors/domain.js";

/**
 * Entries of one child. Mounted at /api/children/:childId/entries by the children
 * router, which 404s unknown children and sets `res.locals.childId`. Every route here
 * only ever touches that child's entries.
 */
export function entriesRouter(infra: Infrastructure): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const result = await handleListEntries(
      { childId: res.locals.childId },
      infra
    );
    
    if (isAccessDenied(result.error)) {
      res.status(403).json({ error: "access_denied" });
      return;
    }
    
    res.json(result.value);
  });

  router.post("/", async (req, res) => {
    const input = NewEntry.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }

    const { type, occurredAt, createdBy, data } = input.data;
    const result = await handleCreateEntry(
      {
        childId: res.locals.childId,
        entry: {
          type,
          childId: res.locals.childId,
          occurredAt,
          createdBy,
          createdAt: new Date().toISOString(),
          data,
        },
      },
      infra
    );
    
    if (isAccessDenied(result.error)) {
      res.status(403).json({ error: "access_denied" });
      return;
    }
    
    res.status(201).json(result.value);
  });

  router.put("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) {
      sendNotFound(res);
      return;
    }

    // Fetch the entry to get its type for validation
    const existing = await infra.entries.getById(id);
    if (!existing || existing.childId !== res.locals.childId) {
      sendNotFound(res);
      return;
    }

    // Validate the update against the entry's existing type
    const updateSchema = entryUpdate(existing.type);
    const parseResult = updateSchema.safeParse(req.body);
    if (!parseResult.success) {
      sendValidationError(res, parseResult.error);
      return;
    }

    const { occurredAt, createdBy, data } = parseResult.data;
    const result = await handleUpdateEntry(
      {
        id,
        childId: res.locals.childId,
        updates: { occurredAt, createdBy, data },
      },
      infra
    );
    
    if (isNotFound(result.error)) {
      sendNotFound(res);
      return;
    }
    if (isAccessDenied(result.error)) {
      res.status(403).json({ error: "access_denied" });
      return;
    }
    
    res.json(result.value);
  });

  router.delete("/:id", async (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) {
      sendNotFound(res);
      return;
    }

    const result = await handleDeleteEntry(
      { id, childId: res.locals.childId },
      infra
    );
    
    if (isNotFound(result.error)) {
      sendNotFound(res);
      return;
    }
    if (isAccessDenied(result.error)) {
      res.status(403).json({ error: "access_denied" });
      return;
    }
    
    res.status(204).send();
  });

  return router;
}
