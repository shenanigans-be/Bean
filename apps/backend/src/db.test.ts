import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { openDb } from "./db.js";

const tempDirs: string[] = [];

function tempDbPath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "beansprout-db-test-"));
  tempDirs.push(dir);
  return path.join(dir, "test.db");
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("openDb", () => {
  it("creates the schema and the single settings row", () => {
    const db = openDb(":memory:");

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all();
    expect(tables).toEqual([{ name: "children" }, { name: "entries" }, { name: "settings" }]);

    const settings = db.prepare("SELECT * FROM settings").all();
    expect(settings).toEqual([
      { id: 1, defaults: JSON.stringify({ defaults: {}, enabledCategories: {} }) },
    ]);
    db.close();
  });

  it("keeps existing data when reopening the same file", () => {
    const file = tempDbPath();

    const first = openDb(file);
    first.prepare("INSERT INTO children (id, name, created_at) VALUES (1, 'Robin', '2026-01-05T09:00:00.000Z')").run();
    first
      .prepare(
        "INSERT INTO entries (child_id, type, occurred_at, occurred_at_sort, created_by, created_at, data) VALUES (?, ?, ?, ?, ?, ?, ?)"
      )
      .run(1, "diaper", "05/01/2026 - 09:30", "2026-01-05 09:30", null, "2026-01-05T09:31:00.000Z", "{}");
    first.prepare("UPDATE settings SET defaults = ? WHERE id = 1").run('{"saved":true}');
    first.close();

    const second = openDb(file);
    expect(second.prepare("SELECT COUNT(*) AS n FROM children").get()).toEqual({ n: 1 });
    expect(second.prepare("SELECT COUNT(*) AS n FROM entries").get()).toEqual({ n: 1 });
    expect(second.prepare("SELECT * FROM settings").all()).toEqual([
      { id: 1, defaults: '{"saved":true}' },
    ]);
    second.close();
  });

  it("doesn't allow entries for a child that doesn't exist", () => {
    const db = openDb(":memory:");
    expect(() =>
      db
        .prepare(
          "INSERT INTO entries (child_id, type, occurred_at, occurred_at_sort, created_by, created_at, data) VALUES (?, ?, ?, ?, ?, ?, ?)"
        )
        .run(999, "diaper", "05/01/2026 - 09:30", "2026-01-05 09:30", null, "2026-01-05T09:31:00.000Z", "{}")
    ).toThrow(/FOREIGN KEY/);
    db.close();
  });

  it("only allows one settings row", () => {
    const db = openDb(":memory:");
    expect(() =>
      db.prepare("INSERT INTO settings (id, defaults) VALUES (2, '{}')").run()
    ).toThrow();
    db.close();
  });
});
