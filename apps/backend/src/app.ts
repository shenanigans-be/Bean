import express from "express";
import cors from "cors";
import type { Db } from "./db.js";
import { createInfrastructure } from "./infra/index.js";
import { childrenRouter } from "./routes/children.js";
import { settingsRouter } from "./routes/settings.js";

/** Builds the Express app around a database, without listening (so tests can use it). */
export function createApp(db: Db) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const infra = createInfrastructure(db);
  app.use("/api/children", childrenRouter(infra));
  app.use("/api/settings", settingsRouter(infra));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  return app;
}
