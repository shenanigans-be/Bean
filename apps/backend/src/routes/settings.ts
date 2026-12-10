import { Router } from "express";
import { Settings } from "@beansprout/shared";
import type { Infrastructure } from "../infra/types.js";
import { sendValidationError } from "../http.js";

export function settingsRouter(infra: Infrastructure): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const settings = await infra.settings.get();
    if (!settings) {
      res.status(500).json({ error: "settings_not_found" });
      return;
    }
    res.json(settings satisfies Settings);
  });

  router.put("/", async (req, res) => {
    const input = Settings.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }
    const settings = await infra.settings.update(input.data);
    res.json(input.data satisfies Settings);
  });

  return router;
}
