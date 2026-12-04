/**
 * Singleton Pattern helper safe for Next.js Hot Module Replacement (HMR).
 * Ensures only one instance of infrastructure clients (Redis, PG Pool, EventBus, Store)
 * lives across module reloads in development and production.
 */
export function getSingleton<T>(key: string, factory: () => T): T {
  const globalStore = globalThis as unknown as Record<string, unknown>;
  const symbolKey = `__servigastro_singleton_${key}`;
  if (!globalStore[symbolKey]) {
    globalStore[symbolKey] = factory();
  }
  return globalStore[symbolKey] as T;
}
