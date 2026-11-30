import { Router } from "express";
import type { Db } from "../db.js";

interface SettingsRow {
  id: number;
  defaults: string;
}

export function settingsRouter(db: Db): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    const row = db
      .prepare("SELECT * FROM settings WHERE id = 1")
      .get() as SettingsRow;
    res.json(JSON.parse(row.defaults));
  });

  router.put("/", (req, res) => {
    const defaults = req.body ?? {};
    if (typeof defaults !== "object") {
      res.status(400).json({ error: "Body must be an object" });
      return;
    }
    db.prepare("UPDATE settings SET defaults = ? WHERE id = 1").run(
      JSON.stringify(defaults)
    );
    res.json(defaults);
  });

  return router;
}
