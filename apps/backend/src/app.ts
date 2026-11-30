import express from "express";
import cors from "cors";
import type { Db } from "./db.js";
import { entriesRouter } from "./routes/entries.js";
import { settingsRouter } from "./routes/settings.js";

/** Builds the Express app around a database, without listening (so tests can use it). */
export function createApp(db: Db) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.use("/api/entries", entriesRouter(db));
  app.use("/api/settings", settingsRouter(db));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  return app;
}
