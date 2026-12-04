import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import {
  createSessionToken,
  getSessionFromCookies,
  hashPassword,
  SESSION_COOKIE_NAME,
  toPublicUser,
  verifyPassword,
} from "@/core/security/auth";
import { loginSchema, registerSchema } from "@/core/security/validation";
import type { User } from "@/core/db/types";

function setSessionCookie(res: NextResponse, token: string) {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  if (action !== "me") {
    return NextResponse.json({ error: "Acción no encontrada" }, { status: 404 });
  }

  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ user: null, tenant: null });
  }

  const db = dbStore.read();
  const user = db.users.find((u) => u.id === session.userId && u.active);
  if (!user) {
    return NextResponse.json({ user: null, tenant: null });
  }
  const tenant = db.tenants.find((t) => t.id === user.tenantId) ?? db.tenants[0];
  return NextResponse.json({ user: toPublicUser(user), tenant });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;

  if (action === "logout") {
    const res = NextResponse.json({ ok: true });
    res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  const body = await req.json().catch(() => ({}));

  if (action === "login") {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "Datos inválidos";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const { email, password } = parsed.data;
    const db = dbStore.read();
    const user = db.users.find((u) => u.email.toLowerCase() === email && u.active);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Correo o contraseña incorrectos" },
        { status: 401 }
      );
    }

    const publicUser = toPublicUser(user);
    const tenant = db.tenants.find((t) => t.id === user.tenantId) ?? db.tenants[0];
    const token = createSessionToken(publicUser);
    const res = NextResponse.json({ user: publicUser, tenant });
    setSessionCookie(res, token);
    return res;
  }

  if (action === "register") {
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "Datos inválidos";
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const { name, email, password, phone } = parsed.data;
    const db = dbStore.read();
    const exists = db.users.some((u) => u.email.toLowerCase() === email);
    if (exists) {
      return NextResponse.json(
        { error: "Ya existe una cuenta registrada con ese correo" },
        { status: 409 }
      );
    }

    const tenant = db.tenants[0];
    const mainBranch = db.branches.find((b) => b.tenantId === tenant.id && b.isMain) ?? db.branches[0];

    const newUser: User = {
      id: dbStore.generateId("usr"),
      tenantId: tenant.id,
      branchId: mainBranch.id,
      name,
      email,
      passwordHash: hashPassword(password),
      role: "customer",
      phone: phone || "",
      active: true,
      termsAcceptedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    dbStore.mutate((state) => {
      state.users.push(newUser);
    });

    dbStore.appendAudit({
      tenantId: tenant.id,
      userId: newUser.id,
      userName: newUser.name,
      action: "USER_REGISTERED",
      entity: "user",
      entityId: newUser.id,
      details: { role: newUser.role, termsAccepted: true },
    });

    const publicUser = toPublicUser(newUser);
    const token = createSessionToken(publicUser);
    const res = NextResponse.json({ user: publicUser, tenant }, { status: 201 });
    setSessionCookie(res, token);
    return res;
  }

  return NextResponse.json({ error: "Acción no soportada" }, { status: 404 });
}
