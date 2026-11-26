import { getRequest } from "@tanstack/react-start/server";
import { env } from "cloudflare:workers";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

// Keyed by the current request, so each Worker request gets its own client and
// it is garbage-collected with the request.
const clients = new WeakMap<Request, Database>();

/**
 * The database client for the current request, through the `HYPERDRIVE`
 * binding (wrangler.jsonc). Hyperdrive keeps a warm connection pool next to
 * the database; locally, `localConnectionString` points at compose.yml's
 * Postgres. Workers can't reuse a socket opened by another request, so never
 * keep a client in module scope here. postgres.js connects lazily, so calling
 * this costs nothing until a query.
 */
export function getDb(): Database {
  const request = getRequest();
  let db = clients.get(request);
  if (!db) {
    db = drizzle(
      // Cloudflare's recommended Postgres.js settings for Hyperdrive.
      postgres(env.HYPERDRIVE.connectionString, {
        max: 5,
        fetch_types: false,
      }),
      { schema }
    );
    clients.set(request, db);
  }
  return db;
}
