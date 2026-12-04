import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import { cacheService } from "@/core/cache/redis-cache";
import { medusaAdapter } from "@/core/commerce/medusa-adapter";
import { getSessionFromCookies, hasRequiredRole } from "@/core/security/auth";
import { createProductSchema } from "@/core/security/validation";
import { domainEventBus } from "@/core/patterns/event-bus";
import type { Product } from "@/core/db/types";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") || "all";
  const includeUnavailable = searchParams.get("all") === "true";

  const db = dbStore.read();
  const session = await getSessionFromCookies();
  const tenant =
    db.tenants.find((t) => t.id === session?.tenantId) ?? db.tenants[0];

  const cacheKey = `menu:${tenant.id}:${category}:${includeUnavailable}`;
  const cached = await cacheService.remember(cacheKey, 45, async () => {
    const localProducts = db.products.filter((p) => p.tenantId === tenant.id);
    const synced = await medusaAdapter.syncCatalogToLocal(localProducts);
    const filtered = synced.filter((p) => {
      if (!includeUnavailable && !p.available) return false;
      if (category !== "all" && p.category !== category) return false;
      return true;
    });
    const sponsors = db.sponsors.filter((s) => s.active);
    return {
      products: filtered,
      sponsors,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        city: tenant.city,
        address: tenant.address,
        planId: tenant.planId,
        taxRate: tenant.settings.taxRate,
        cashOnly: tenant.settings.cashOnly,
      },
      medusaStatus: medusaAdapter.getStatus(),
    };
  });

  return NextResponse.json({
    ...cached.data,
    cacheMeta: { hit: cached.hit, mode: cached.mode },
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos de producto inválidos" },
      { status: 400 }
    );
  }

  const product: Product = {
    id: dbStore.generateId("prod"),
    tenantId: session.tenantId,
    branchId: parsed.data.branchId || session.branchId,
    medusaProductId: `medusa_${Date.now()}`,
    name: parsed.data.name,
    description: parsed.data.description,
    category: parsed.data.category,
    price: parsed.data.price,
    prepMinutes: parsed.data.prepMinutes,
    available: parsed.data.available,
    stockQuantity: parsed.data.stockQuantity,
    minStock: parsed.data.minStock,
  };

  dbStore.mutate((state) => {
    state.products.unshift(product);
  });

  await domainEventBus.publish("PRODUCT_UPDATED", session.tenantId, { productId: product.id });
  return NextResponse.json({ product }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const productId = String(body.id || "");
  if (!productId) {
    return NextResponse.json({ error: "ID de producto requerido" }, { status: 400 });
  }

  const updated = dbStore.mutate((state) => {
    const prod = state.products.find(
      (p) => p.id === productId && p.tenantId === session.tenantId
    );
    if (!prod) return null;
    if (typeof body.name === "string" && body.name.trim()) prod.name = body.name.trim();
    if (typeof body.description === "string") prod.description = body.description.trim();
    if (typeof body.price === "number" && body.price >= 500) prod.price = Math.round(body.price);
    if (typeof body.available === "boolean") prod.available = body.available;
    if (typeof body.stockQuantity === "number" && body.stockQuantity >= 0) {
      prod.stockQuantity = Math.round(body.stockQuantity);
    }
    if (typeof body.category === "string") {
      prod.category = body.category as Product["category"];
    }
    return prod;
  });

  if (!updated) {
    return NextResponse.json({ error: "Producto no encontrado" }, { status: 404 });
  }

  await domainEventBus.publish("PRODUCT_UPDATED", session.tenantId, { productId });
  return NextResponse.json({ product: updated });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID requerido" }, { status: 400 });
  }

  dbStore.mutate((state) => {
    state.products = state.products.filter(
      (p) => !(p.id === id && p.tenantId === session.tenantId)
    );
  });

  await domainEventBus.publish("PRODUCT_UPDATED", session.tenantId, { productId: id });
  return NextResponse.json({ ok: true });
}
