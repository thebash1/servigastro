import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import { getSessionFromCookies, hasRequiredRole } from "@/core/security/auth";
import { createExpenseSchema } from "@/core/security/validation";
import { domainEventBus } from "@/core/patterns/event-bus";
import type { Expense } from "@/core/db/types";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const db = dbStore.read();
  const expenses = db.expenses
    .filter((e) => e.tenantId === session.tenantId)
    .sort((a, b) => b.date.localeCompare(a.date));

  return NextResponse.json({ expenses });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos de gasto inválidos" },
      { status: 400 }
    );
  }

  const expense: Expense = {
    id: dbStore.generateId("exp"),
    tenantId: session.tenantId,
    branchId: session.branchId,
    concept: parsed.data.concept,
    category: parsed.data.category,
    amount: parsed.data.amount,
    date: parsed.data.date,
    recordedBy: session.name,
    notes: parsed.data.notes,
  };

  dbStore.mutate((state) => {
    state.expenses.unshift(expense);
  });

  await domainEventBus.publish("EXPENSE_RECORDED", session.tenantId, {
    expenseId: expense.id,
    amount: expense.amount,
  });

  return NextResponse.json({ expense }, { status: 201 });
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
    state.expenses = state.expenses.filter(
      (e) => !(e.id === id && e.tenantId === session.tenantId)
    );
  });

  await domainEventBus.publish("EXPENSE_RECORDED", session.tenantId, { deletedId: id });
  return NextResponse.json({ ok: true });
}
