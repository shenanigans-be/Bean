import { Router } from "express";
import { Settings } from "@beansprout/shared";
import type { Infrastructure } from "../infra/types.js";
import { sendValidationError } from "../http.js";
import { handleGetSettings, handleUpdateSettings } from "../commands/settings.js";
import { isNotFound } from "../errors/domain.js";

export function settingsRouter(infra: Infrastructure): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const result = await handleGetSettings(infra);
    
    if (isNotFound(result.error)) {
      res.status(500).json({ error: "settings_not_found" });
      return;
    }
    
    res.json(result.value satisfies Settings);
  });

  router.put("/", async (req, res) => {
    const input = Settings.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }
    
    const result = await handleUpdateSettings(
      { settings: input.data },
      infra
    );
    
    res.json(result.value satisfies Settings);
  });

  return router;
}
