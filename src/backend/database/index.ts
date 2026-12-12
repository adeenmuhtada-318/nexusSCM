import "server-only";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { getEnv } from "@/lib/config/env";

export type Database = PostgresJsDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Anything that can run queries: the pooled db or an open transaction. */
export type DbOrTx = Database | Tx;

type Cache = { client?: ReturnType<typeof postgres>; db?: Database };
const globalCache = globalThis as unknown as { __nexusDb?: Cache };

const PRISMA_ONLY_PARAMS = ["pgbouncer", "connection_limit", "pool_timeout", "schema"] as const;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Normalises a PostgreSQL connection URL for `postgres-js`:
 * - Strips Prisma-only query params (`pgbouncer=true`, etc.) that `postgres-js` otherwise forwards
 *   as PostgreSQL GUC startup parameters (causing Supavisor/PgBouncer to reject the connection).
 * - Enables TLS (`ssl: "require"`) automatically for non-localhost hosts unless `sslmode` is explicitly set.
 */
export function buildPostgresConfig(rawUrl: string): {
  url: string;
  ssl?: "require" | "prefer" | false;
} {
  try {
    const parsed = new URL(rawUrl);
    for (const key of PRISMA_ONLY_PARAMS) {
      parsed.searchParams.delete(key);
    }
    const sslMode = parsed.searchParams.get("sslmode")?.toLowerCase();
    const isLocal = LOCAL_HOSTS.has(parsed.hostname.toLowerCase());
    if (sslMode === "disable") {
      return { url: parsed.toString(), ssl: false };
    }
    if (sslMode) {
      return { url: parsed.toString() };
    }
    return {
      url: parsed.toString(),
      ssl: isLocal ? false : "require",
    };
  } catch {
    return { url: rawUrl };
  }
}

/**
 * Single global pooled client (CLAUDE.md §4.4). Assumes a TRANSACTION-MODE pooler, therefore:
 *  - prepare:false (no server-side prepared statements across pooled connections)
 *  - no session state (we only use SET LOCAL inside transactions)
 *  - small `max` per serverless instance.
 * Cached on globalThis so Next dev HMR does not leak connections.
 */
export function getDb(): Database {
  const cache = (globalCache.__nexusDb ??= {});
  if (!cache.db) {
    const env = getEnv();
    const pgCfg = buildPostgresConfig(env.DATABASE_URL);
    cache.client = postgres(pgCfg.url, {
      max: env.DB_POOL_MAX,
      prepare: false,
      idle_timeout: 20,
      connect_timeout: 10,
      ...(pgCfg.ssl !== undefined ? { ssl: pgCfg.ssl } : {}),
      onnotice: () => undefined,
    });
    cache.db = drizzle(cache.client, { schema });
  }
  return cache.db;
}

/** Close the pool (tests / scripts). */
export async function closeDb(): Promise<void> {
  const cache = globalCache.__nexusDb;
  if (cache?.client) await cache.client.end({ timeout: 5 });
  delete globalCache.__nexusDb;
}

export { schema };
