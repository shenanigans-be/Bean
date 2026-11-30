import { createDb } from "./db.js";
import { migrate } from "./migrations.js";
import { createApp } from "./app.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error(
    "DATABASE_URL is not set. For local development, start Postgres with " +
      "`docker compose up -d postgres` and run `npm run dev:backend`, which sets it."
  );
  process.exit(1);
}

const db = createDb(databaseUrl);
const applied = await migrate(db);
if (applied.length > 0) console.log(`applied migrations: ${applied.join(", ")}`);

const port = Number(process.env.PORT ?? 3001);
createApp(db).listen(port, () => {
  console.log(`bean backend listening on :${port}`);
});
