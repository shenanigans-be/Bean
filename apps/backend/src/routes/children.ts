import { Router } from "express";
import { ChildInput, type Child } from "@beansprout/shared";
import { type Infrastructure } from "../infra/types";
import { entriesRouter } from "./entries.js";
import { parseId, sendNotFound, sendValidationError } from "../http.js";
import { handleListChildren } from "../commands/listChildren.js";
import { handleGetChild, handleCreateChild, handleUpdateChild, handleDeleteChild } from "../commands/child.js";
import { isNotFound, isAccessDenied } from "../errors/domain.js";

/**
 * Children router using the command pattern.
 * Routes are thin: validate HTTP request, call command, map domain errors to HTTP responses.
 */
export function childrenRouter(infra: Infrastructure): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const children = await handleListChildren(infra);
    res.json(children);
  });

  router.post("/", async (req, res) => {
    const input = ChildInput.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }

    const result = await handleCreateChild({ name: input.data.name }, infra);
    
    if (isAccessDenied(result.error)) {
      res.status(403).json({ error: "access_denied" });
      return;
    }
    
    res.status(201).json(result.value);
  });

  router.get("/:childId", async (req, res) => {
    const id = parseId(req.params.childId);
    if (id === null) {
      sendNotFound(res);
      return;
    }

    const result = await handleGetChild({ id }, infra);
    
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

  router.put("/:childId", async (req, res) => {
    const id = parseId(req.params.childId);
    if (id === null) {
      sendNotFound(res);
      return;
    }

    const input = ChildInput.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }

    const result = await handleUpdateChild({ id, name: input.data.name }, infra);
    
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

  router.delete("/:childId", async (req, res) => {
    const id = parseId(req.params.childId);
    if (id === null) {
      sendNotFound(res);
      return;
    }

    const result = await handleDeleteChild({ id }, infra);
    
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

  router.use(
    "/:childId/entries",
    async (req, res, next) => {
      const id = parseId(req.params.childId);
      if (id === null) {
        sendNotFound(res);
        return;
      }

      const result = await handleGetChild({ id }, infra);
      
      if (isNotFound(result.error)) {
        sendNotFound(res);
        return;
      }
      if (isAccessDenied(result.error)) {
        res.status(403).json({ error: "access_denied" });
        return;
      }
      
      res.locals.childId = result.value.id;
      next();
    },
    entriesRouter(infra)
  );

  return router;
}
