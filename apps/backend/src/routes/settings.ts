import { Router } from "express";
import type { Db } from "../db.js";

export function settingsRouter(db: Db): Router {
  const router = Router();

  router.get("/", async (_req, res) => {
    const { rows } = await db.query<{ defaults: unknown }>(
      "SELECT defaults FROM settings WHERE id = 1"
    );
    res.json(rows[0].defaults);
  });

  router.put("/", async (req, res) => {
    const defaults = req.body ?? {};
    if (typeof defaults !== "object") {
      res.status(400).json({ error: "Body must be an object" });
      return;
    }
    await db.query("UPDATE settings SET defaults = $1 WHERE id = 1", [
      JSON.stringify(defaults),
    ]);
    res.json(defaults);
  });

  return router;
}
