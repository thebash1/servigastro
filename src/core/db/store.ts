import fs from "fs";
import path from "path";
import crypto from "crypto";
import { getSingleton } from "@/core/patterns/singleton";
import { domainEventBus } from "@/core/patterns/event-bus";
import { cacheService } from "@/core/cache/redis-cache";
import { hasPostgresConfig, hasSupabaseConfig } from "@/core/config/env";
import { createSeedDatabase } from "./seed-data";
import type { AuditLog, DatabaseSnapshot } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "servigastro-db.json");

/**
 * Repository Pattern + Singleton Store.
 * Provides atomic-like local JSON persistence out of the box when running without external DB,
 * while exposing connection metadata for PostgreSQL / Supabase deployment.
 */
class ServiGastroStore {
  private snapshot: DatabaseSnapshot;
  private listenersRegistered = false;

  constructor() {
    this.snapshot = this.loadFromDisk();
    this.registerDomainObservers();
  }

  getPersistenceMode(): "postgresql" | "supabase" | "local_json" {
    if (hasPostgresConfig()) return "postgresql";
    if (hasSupabaseConfig()) return "supabase";
    return "local_json";
  }

  private loadFromDisk(): DatabaseSnapshot {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, "utf8");
        const parsed = JSON.parse(raw) as DatabaseSnapshot;
        if (parsed && Array.isArray(parsed.tenants) && parsed.tenants.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
    const seed = createSeedDatabase();
    this.persistToDisk(seed);
    return seed;
  }

  private persistToDisk(data: DatabaseSnapshot): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
    } catch {
      // In read-only serverless environments, keep in memory
    }
  }

  private registerDomainObservers(): void {
    if (this.listenersRegistered) return;
    this.listenersRegistered = true;

    // Observer: Invalidate Redis/Memory caches whenever catalog, orders, or expenses mutate
    domainEventBus.subscribe("PRODUCT_UPDATED", async (ev) => {
      await cacheService.invalidatePrefix(`menu:${ev.tenantId}`);
    });
    domainEventBus.subscribe("ORDER_CREATED", async (ev) => {
      await cacheService.invalidatePrefix(`analytics:${ev.tenantId}`);
    });
    domainEventBus.subscribe("ORDER_PAID", async (ev) => {
      await cacheService.invalidatePrefix(`analytics:${ev.tenantId}`);
      await cacheService.invalidatePrefix(`menu:${ev.tenantId}`);
    });
    domainEventBus.subscribe("EXPENSE_RECORDED", async (ev) => {
      await cacheService.invalidatePrefix(`analytics:${ev.tenantId}`);
    });
    domainEventBus.subscribe("PLAN_CHANGED", async (ev) => {
      await cacheService.invalidatePrefix(`analytics:${ev.tenantId}`);
    });
  }

  read(): DatabaseSnapshot {
    return this.snapshot;
  }

  mutate<T>(updater: (db: DatabaseSnapshot) => T): T {
    const result = updater(this.snapshot);
    this.persistToDisk(this.snapshot);
    return result;
  }

  appendAudit(entry: Omit<AuditLog, "id" | "createdAt">): void {
    this.mutate((db) => {
      db.auditLogs.unshift({
        ...entry,
        id: `aud-${crypto.randomUUID().slice(0, 8)}`,
        createdAt: new Date().toISOString(),
      });
      if (db.auditLogs.length > 300) {
        db.auditLogs.length = 300;
      }
    });
  }

  generateId(prefix: string): string {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
}

export const dbStore = getSingleton("servigastroStore", () => new ServiGastroStore());
