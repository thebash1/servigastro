import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbStore } from "@/core/db/store";
import { getSessionFromCookies, hasRequiredRole } from "@/core/security/auth";
import { getPlanStrategy } from "@/features/subscriptions/plans";
import { domainEventBus } from "@/core/patterns/event-bus";
import { generatePosInvoicePdf } from "@/core/pdf/pos-invoice-pdf";
import { sendInvoiceEmail } from "@/core/mail/mailer";
import type { CashShift, Invoice } from "@/core/db/types";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["cashier", "admin", "super_admin"])) {
    return NextResponse.json({ error: "Acceso restringido a Caja / Administración" }, { status: 403 });
  }

  const db = dbStore.read();
  const tenant = db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];
  const shifts = db.cashShifts
    .filter((s) => s.tenantId === tenant.id)
    .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  const openShift = shifts.find((s) => s.status === "open") ?? null;

  const ordersToCollect = db.orders
    .filter(
      (o) =>
        o.tenantId === tenant.id &&
        ["delivered", "ready", "preparing", "pending"].includes(o.status)
    )
    .sort((a, b) => {
      // Prioritize delivered orders first for cash checkout
      const rank = (s: string) => (s === "delivered" ? 0 : s === "ready" ? 1 : 2);
      return rank(a.status) - rank(b.status) || a.turnNumber - b.turnNumber;
    });

  const recentPaid = db.orders
    .filter((o) => o.tenantId === tenant.id && o.status === "paid")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 15);

  const invoices = db.invoices
    .filter((i) => i.tenantId === tenant.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20);

  return NextResponse.json({
    openShift,
    recentShifts: shifts.slice(0, 8),
    ordersToCollect,
    recentPaid,
    invoices,
    cashierEnabledByPlan: getPlanStrategy(tenant.planId).features.cashierPos,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["cashier", "admin", "super_admin"])) {
    return NextResponse.json({ error: "No autorizado" }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const db = dbStore.read();
  const tenant = db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];

  if (action === "open_shift") {
    const existing = db.cashShifts.find(
      (s) => s.tenantId === tenant.id && s.status === "open"
    );
    if (existing) {
      return NextResponse.json({ error: "Ya existe un turno de caja abierto." }, { status: 400 });
    }
    const openingAmount = Math.max(0, Math.round(Number(body.openingAmount || 0)));
    const shift: CashShift = {
      id: dbStore.generateId("shift"),
      tenantId: tenant.id,
      branchId: session.branchId,
      cashierId: session.userId,
      cashierName: session.name,
      status: "open",
      openingAmount,
      expectedCash: openingAmount,
      movements: [],
      openedAt: new Date().toISOString(),
    };
    dbStore.mutate((state) => {
      state.cashShifts.unshift(shift);
    });
    return NextResponse.json({ shift }, { status: 201 });
  }

  if (action === "close_shift") {
    const countedCash = Math.max(0, Math.round(Number(body.countedCash || 0)));
    const closed = dbStore.mutate((state) => {
      const shift = state.cashShifts.find(
        (s) => s.tenantId === tenant.id && s.status === "open"
      );
      if (!shift) return null;
      shift.status = "closed";
      shift.countedCash = countedCash;
      shift.difference = countedCash - shift.expectedCash;
      shift.closedAt = new Date().toISOString();
      return shift;
    });
    if (!closed) {
      return NextResponse.json({ error: "No hay una caja abierta para cerrar." }, { status: 400 });
    }
    return NextResponse.json({ shift: closed });
  }

  if (action === "cash_movement") {
    const type = body.type === "withdrawal" ? "withdrawal" : "income";
    const amount = Math.round(Number(body.amount || 0));
    const description = String(body.description || "").trim();
    if (amount <= 0 || !description) {
      return NextResponse.json({ error: "Monto positivo y concepto requeridos" }, { status: 400 });
    }
    const updated = dbStore.mutate((state) => {
      const shift = state.cashShifts.find(
        (s) => s.tenantId === tenant.id && s.status === "open"
      );
      if (!shift) return null;
      shift.movements.unshift({
        id: dbStore.generateId("mov"),
        type,
        amount,
        description,
        at: new Date().toISOString(),
      });
      shift.expectedCash += type === "income" ? amount : -amount;
      return shift;
    });
    if (!updated) {
      return NextResponse.json({ error: "Abre la caja antes de registrar movimientos." }, { status: 400 });
    }
    return NextResponse.json({ shift: updated });
  }

  if (action === "pay_order_cash") {
    const orderId = String(body.orderId || "");
    const cashReceived = Math.round(Number(body.cashReceived || 0));
    const discount = Math.max(0, Math.round(Number(body.discount || 0)));

    const order = db.orders.find((o) => o.id === orderId && o.tenantId === tenant.id);
    if (!order) {
      return NextResponse.json({ error: "Orden no encontrada" }, { status: 404 });
    }
    if (order.status === "paid") {
      return NextResponse.json({ error: "Esta orden ya fue cobrada en efectivo." }, { status: 400 });
    }

    const finalTotal = Math.max(0, order.subtotal + order.tax - discount);
    if (cashReceived < finalTotal) {
      return NextResponse.json(
        { error: `El efectivo recibido ($ ${cashReceived.toLocaleString("es-CO")}) es menor al total ($ ${finalTotal.toLocaleString("es-CO")}). Solo se aceptan pagos en dinero físico.` },
        { status: 400 }
      );
    }

    const cashChange = cashReceived - finalTotal;
    const now = new Date().toISOString();
    const plan = getPlanStrategy(tenant.planId);

    const { paidOrder, invoice } = dbStore.mutate((state) => {
      const o = state.orders.find((item) => item.id === orderId)!;
      o.discount = discount;
      o.total = finalTotal;
      o.paymentMethod = "cash";
      o.cashReceived = cashReceived;
      o.cashChange = cashChange;
      o.cashierId = session.userId;
      o.status = "paid";
      o.updatedAt = now;
      o.statusHistory.push({
        status: "paid",
        at: now,
        byUserId: session.userId,
        byUserName: session.name,
      });

      // Update or create POS Invoice
      let inv: Invoice | undefined = state.invoices.find((i) => i.orderId === o.id);
      if (inv) {
        inv.discount = discount;
        inv.total = finalTotal;
        inv.cashReceived = cashReceived;
        inv.cashChange = cashChange;
        inv.dianStatus = "accepted";
      } else {
        const invoiceSeq = state.invoices.length + 1;
        const invoiceNumber = `${tenant.invoicePrefix}-${String(invoiceSeq).padStart(5, "0")}`;
        inv = {
          id: dbStore.generateId("inv"),
          invoiceNumber,
          tenantId: tenant.id,
          branchId: o.branchId,
          orderId: o.id,
          turnNumber: o.turnNumber,
          customerName: o.customerName,
          customerEmail: o.customerEmail,
          items: o.items,
          subtotal: o.subtotal,
          tax: o.tax,
          discount,
          total: finalTotal,
          paymentMethod: "cash",
          cashReceived,
          cashChange,
          dianStatus: "accepted",
          cufeMock: `SG-DIAN-${tenant.nit.replace(/\D/g, "")}-${invoiceNumber}-${crypto
            .randomBytes(3)
            .toString("hex")
            .toUpperCase()}`,
          emailedTo: [o.customerEmail],
          createdAt: now,
        };
        state.invoices.unshift(inv);
        o.invoiceId = inv.id;
      }

      // Register sale in open cash shift if present
      const shift = state.cashShifts.find(
        (s) => s.tenantId === tenant.id && s.status === "open"
      );
      if (shift) {
        shift.expectedCash += finalTotal;
        shift.movements.unshift({
          id: dbStore.generateId("mov"),
          type: "sale",
          amount: finalTotal,
          description: `Cobro efectivo Turno #${o.turnNumber} (${inv.invoiceNumber})`,
          at: now,
        });
      }

      // Idempotent inventory deduction (Pro & Premium plans)
      if (plan.features.inventoryControl) {
        for (const item of o.items) {
          const prod = state.products.find((p) => p.id === item.productId);
          if (prod) {
            prod.stockQuantity = Math.max(0, prod.stockQuantity - item.quantity);
            state.inventoryMovements.unshift({
              id: dbStore.generateId("inv-mov"),
              tenantId: tenant.id,
              branchId: o.branchId,
              productId: prod.id,
              productName: prod.name,
              type: "sale_deduction",
              quantityDelta: -item.quantity,
              resultingStock: prod.stockQuantity,
              reason: `Venta en efectivo ${inv.invoiceNumber}`,
              userId: session.userId,
              createdAt: now,
            });
          }
        }
      }

      return { paidOrder: o, invoice: inv };
    });

    // Send final paid POS invoice PDF to customer email
    const pdfBytes = await generatePosInvoicePdf(invoice, tenant);
    const mailRes = await sendInvoiceEmail({
      to: invoice.customerEmail,
      invoice,
      tenant,
      pdfBytes,
    });

    dbStore.mutate((state) => {
      state.sentEmails.unshift({
        id: dbStore.generateId("mail"),
        to: invoice.customerEmail,
        subject: `Recibo de pago ${invoice.invoiceNumber} - ${tenant.name}`,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        htmlPreview: mailRes.htmlPreview,
        deliveryMode: mailRes.deliveryMode,
        sentAt: now,
      });
    });

    await domainEventBus.publish("ORDER_PAID", tenant.id, {
      orderId: paidOrder.id,
      invoiceId: invoice.id,
      total: finalTotal,
    });

    return NextResponse.json({
      order: paidOrder,
      invoice,
      cashChange,
    });
  }

  return NextResponse.json({ error: "Acción de caja no reconocida" }, { status: 400 });
}
