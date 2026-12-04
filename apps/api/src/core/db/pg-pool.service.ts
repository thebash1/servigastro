import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Pool } from "pg";
import { EnvConfigService } from "../config/env.service";

function isLocalDatabaseUrl(url: string): boolean {
  return (
    url.includes("localhost") ||
    url.includes("127.0.0.1") ||
    url.includes("::1")
  );
}

/**
 * PostgreSQL Connection Pool Service ready for Supabase / Cloud PostgreSQL.
 */
@Injectable()
export class PgPoolService implements OnModuleDestroy {
  private pool: Pool | null = null;

  constructor(private readonly env: EnvConfigService) {
    if (this.env.hasPostgresConfig()) {
      this.pool = new Pool({
        connectionString: this.env.databaseUrl,
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
        ssl: isLocalDatabaseUrl(this.env.databaseUrl)
          ? false
          : { rejectUnauthorized: false },
      });

      this.pool.on("error", (err) => {
        console.error(
          "[ServiGastro][PG Pool] Unexpected idle client error:",
          err.message
        );
      });
    }
  }

  getPool(): Pool | null {
    return this.pool;
  }

  async testConnection(): Promise<boolean> {
    if (!this.pool) return false;
    try {
      await this.pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
    }
  }
}
