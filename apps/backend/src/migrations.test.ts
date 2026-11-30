import { afterEach, describe, expect, it } from "vitest";
import { MIGRATIONS, migrate } from "./migrations.js";
import { createTestDb, type TestDb } from "./testing/db.js";

let testDb: TestDb | undefined;

afterEach(async () => {
  await testDb?.close();
  testDb = undefined;
});

async function tableNames(db: TestDb): Promise<string[]> {
  const { rows } = await db.db.query<{ table_name: string }>(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = $1 ORDER BY table_name",
    [db.schema]
  );
  return rows.map((r) => r.table_name);
}

describe("migrate", () => {
  it("applies every migration to an empty database and records them", async () => {
    testDb = await createTestDb({ migrated: false });

    const applied = await migrate(testDb.db);

    expect(applied).toEqual(MIGRATIONS.map((m) => m.name));
    expect(await tableNames(testDb)).toEqual([
      "children",
      "entries",
      "schema_migrations",
      "settings",
    ]);
    const { rows } = await testDb.db.query("SELECT name FROM schema_migrations ORDER BY name");
    expect(rows.map((r) => r.name)).toEqual(MIGRATIONS.map((m) => m.name));
  });

  it("does nothing when run again", async () => {
    testDb = await createTestDb({ migrated: false });
    await migrate(testDb.db);

    const appliedAgain = await migrate(testDb.db);

    expect(appliedAgain).toEqual([]);
  });

  it("only applies migrations that haven't run yet, in order", async () => {
    testDb = await createTestDb({ migrated: false });
    await migrate(testDb.db, [{ name: "a", sql: "CREATE TABLE a (id INTEGER)" }]);

    const applied = await migrate(testDb.db, [
      { name: "a", sql: "CREATE TABLE a (id INTEGER)" },
      { name: "b", sql: "CREATE TABLE b (id INTEGER)" },
      { name: "c", sql: "CREATE TABLE c (a_id INTEGER)" },
    ]);

    expect(applied).toEqual(["b", "c"]);
    expect(await tableNames(testDb)).toEqual(["a", "b", "c", "schema_migrations"]);
  });

  it("rolls back a failing migration completely and stops there", async () => {
    testDb = await createTestDb({ migrated: false });

    await expect(
      migrate(testDb.db, [
        { name: "good", sql: "CREATE TABLE good (id INTEGER)" },
        { name: "bad", sql: "CREATE TABLE half (id INTEGER); SELECT * FROM missing_table" },
        { name: "never", sql: "CREATE TABLE never (id INTEGER)" },
      ])
    ).rejects.toThrow(/Migration bad failed/);

    expect(await tableNames(testDb)).toEqual(["good", "schema_migrations"]);
    const { rows } = await testDb.db.query("SELECT name FROM schema_migrations");
    expect(rows.map((r) => r.name)).toEqual(["good"]);
  });
});

describe("initial schema", () => {
  it("starts with the single settings row", async () => {
    testDb = await createTestDb();
    const { rows } = await testDb.db.query("SELECT * FROM settings");
    expect(rows).toEqual([{ id: 1, defaults: { defaults: {}, enabledCategories: {} } }]);
  });

  it("only allows one settings row", async () => {
    testDb = await createTestDb();
    await expect(
      testDb.db.query("INSERT INTO settings (id, defaults) VALUES (2, '{}')")
    ).rejects.toThrow();
  });

  it("doesn't allow entries for a child that doesn't exist", async () => {
    testDb = await createTestDb();
    await expect(
      testDb.db.query(
        `INSERT INTO entries (child_id, type, occurred_at, occurred_at_sort, created_by, created_at, data)
         VALUES (999, 'diaper', '05/01/2026 - 09:30', '2026-01-05 09:30', NULL, now(), '{}')`
      )
    ).rejects.toThrow(/foreign key/);
  });
});
