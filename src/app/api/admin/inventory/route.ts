import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import { getSessionFromCookies, hasRequiredRole } from "@/core/security/auth";
import { getPlanStrategy } from "@/features/subscriptions/plans";
import { domainEventBus } from "@/core/patterns/event-bus";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const db = dbStore.read();
  const tenant = db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];
  const plan = getPlanStrategy(tenant.planId);

  const products = db.products.filter((p) => p.tenantId === tenant.id);
  const lowStock = products.filter((p) => p.stockQuantity <= p.minStock);
  const movements = db.inventoryMovements
    .filter((m) => m.tenantId === tenant.id)
    .slice(0, 50);

  return NextResponse.json({
    enabledByPlan: plan.features.inventoryControl,
    planName: plan.name,
    products,
    lowStockCount: lowStock.length,
    movements,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const db = dbStore.read();
  const tenant = db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];
  const plan = getPlanStrategy(tenant.planId);
  if (!plan.features.inventoryControl) {
    return NextResponse.json(
      { error: `El módulo de inventario está disponible a partir del Plan Pro (tu plan actual: ${plan.name}).` },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const productId = String(body.productId || "");
  const delta = Number(body.quantityDelta);
  const type = body.type === "out" ? "out" : body.type === "adjustment" ? "adjustment" : "in";
  const reason = String(body.reason || "Movimiento manual de inventario");

  if (!productId || !Number.isInteger(delta) || delta === 0) {
    return NextResponse.json(
      { error: "Indica un producto y una cantidad entera distinta de cero" },
      { status: 400 }
    );
  }

  const result = dbStore.mutate((state) => {
    const product = state.products.find(
      (p) => p.id === productId && p.tenantId === tenant.id
    );
    if (!product) return null;

    const effectiveDelta = type === "out" ? -Math.abs(delta) : delta;
    product.stockQuantity = Math.max(0, product.stockQuantity + effectiveDelta);
    if (product.stockQuantity === 0) {
      product.available = false;
    }

    const mov = {
      id: dbStore.generateId("inv-mov"),
      tenantId: tenant.id,
      branchId: product.branchId,
      productId: product.id,
      productName: product.name,
      type: type as "in" | "out" | "adjustment",
      quantityDelta: effectiveDelta,
      resultingStock: product.stockQuantity,
      reason,
      userId: session.userId,
      createdAt: new Date().toISOString(),
    };
    state.inventoryMovements.unshift(mov);
    return { product, movement: mov };
  });

  if (!result) {
    return NextResponse.json({ error: "Producto no encontrado" }, { status: 404 });
  }

  await domainEventBus.publish("PRODUCT_UPDATED", tenant.id, { productId });
  return NextResponse.json(result, { status: 201 });
}
