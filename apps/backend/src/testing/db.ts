import { randomUUID } from "node:crypto";
import pg from "pg";
import { createDb, type Db } from "../db.js";
import { migrate } from "../migrations.js";

/**
 * Tests run against a real Postgres: the one from docker-compose.yml
 * (`docker compose up -d postgres`), or TEST_DATABASE_URL if set.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://beansprout:beansprout@localhost:5432/beansprout";

export interface TestDb {
  db: Db;
  schema: string;
  /** Closes the pool and drops the schema. */
  close(): Promise<void>;
}

async function withAdminClient<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: TEST_DATABASE_URL });
  try {
    await client.connect();
  } catch (err) {
    throw new Error(
      `Can't reach the test database at ${TEST_DATABASE_URL}. ` +
        "Start Postgres with `docker compose up -d postgres` (from the repo root).",
      { cause: err }
    );
  }
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/**
 * Creates an empty schema with a unique name, points a new pool at it and runs the
 * migrations (unless `migrated` is false). Every test gets its own schema, so tests
 * can run in parallel and never see each other's data or the dev data in `public`.
 */
export async function createTestDb({ migrated = true } = {}): Promise<TestDb> {
  const schema = `test_${randomUUID().replaceAll("-", "")}`;
  await withAdminClient((client) => client.query(`CREATE SCHEMA ${schema}`));

  const db = createDb(TEST_DATABASE_URL, { options: `-c search_path=${schema}` });
  if (migrated) await migrate(db);

  return {
    db,
    schema,
    async close() {
      await db.end();
      await withAdminClient((client) => client.query(`DROP SCHEMA ${schema} CASCADE`));
    },
  };
}
