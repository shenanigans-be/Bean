import path from "node:path";
import fs from "node:fs";
import { openDb } from "./db.js";
import { createApp } from "./app.js";

const dataDir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });

const db = openDb(path.join(dataDir, "bean.db"));

const port = Number(process.env.PORT ?? 3001);
createApp(db).listen(port, () => {
  console.log(`bean backend listening on :${port}`);
});
