import { NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import { cacheService } from "@/core/cache/redis-cache";
import { medusaAdapter } from "@/core/commerce/medusa-adapter";
import { hasSmtpConfig, hasSupabaseConfig } from "@/core/config/env";
import { testPgConnection } from "@/core/db/pg-pool";

export async function GET() {
  const [pgConnected, redisConnected] = await Promise.all([
    testPgConnection().catch(() => false),
    cacheService.ping().catch(() => false),
  ]);

  const db = dbStore.read();

  return NextResponse.json({
    status: "ok",
    service: "ServiGastro SaaS Monolith",
    company: "JKA Devs S.A.S.",
    timestamp: new Date().toISOString(),
    infrastructure: {
      persistenceMode: dbStore.getPersistenceMode(),
      postgresqlConnected: pgConnected,
      supabaseConfigured: hasSupabaseConfig(),
      redisMode: cacheService.mode,
      redisConnected,
      medusa: medusaAdapter.getStatus(),
      mailMode: hasSmtpConfig() ? "smtp" : "local_outbox",
    },
    counts: {
      tenants: db.tenants.length,
      products: db.products.length,
      orders: db.orders.length,
    },
  });
}
