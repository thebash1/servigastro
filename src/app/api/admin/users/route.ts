import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import {
  getSessionFromCookies,
  hashPassword,
  hasRequiredRole,
  toPublicUser,
} from "@/core/security/auth";
import { adminCreateUserSchema } from "@/core/security/validation";
import { canCreateStaffUser } from "@/features/subscriptions/plans";
import { domainEventBus } from "@/core/patterns/event-bus";
import type { User, UserRole } from "@/core/db/types";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "Acceso restringido a administradores" }, { status: 403 });
  }

  const db = dbStore.read();
  const tenant = db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];
  const users = db.users
    .filter((u) => u.tenantId === tenant.id)
    .map(toPublicUser);
  const staffCount = users.filter((u) => u.role !== "customer" && u.active).length;

  return NextResponse.json({
    users,
    staffCount,
    quota: canCreateStaffUser(tenant.planId, staffCount),
    currentUserRole: session.role,
    currentUserId: session.userId,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = adminCreateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos inválidos" },
      { status: 400 }
    );
  }

  const db = dbStore.read();
  const tenant = db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];
  const data = parsed.data;

  if (db.users.some((u) => u.email.toLowerCase() === data.email)) {
    return NextResponse.json({ error: "Ese correo ya está registrado" }, { status: 409 });
  }

  if (data.role !== "customer") {
    const activeStaff = db.users.filter(
      (u) => u.tenantId === tenant.id && u.role !== "customer" && u.active
    ).length;
    const quota = canCreateStaffUser(tenant.planId, activeStaff);
    if (!quota.allowed) {
      return NextResponse.json({ error: quota.message }, { status: 403 });
    }
  }

  const newUser: User = {
    id: dbStore.generateId("usr"),
    tenantId: tenant.id,
    branchId: data.branchId || session.branchId,
    name: data.name,
    email: data.email,
    passwordHash: hashPassword(data.password),
    role: data.role,
    phone: data.phone || "",
    active: true,
    termsAcceptedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };

  dbStore.mutate((state) => {
    state.users.push(newUser);
  });

  dbStore.appendAudit({
    tenantId: tenant.id,
    userId: session.userId,
    userName: session.name,
    action: "ADMIN_USER_CREATED",
    entity: "user",
    entityId: newUser.id,
    details: { email: newUser.email, role: newUser.role },
  });

  return NextResponse.json({ user: toPublicUser(newUser) }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const db = dbStore.read();
  const tenantId = session.tenantId;

  // Special action: Transfer Business Ownership ("Super Admin") in case of selling the business
  if (body.action === "transfer_super_admin") {
    const actingUser = db.users.find((u) => u.id === session.userId);
    if (!actingUser || actingUser.role !== "super_admin") {
      return NextResponse.json(
        { error: "Solo el Super Admin propietario actual puede transferir la titularidad del negocio." },
        { status: 403 }
      );
    }

    const targetId = String(body.targetUserId || "");
    const targetUser = db.users.find(
      (u) => u.id === targetId && u.tenantId === tenantId && u.active
    );
    if (!targetUser) {
      return NextResponse.json({ error: "Usuario destino no encontrado o inactivo" }, { status: 404 });
    }
    if (targetUser.id === actingUser.id) {
      return NextResponse.json({ error: "Ya eres el Super Admin actual" }, { status: 400 });
    }

    const reason = String(body.reason || "Transferencia por venta del establecimiento");

    dbStore.mutate((state) => {
      const prevOwner = state.users.find((u) => u.id === actingUser.id);
      const nextOwner = state.users.find((u) => u.id === targetUser.id);
      if (prevOwner && nextOwner) {
        prevOwner.role = "admin";
        nextOwner.role = "super_admin";
      }
    });

    dbStore.appendAudit({
      tenantId,
      userId: session.userId,
      userName: session.name,
      action: "SUPER_ADMIN_TRANSFERRED",
      entity: "tenant",
      entityId: tenantId,
      details: {
        fromUserId: actingUser.id,
        fromEmail: actingUser.email,
        toUserId: targetUser.id,
        toEmail: targetUser.email,
        reason,
      },
    });

    await domainEventBus.publish("SUPER_ADMIN_TRANSFERRED", tenantId, {
      fromUserId: actingUser.id,
      toUserId: targetUser.id,
      reason,
    });

    return NextResponse.json({
      ok: true,
      message: `Titularidad de Super Admin transferida a ${targetUser.name} (${targetUser.email}). Tu cuenta pasó a rol Administrador.`,
    });
  }

  // Standard user update
  const userId = String(body.id || "");
  const target = db.users.find((u) => u.id === userId && u.tenantId === tenantId);
  if (!target) {
    return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
  }
  if (target.role === "super_admin" && session.role !== "super_admin") {
    return NextResponse.json(
      { error: "No puedes modificar al Super Admin propietario" },
      { status: 403 }
    );
  }

  const updated = dbStore.mutate((state) => {
    const u = state.users.find((item) => item.id === userId);
    if (!u) return null;
    if (typeof body.name === "string" && body.name.trim().length >= 2) {
      u.name = body.name.trim();
    }
    if (typeof body.phone === "string") {
      u.phone = body.phone.trim();
    }
    if (typeof body.active === "boolean" && u.role !== "super_admin") {
      u.active = body.active;
    }
    if (
      typeof body.role === "string" &&
      ["admin", "cashier", "cook", "waiter", "customer"].includes(body.role) &&
      u.role !== "super_admin"
    ) {
      u.role = body.role as UserRole;
    }
    if (typeof body.branchId === "string" && body.branchId.trim()) {
      u.branchId = body.branchId.trim();
    }
    if (typeof body.password === "string" && body.password.length >= 6) {
      u.passwordHash = hashPassword(body.password);
    }
    return toPublicUser(u);
  });

  dbStore.appendAudit({
    tenantId,
    userId: session.userId,
    userName: session.name,
    action: "ADMIN_USER_UPDATED",
    entity: "user",
    entityId: userId,
  });

  return NextResponse.json({ user: updated });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("id");
  if (!userId) {
    return NextResponse.json({ error: "ID de usuario requerido" }, { status: 400 });
  }

  const db = dbStore.read();
  const target = db.users.find((u) => u.id === userId && u.tenantId === session.tenantId);
  if (!target) {
    return NextResponse.json({ error: "Usuario no encontrado" }, { status: 404 });
  }
  if (target.role === "super_admin") {
    return NextResponse.json(
      { error: "No puedes eliminar al Super Admin. Transfiere primero la titularidad del negocio." },
      { status: 400 }
    );
  }
  if (target.id === session.userId) {
    return NextResponse.json({ error: "No puedes eliminar tu propia cuenta activa" }, { status: 400 });
  }

  dbStore.mutate((state) => {
    state.users = state.users.filter((u) => u.id !== userId);
  });

  dbStore.appendAudit({
    tenantId: session.tenantId,
    userId: session.userId,
    userName: session.name,
    action: "ADMIN_USER_DELETED",
    entity: "user",
    entityId: userId,
    details: { email: target.email },
  });

  return NextResponse.json({ ok: true });
}
