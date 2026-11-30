/**
 * Checks that the database schema (as built by the migrations) and the shared zod
 * schemas agree, so a row can go straight from Postgres to the API without ever being
 * converted. If a migration adds, drops, renames or retypes a column without the
 * shared types following (or the other way round), this fails.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { z } from "zod";
import { Child, Entry, Settings } from "@beansprout/shared";
import { CHILD_COLUMNS, ENTRY_COLUMNS } from "./db.js";
import { createTestDb, type TestDb } from "./testing/db.js";

let testDb: TestDb;

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  await testDb.close();
});

type Kind = "number" | "string" | "boolean" | "object";

/** What each Postgres type comes back as from node-postgres (see createDb). */
const PG_TYPE_KINDS: Record<number, Kind> = {
  23: "number", // int4
  25: "string", // text
  1184: "string", // timestamptz, parsed to an ISO string
  3802: "object", // jsonb
};

/** The JS kind a zod schema produces, and whether it allows null. */
function zodKind(schema: z.ZodType): { kind: Kind | "unknown"; nullable: boolean } {
  const def = schema._zod.def as { type: string; innerType?: z.ZodType; values?: unknown[] };
  switch (def.type) {
    case "nullable":
      return { kind: zodKind(def.innerType!).kind, nullable: true };
    case "number":
    case "int":
      return { kind: "number", nullable: false };
    case "string":
    case "enum":
      return { kind: "string", nullable: false };
    case "literal":
      return { kind: typeof def.values![0] as Kind, nullable: false };
    case "boolean":
      return { kind: "boolean", nullable: false };
    case "object":
    case "record":
      return { kind: "object", nullable: false };
    default:
      return { kind: "unknown", nullable: false };
  }
}

interface ReturnedColumn {
  /** Name in the query result (the API field name). */
  field: string;
  /** Underlying table column. */
  column: string;
  kind: Kind | "unknown";
  nullable: boolean;
}

/** Runs `SELECT <columns> FROM <table>` and describes every column it returns. */
async function describeQuery(table: string, columns: string): Promise<ReturnedColumn[]> {
  const result = await testDb.db.query(`SELECT ${columns} FROM ${table} LIMIT 0`);
  return Promise.all(
    result.fields.map(async (f) => {
      const { rows } = await testDb.db.query<{ attname: string; attnotnull: boolean }>(
        "SELECT attname, attnotnull FROM pg_attribute WHERE attrelid = $1 AND attnum = $2",
        [f.tableID, f.columnID]
      );
      return {
        field: f.name,
        column: rows[0]?.attname ?? "(not a table column)",
        kind: PG_TYPE_KINDS[f.dataTypeID] ?? "unknown",
        nullable: rows[0] ? !rows[0].attnotnull : true,
      };
    })
  );
}

async function tableColumns(table: string): Promise<string[]> {
  const { rows } = await testDb.db.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = $1 AND table_name = $2 ORDER BY column_name`,
    [testDb.schema, table]
  );
  return rows.map((r) => r.column_name);
}

const MAPPED_TABLES = [
  {
    table: "children",
    columns: CHILD_COLUMNS,
    schemas: [Child],
    /** Columns that exist for the backend only and are deliberately not in the type. */
    internalColumns: [] as string[],
  },
  {
    table: "entries",
    columns: ENTRY_COLUMNS,
    // Every variant of the discriminated union has to match.
    schemas: Entry.options,
    internalColumns: ["occurred_at_sort"],
  },
];

describe.each(MAPPED_TABLES)("$table ↔ shared types", ({ table, columns, schemas, internalColumns }) => {
  it("returns exactly the schema's fields, with matching types and nullability", async () => {
    const returned = await describeQuery(table, columns);

    for (const schema of schemas) {
      const shape = (schema as z.ZodObject).shape as Record<string, z.ZodType>;
      expect(returned.map((c) => c.field).sort()).toEqual(Object.keys(shape).sort());

      for (const col of returned) {
        expect(col.column, `${col.field} should come straight from a column of ${table}`).not.toBe(
          "(not a table column)"
        );
        const expected = zodKind(shape[col.field]);
        expect(
          { field: col.field, kind: col.kind, nullable: col.nullable },
          `${table}.${col.column} vs ${col.field} in the shared type`
        ).toEqual({ field: col.field, kind: expected.kind, nullable: expected.nullable });
      }
    }
  });

  it("exposes every column, except ones explicitly marked internal", async () => {
    const returned = await describeQuery(table, columns);
    const exposed = returned.map((c) => c.column);
    expect([...exposed, ...internalColumns].sort()).toEqual(await tableColumns(table));
  });
});

describe("settings ↔ shared Settings type", () => {
  it("stores Settings as a non-null jsonb object", async () => {
    const [col] = await describeQuery("settings", "defaults AS settings");
    expect(col).toMatchObject({ kind: "object", nullable: false });
    expect(zodKind(Settings).kind).toBe("object");
  });

  it("starts with a row that is valid Settings", async () => {
    const { rows } = await testDb.db.query("SELECT defaults AS settings FROM settings");
    expect(rows).toHaveLength(1);
    expect(Settings.safeParse(rows[0].settings).success).toBe(true);
  });
});
