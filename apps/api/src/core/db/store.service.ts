import { Injectable } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { AuditLog, DatabaseSnapshot } from "@servigastro/shared";
import { EnvConfigService } from "../config/env.service";
import { CacheService } from "../cache/cache.service";
import { createSeedDatabase } from "./seed-data";

export interface DomainEventPayload {
  tenantId: string;
  [key: string]: unknown;
}

/**
 * Repository Pattern + Singleton Provider.
 * Persists operational snapshots locally in `.data/servigastro-db.json` until
 * Supabase PostgreSQL persistence is switched on in the next phase.
 */
@Injectable()
export class StoreService {
  private readonly dataDir: string;
  private readonly dataFile: string;
  private snapshot: DatabaseSnapshot;

  constructor(
    private readonly env: EnvConfigService,
    private readonly cache: CacheService
  ) {
    // Store local `.data` at monorepo root if running from apps/api
    const cwd = process.cwd();
    const rootDir =
      path.basename(cwd) === "api" && path.basename(path.dirname(cwd)) === "apps"
        ? path.resolve(cwd, "../..")
        : cwd;
    this.dataDir = path.join(rootDir, ".data");
    this.dataFile = path.join(this.dataDir, "servigastro-db.json");
    this.snapshot = this.loadFromDisk();
  }

  getPersistenceMode(): "postgresql" | "supabase" | "local_json" {
    if (this.env.hasPostgresConfig()) return "postgresql";
    if (this.env.hasSupabaseConfig()) return "supabase";
    return "local_json";
  }

  private normalizeSnapshot(data: DatabaseSnapshot): DatabaseSnapshot {
    for (const tenant of data.tenants) {
      if (!tenant.licenseModel) {
        tenant.licenseModel = "one_time_license";
      }
    }
    return data;
  }

  private loadFromDisk(): DatabaseSnapshot {
    try {
      if (fs.existsSync(this.dataFile)) {
        const raw = fs.readFileSync(this.dataFile, "utf8");
        const parsed = JSON.parse(raw) as DatabaseSnapshot;
        if (parsed && Array.isArray(parsed.tenants) && parsed.tenants.length > 0) {
          return this.normalizeSnapshot(parsed);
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
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
      fs.writeFileSync(this.dataFile, JSON.stringify(data, null, 2), "utf8");
    } catch {
      // In read-only environments, keep state in memory
    }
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

  // Observer Pattern listeners via @nestjs/event-emitter
  @OnEvent("product.updated")
  async handleProductUpdated(ev: DomainEventPayload): Promise<void> {
    await this.cache.invalidatePrefix(`menu:${ev.tenantId}`);
  }

  @OnEvent("order.created")
  async handleOrderCreated(ev: DomainEventPayload): Promise<void> {
    await this.cache.invalidatePrefix(`analytics:${ev.tenantId}`);
  }

  @OnEvent("order.paid")
  async handleOrderPaid(ev: DomainEventPayload): Promise<void> {
    await this.cache.invalidatePrefix(`analytics:${ev.tenantId}`);
    await this.cache.invalidatePrefix(`menu:${ev.tenantId}`);
  }

  @OnEvent("expense.recorded")
  async handleExpenseRecorded(ev: DomainEventPayload): Promise<void> {
    await this.cache.invalidatePrefix(`analytics:${ev.tenantId}`);
  }
}
