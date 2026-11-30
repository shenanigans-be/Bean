import pg from "pg";

export type Db = pg.Pool;

/** Creates a connection pool. Call `migrate(db)` before serving requests. */
export function createDb(connectionString: string, options: pg.PoolConfig = {}): Db {
  return new pg.Pool({ connectionString, ...options });
}
