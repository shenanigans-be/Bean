import { Router } from "express";
import { Settings } from "@beansprout/shared";
import type { Db } from "../db.js";
import { sendValidationError } from "../http.js";

export function settingsRouter(db: Db): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { rows } = await db.query<{ settings: Settings }>(
      "SELECT defaults AS settings FROM settings WHERE id = 1"
    );
    res.json(rows[0].settings satisfies Settings);
  });

  router.put("/", async (req, res) => {
    const input = Settings.safeParse(req.body);
    if (!input.success) {
      sendValidationError(res, input.error);
      return;
    }
    await db.query("UPDATE settings SET defaults = $1 WHERE id = 1", [
      JSON.stringify(input.data),
    ]);
    res.json(input.data satisfies Settings);
  });

  return router;
}
