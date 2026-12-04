import { Pool } from "pg";
import { env, hasPostgresConfig } from "@/core/config/env";
import { getSingleton } from "@/core/patterns/singleton";

function isLocalDatabaseUrl(url: string): boolean {
  return (
    url.includes("localhost") ||
    url.includes("127.0.0.1") ||
    url.includes("::1")
  );
}

/**
 * Returns a shared PostgreSQL connection Pool via Singleton Pattern,
 * or `null` cleanly when `DATABASE_URL` is not configured.
 */
export function getPgPool(): Pool | null {
  if (!hasPostgresConfig()) {
    return null;
  }

  return getSingleton<Pool>("pgPool", () => {
    const pool = new Pool({
      connectionString: env.databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: isLocalDatabaseUrl(env.databaseUrl)
        ? false
        : { rejectUnauthorized: false },
    });

    pool.on("error", (err) => {
      console.error("[ServiGastro][PG Pool] Unexpected idle client error:", err.message);
    });

    return pool;
  });
}

/**
 * Executes a lightweight `SELECT 1` health check against the configured PostgreSQL pool.
 */
export async function testPgConnection(): Promise<boolean> {
  const pool = getPgPool();
  if (!pool) {
    return false;
  }

  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
