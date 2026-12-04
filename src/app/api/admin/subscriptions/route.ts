import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import { getSessionFromCookies, hasRequiredRole } from "@/core/security/auth";
import {
  ALLIANCE_SPONSORSHIP_INFO,
  canCreateOrder,
  canCreateStaffUser,
  getPlanStrategy,
  SUBSCRIPTION_PLANS,
} from "@/features/subscriptions/plans";
import { planIdSchema } from "@/core/security/validation";
import { domainEventBus } from "@/core/patterns/event-bus";
import type { SubscriptionPlanId } from "@/core/db/types";

export async function GET() {
  const db = dbStore.read();
  const session = await getSessionFromCookies();
  const tenant =
    db.tenants.find((t) => t.id === session?.tenantId) ?? db.tenants[0];

  const currentCycleOrders = db.orders.filter(
    (o) =>
      o.tenantId === tenant.id &&
      o.billingCycleMonth === tenant.billingCycleMonth &&
      o.status !== "cancelled"
  ).length;

  const activeStaff = db.users.filter(
    (u) => u.tenantId === tenant.id && u.role !== "customer" && u.active
  ).length;

  const branches = db.branches.filter((b) => b.tenantId === tenant.id);

  return NextResponse.json({
    tenant,
    currentPlan: getPlanStrategy(tenant.planId),
    plans: Object.values(SUBSCRIPTION_PLANS),
    allianceInfo: ALLIANCE_SPONSORSHIP_INFO,
    sponsors: db.sponsors,
    branches,
    usage: {
      ordersThisCycle: currentCycleOrders,
      orderQuota: canCreateOrder(tenant.planId, currentCycleOrders),
      activeStaff,
      staffQuota: canCreateStaffUser(tenant.planId, activeStaff),
    },
  });
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const tenantId = session.tenantId;

  if (body.action === "change_plan") {
    const parsed = planIdSchema.safeParse(body.planId);
    if (!parsed.success) {
      return NextResponse.json({ error: "Plan de suscripción inválido" }, { status: 400 });
    }
    const newPlanId = parsed.data as SubscriptionPlanId;
    const updatedTenant = dbStore.mutate((state) => {
      const t = state.tenants.find((item) => item.id === tenantId);
      if (!t) return null;
      t.planId = newPlanId;
      return t;
    });

    dbStore.appendAudit({
      tenantId,
      userId: session.userId,
      userName: session.name,
      action: "SUBSCRIPTION_PLAN_CHANGED",
      entity: "tenant",
      entityId: tenantId,
      details: { planId: newPlanId },
    });

    await domainEventBus.publish("PLAN_CHANGED", tenantId, { planId: newPlanId });
    return NextResponse.json({ tenant: updatedTenant, currentPlan: getPlanStrategy(newPlanId) });
  }

  if (body.action === "add_branch") {
    const db = dbStore.read();
    const tenant = db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0];
    const plan = getPlanStrategy(tenant.planId);
    if (!plan.features.multiBranch) {
      return NextResponse.json(
        { error: "La gestión de múltiples sucursales requiere el Plan Premium." },
        { status: 403 }
      );
    }

    const name = String(body.name || "").trim();
    const address = String(body.address || "").trim();
    const phone = String(body.phone || "").trim();
    if (!name || !address) {
      return NextResponse.json({ error: "Nombre y dirección de sucursal son obligatorios" }, { status: 400 });
    }

    const branch = dbStore.mutate((state) => {
      const b = {
        id: dbStore.generateId("branch"),
        tenantId,
        name,
        address,
        phone: phone || tenant.phone,
        active: true,
        isMain: false,
      };
      state.branches.push(b);
      return b;
    });

    return NextResponse.json({ branch }, { status: 201 });
  }

  if (body.action === "toggle_sponsor") {
    const sponsorId = String(body.sponsorId || "");
    const updated = dbStore.mutate((state) => {
      const sp = state.sponsors.find((s) => s.id === sponsorId);
      if (!sp) return null;
      sp.active = !sp.active;
      return sp;
    });
    if (!updated) {
      return NextResponse.json({ error: "Alianza no encontrada" }, { status: 404 });
    }
    return NextResponse.json({ sponsor: updated });
  }

  if (body.action === "add_sponsor") {
    const providerName = String(body.providerName || "").trim();
    const tagline = String(body.tagline || "").trim();
    const category = String(body.category || "Proveedores").trim();
    if (!providerName || !tagline) {
      return NextResponse.json({ error: "Proveedor y descripción requeridos" }, { status: 400 });
    }
    const sponsor = dbStore.mutate((state) => {
      const sp = {
        id: dbStore.generateId("sp"),
        providerName,
        tagline,
        category,
        promoBadge: "Alianza Patrocinada · ServiGastro",
        annualFeeCop: 2400000,
        active: true,
        ctaLabel: "Contactar proveedor",
      };
      state.sponsors.unshift(sp);
      return sp;
    });
    return NextResponse.json({ sponsor }, { status: 201 });
  }

  return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
}
