import { Controller, Get } from "@nestjs/common";
import { COMMERCIAL_LICENSE } from "@servigastro/shared";
import { EnvConfigService } from "../../core/config/env.service";
import { StoreService } from "../../core/db/store.service";
import { PgPoolService } from "../../core/db/pg-pool.service";
import { CacheService } from "../../core/cache/cache.service";

@Controller("health")
export class HealthController {
  constructor(
    private readonly env: EnvConfigService,
    private readonly store: StoreService,
    private readonly pgPool: PgPoolService,
    private readonly cache: CacheService
  ) {}

  @Get()
  async check() {
    const [pgConnected, redisConnected] = await Promise.all([
      this.pgPool.testConnection().catch(() => false),
      this.cache.ping().catch(() => false),
    ]);

    const db = this.store.read();

    return {
      status: "ok",
      service: "ServiGastro Decoupled API (NestJS + Express)",
      company: this.env.companyName,
      licenseModel: COMMERCIAL_LICENSE.billingType,
      oneTimePriceUsd: COMMERCIAL_LICENSE.oneTimePriceUsd,
      timestamp: new Date().toISOString(),
      infrastructure: {
        engine: "nestjs-express",
        persistenceMode: this.store.getPersistenceMode(),
        postgresqlConnected: pgConnected,
        supabaseConfigured: this.env.hasSupabaseConfig(),
        redisMode: this.cache.mode,
        redisConnected,
        mailMode: this.env.hasSmtpConfig() ? "smtp" : "local_outbox",
        realtime: "socket.io",
      },
      counts: {
        tenants: db.tenants.length,
        products: db.products.length,
        orders: db.orders.length,
      },
    };
  }
}
