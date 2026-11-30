import Database from "better-sqlite3";

export type Db = Database.Database;

/**
 * Opens (or creates) the SQLite database at `filename` and makes sure the schema and
 * the single settings row exist. Pass ":memory:" for a throwaway database (tests).
 */
export function openDb(filename: string): Db {
  const db = new Database(filename);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS children (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      child_id INTEGER NOT NULL REFERENCES children(id),
      type TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      occurred_at_sort TEXT NOT NULL,
      created_by TEXT,
      created_at TEXT NOT NULL,
      data TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_entries_child_sort ON entries(child_id, occurred_at_sort);

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      defaults TEXT NOT NULL
    );
  `);

  const existing = db.prepare("SELECT id FROM settings WHERE id = 1").get();
  if (!existing) {
    db.prepare("INSERT INTO settings (id, defaults) VALUES (1, ?)").run(
      JSON.stringify({ defaults: {}, enabledCategories: {} })
    );
  }

  return db;
}
