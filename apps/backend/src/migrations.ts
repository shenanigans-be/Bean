import type { Db } from "./db.js";

export interface Migration {
  /** Unique and sortable; applied in this order and recorded by name. */
  name: string;
  sql: string;
}

/**
 * Every schema change, in order. Never edit a migration that has run anywhere that
 * matters; add a new one instead. (While nothing matters yet, editing 001 is fine.)
 */
export const MIGRATIONS: Migration[] = [
  {
    name: "001_initial",
    sql: `
      CREATE TABLE children (
        id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE entries (
        id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        child_id INTEGER NOT NULL REFERENCES children(id),
        type TEXT NOT NULL,
        -- Local time as entered, "dd/mm/yyyy - HH:MM", deliberately without a time
        -- zone (see docs/TECHNICAL.md). occurred_at_sort is "yyyy-mm-dd HH:MM".
        occurred_at TEXT NOT NULL,
        occurred_at_sort TEXT NOT NULL,
        created_by TEXT,
        created_at TIMESTAMPTZ NOT NULL,
        data JSONB NOT NULL
      );

      CREATE INDEX entries_child_sort ON entries (child_id, occurred_at_sort);

      CREATE TABLE settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        defaults JSONB NOT NULL
      );

      INSERT INTO settings (id, defaults)
      VALUES (1, '{"defaults": {}, "enabledCategories": {}}');
    `,
  },
];

/**
 * Applies every migration that hasn't run yet, each in its own transaction, and
 * records it in `schema_migrations`. Safe to call on every startup.
 */
export async function migrate(db: Db, migrations: Migration[] = MIGRATIONS): Promise<string[]> {
  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  const { rows } = await db.query<{ name: string }>("SELECT name FROM schema_migrations");
  const applied = new Set(rows.map((r) => r.name));
  const newlyApplied: string[] = [];

  for (const migration of migrations) {
    if (applied.has(migration.name)) continue;

    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await client.query(migration.sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [migration.name]);
      await client.query("COMMIT");
      newlyApplied.push(migration.name);
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(`Migration ${migration.name} failed: ${(err as Error).message}`, {
        cause: err,
      });
    } finally {
      client.release();
    }
  }

  return newlyApplied;
}
