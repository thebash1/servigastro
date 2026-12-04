import { Injectable, OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";
import { EnvConfigService } from "../config/env.service";

export interface CacheStrategy {
  readonly mode: "redis" | "memory_fallback";
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;
  del(key: string): Promise<void>;
  invalidatePrefix(prefix: string): Promise<void>;
  ping(): Promise<boolean>;
}

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

class MemoryCacheStrategy implements CacheStrategy {
  readonly mode = "memory_fallback" as const;
  private store = new Map<string, MemoryEntry>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return JSON.parse(entry.value) as T;
  }

  async set<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
    this.store.set(key, {
      value: JSON.stringify(value),
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async del(key: string): Promise<void> {
    this.store.delete(key);
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  async ping(): Promise<boolean> {
    return true;
  }
}

/**
 * Strategy + Proxy Pattern for Redis caching.
 * Uses real Redis (ioredis) when REDIS_URL is configured, and gracefully falls back
 * to an in-memory TTL cache when Redis is unavailable.
 */
@Injectable()
export class CacheService implements CacheStrategy, OnModuleDestroy {
  private client: Redis | null = null;
  private fallback = new MemoryCacheStrategy();
  private redisHealthy = false;

  constructor(private readonly env: EnvConfigService) {
    if (this.env.hasRedisConfig()) {
      try {
        this.client = new Redis(this.env.redisUrl, {
          maxRetriesPerRequest: 1,
          connectTimeout: 2000,
          lazyConnect: true,
        });
        this.client.on("ready", () => {
          this.redisHealthy = true;
        });
        this.client.on("error", () => {
          this.redisHealthy = false;
        });
      } catch {
        this.client = null;
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }

  get mode(): "redis" | "memory_fallback" {
    return this.client && this.redisHealthy ? "redis" : "memory_fallback";
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.client && this.redisHealthy) {
      try {
        const raw = await this.client.get(key);
        return raw ? (JSON.parse(raw) as T) : null;
      } catch {
        this.redisHealthy = false;
      }
    }
    return this.fallback.get<T>(key);
  }

  async set<T>(key: string, value: T, ttlSeconds = 60): Promise<void> {
    await this.fallback.set(key, value, ttlSeconds);
    if (this.client && this.redisHealthy) {
      try {
        await this.client.set(key, JSON.stringify(value), "EX", ttlSeconds);
      } catch {
        this.redisHealthy = false;
      }
    }
  }

  async del(key: string): Promise<void> {
    await this.fallback.del(key);
    if (this.client && this.redisHealthy) {
      try {
        await this.client.del(key);
      } catch {
        this.redisHealthy = false;
      }
    }
  }

  async invalidatePrefix(prefix: string): Promise<void> {
    await this.fallback.invalidatePrefix(prefix);
    if (this.client && this.redisHealthy) {
      try {
        const keys = await this.client.keys(`${prefix}*`);
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } catch {
        this.redisHealthy = false;
      }
    }
  }

  async ping(): Promise<boolean> {
    if (!this.client) return false;
    try {
      if (this.client.status === "wait") {
        await this.client.connect();
      }
      const res = await this.client.ping();
      this.redisHealthy = res === "PONG";
      return this.redisHealthy;
    } catch {
      this.redisHealthy = false;
      return false;
    }
  }

  async remember<T>(
    key: string,
    ttlSeconds: number,
    loader: () => Promise<T>
  ): Promise<{ data: T; hit: boolean; mode: "redis" | "memory_fallback" }> {
    const existing = await this.get<T>(key);
    if (existing !== null) {
      return { data: existing, hit: true, mode: this.mode };
    }
    const fresh = await loader();
    await this.set(key, fresh, ttlSeconds);
    return { data: fresh, hit: false, mode: this.mode };
  }
}
