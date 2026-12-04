import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import { getSessionFromCookies } from "@/core/security/auth";
import { validateOrderTransition } from "@/features/orders/order-state";
import { domainEventBus } from "@/core/patterns/event-bus";
import type { OrderStatus } from "@/core/db/types";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const targetStatus = body.status as OrderStatus;

  if (!targetStatus) {
    return NextResponse.json({ error: "Estado destino requerido" }, { status: 400 });
  }

  const db = dbStore.read();
  const order = db.orders.find((o) => o.id === id && o.tenantId === session.tenantId);
  if (!order) {
    return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });
  }

  const validation = validateOrderTransition(order.status, targetStatus, session.role);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 403 });
  }

  const now = new Date().toISOString();
  const updated = dbStore.mutate((state) => {
    const target = state.orders.find((o) => o.id === id)!;
    target.status = targetStatus;
    target.updatedAt = now;
    if (targetStatus === "preparing" || targetStatus === "ready") {
      target.cookId = session.userId;
    }
    if (targetStatus === "delivered") {
      target.waiterId = session.userId;
    }
    target.statusHistory.push({
      status: targetStatus,
      at: now,
      byUserId: session.userId,
      byUserName: session.name,
    });
    return target;
  });

  dbStore.appendAudit({
    tenantId: session.tenantId,
    userId: session.userId,
    userName: session.name,
    action: "ORDER_STATUS_CHANGED",
    entity: "order",
    entityId: id,
    details: { from: order.status, to: targetStatus, turnNumber: order.turnNumber },
  });

  await domainEventBus.publish("ORDER_STATUS_CHANGED", session.tenantId, {
    orderId: id,
    status: targetStatus,
  });

  return NextResponse.json({ order: updated });
}
