import pg from "pg";

export type Db = pg.Pool;

/**
 * Timestamps come back as ISO 8601 strings ("2026-01-05T09:31:00.000Z"), the same
 * type the shared schemas and the API use, instead of node-postgres's default Date.
 */
const types: pg.CustomTypesConfig = {
  getTypeParser: ((oid: number, format?: "text" | "binary") =>
    oid === pg.types.builtins.TIMESTAMPTZ
      ? (value: string) => new Date(value).toISOString()
      : pg.types.getTypeParser(oid, format)) as pg.CustomTypesConfig["getTypeParser"],
};

/** Creates a connection pool. Call `migrate(db)` before serving requests. */
export function createDb(connectionString: string, options: pg.PoolConfig = {}): Db {
  return new pg.Pool({ connectionString, types, ...options });
}

/**
 * Column lists that make queries return rows in exactly the shared `Child` / `Entry`
 * shapes (camelCase, no extra columns), so nothing is ever mapped from one type to
 * another between the database and the API.
 */
export const CHILD_COLUMNS = `id, name, created_at AS "createdAt"`;
export const ENTRY_COLUMNS = `id, child_id AS "childId", type, occurred_at AS "occurredAt",
  created_by AS "createdBy", created_at AS "createdAt", data`;
