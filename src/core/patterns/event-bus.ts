import { getSingleton } from "./singleton";

export type DomainEventName =
  | "ORDER_CREATED"
  | "ORDER_STATUS_CHANGED"
  | "ORDER_PAID"
  | "INVOICE_GENERATED"
  | "PRODUCT_UPDATED"
  | "EXPENSE_RECORDED"
  | "PLAN_CHANGED"
  | "SUPER_ADMIN_TRANSFERRED";

export interface DomainEvent<T = Record<string, unknown>> {
  name: DomainEventName;
  tenantId: string;
  payload: T;
  timestamp: string;
}

type EventHandler<T = Record<string, unknown>> = (
  event: DomainEvent<T>
) => void | Promise<void>;

/**
 * Observer Pattern: Decoupled in-process Domain Event Bus.
 * Allows order creation, payment, and admin mutations to trigger
 * side effects (cache invalidation, audit logging, email notifications)
 * without tight coupling between features.
 */
class DomainEventBus {
  private listeners = new Map<DomainEventName, Set<EventHandler>>();

  subscribe<T = Record<string, unknown>>(
    eventName: DomainEventName,
    handler: EventHandler<T>
  ): () => void {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    const set = this.listeners.get(eventName)!;
    set.add(handler as EventHandler);
    return () => set.delete(handler as EventHandler);
  }

  async publish<T = Record<string, unknown>>(
    name: DomainEventName,
    tenantId: string,
    payload: T
  ): Promise<void> {
    const event: DomainEvent<T> = {
      name,
      tenantId,
      payload,
      timestamp: new Date().toISOString(),
    };
    const handlers = this.listeners.get(name);
    if (!handlers || handlers.size === 0) return;

    await Promise.allSettled(
      Array.from(handlers).map((fn) => Promise.resolve(fn(event as DomainEvent)))
    );
  }
}

export const domainEventBus = getSingleton("domainEventBus", () => new DomainEventBus());
