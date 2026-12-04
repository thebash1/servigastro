import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { dbStore } from "@/core/db/store";
import { getSessionFromCookies } from "@/core/security/auth";
import { createOrderSchema } from "@/core/security/validation";
import { canCreateOrder } from "@/features/subscriptions/plans";
import { domainEventBus } from "@/core/patterns/event-bus";
import { generatePosInvoicePdf } from "@/core/pdf/pos-invoice-pdf";
import { sendInvoiceEmail } from "@/core/mail/mailer";
import { medusaAdapter } from "@/core/commerce/medusa-adapter";
import type { Invoice, Order, OrderItem } from "@/core/db/types";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const view = searchParams.get("view") || "all"; // kitchen | waiter | cashier | customer | turns | all

  const session = await getSessionFromCookies();
  const db = dbStore.read();
  const tenant =
    db.tenants.find((t) => t.id === session?.tenantId) ?? db.tenants[0];

  let orders = db.orders.filter((o) => o.tenantId === tenant.id);

  if (view === "kitchen") {
    orders = orders
      .filter((o) => o.status === "pending" || o.status === "preparing")
      .sort((a, b) => a.turnNumber - b.turnNumber); // Strict FIFO organized order
  } else if (view === "waiter") {
    orders = orders
      .filter((o) => o.status === "ready" || o.status === "delivered")
      .sort((a, b) => a.turnNumber - b.turnNumber);
  } else if (view === "cashier") {
    orders = orders
      .filter((o) => ["delivered", "ready", "preparing", "pending", "paid"].includes(o.status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else if (view === "turns") {
    // Public/customer active turns queue (organized turn screen)
    orders = orders
      .filter((o) => ["pending", "preparing", "ready", "delivered"].includes(o.status))
      .sort((a, b) => a.turnNumber - b.turnNumber);
  } else if (view === "mine" && session) {
    orders = orders
      .filter(
        (o) =>
          o.customerId === session.userId ||
          o.customerEmail.toLowerCase() === session.email.toLowerCase()
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else {
    orders = orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  return NextResponse.json({
    orders,
    currentCycle: tenant.billingCycleMonth,
    nextTurnEstimate: tenant.monthlyOrderSequence + 1,
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json(
      { error: "Debes iniciar sesión y aceptar los términos para realizar un pedido." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Datos de pedido inválidos" },
      { status: 400 }
    );
  }

  const db = dbStore.read();
  const tenant = db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];

  // Check subscription monthly order quota
  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentCycleOrders = db.orders.filter(
    (o) =>
      o.tenantId === tenant.id &&
      o.billingCycleMonth === currentMonth &&
      o.status !== "cancelled"
  ).length;

  const quota = canCreateOrder(tenant.planId, currentCycleOrders);
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.message, quotaExceeded: true }, { status: 403 });
  }

  // Validate products and build line items
  const items: OrderItem[] = [];
  for (const reqItem of parsed.data.items) {
    const product = db.products.find(
      (p) => p.id === reqItem.productId && p.tenantId === tenant.id && p.available
    );
    if (!product) {
      return NextResponse.json(
        { error: "Uno de los productos seleccionados ya no está disponible." },
        { status: 400 }
      );
    }
    items.push({
      productId: product.id,
      productName: product.name,
      category: product.category,
      quantity: reqItem.quantity,
      unitPrice: product.price,
      subtotal: product.price * reqItem.quantity,
      notes: reqItem.notes,
    });
  }

  const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  const tax = Math.round(subtotal * tenant.settings.taxRate);
  const total = subtotal + tax;
  const now = new Date().toISOString();

  const customerName = parsed.data.customerName || session.name;
  const customerEmail = parsed.data.customerEmail || session.email;

  const { order, invoice } = dbStore.mutate((state) => {
    const t = state.tenants.find((item) => item.id === tenant.id)!;
    if (t.billingCycleMonth !== currentMonth) {
      t.billingCycleMonth = currentMonth;
      t.monthlyOrderSequence = 0;
    }
    t.monthlyOrderSequence += 1;
    const turnNumber = t.monthlyOrderSequence;

    const orderId = dbStore.generateId("ord");
    const invoiceId = dbStore.generateId("inv");
    const invoiceSeq = state.invoices.length + 1;
    const invoiceNumber = `${t.invoicePrefix}-${String(invoiceSeq).padStart(5, "0")}`;

    const createdOrder: Order = {
      id: orderId,
      tenantId: t.id,
      branchId: parsed.data.branchId || session.branchId,
      turnNumber,
      billingCycleMonth: currentMonth,
      tableNumber: parsed.data.tableNumber,
      customerId: session.userId,
      customerName,
      customerEmail,
      status: "pending",
      items,
      subtotal,
      tax,
      discount: 0,
      total,
      paymentMethod: "cash", // Strictly physical cash only
      notes: parsed.data.notes,
      invoiceId,
      createdAt: now,
      updatedAt: now,
      statusHistory: [
        {
          status: "pending",
          at: now,
          byUserId: session.userId,
          byUserName: customerName,
        },
      ],
    };

    const createdInvoice: Invoice = {
      id: invoiceId,
      invoiceNumber,
      tenantId: t.id,
      branchId: createdOrder.branchId,
      orderId: createdOrder.id,
      turnNumber,
      customerName,
      customerEmail,
      items,
      subtotal,
      tax,
      discount: 0,
      total,
      paymentMethod: "cash",
      cashReceived: total,
      cashChange: 0,
      dianStatus: "generated_local",
      cufeMock: `SG-DIAN-${t.nit.replace(/\D/g, "")}-${invoiceNumber}-${crypto
        .randomBytes(3)
        .toString("hex")
        .toUpperCase()}`,
      emailedTo: [customerEmail],
      createdAt: now,
      metadata: {
        medusaDraft: medusaAdapter.mapOrderToMedusaDraft(createdOrder),
        paymentNote: "Pago exclusivo en dinero físico (efectivo) al finalizar.",
      },
    };

    state.orders.push(createdOrder);
    state.invoices.unshift(createdInvoice);
    return { order: createdOrder, invoice: createdInvoice };
  });

  // Automatically generate POS PDF and email it to the customer's registered email
  const pdfBytes = await generatePosInvoicePdf(invoice, tenant);
  const mailRes = await sendInvoiceEmail({
    to: customerEmail,
    invoice,
    tenant,
    pdfBytes,
  });

  dbStore.mutate((state) => {
    state.sentEmails.unshift({
      id: dbStore.generateId("mail"),
      to: customerEmail,
      subject: mailRes.subject,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      htmlPreview: mailRes.htmlPreview,
      deliveryMode: mailRes.deliveryMode,
      sentAt: new Date().toISOString(),
    });
  });

  dbStore.appendAudit({
    tenantId: tenant.id,
    userId: session.userId,
    userName: session.name,
    action: "ORDER_CREATED",
    entity: "order",
    entityId: order.id,
    details: {
      turnNumber: order.turnNumber,
      total: order.total,
      invoiceNumber: invoice.invoiceNumber,
      emailedTo: customerEmail,
    },
  });

  await domainEventBus.publish("ORDER_CREATED", tenant.id, {
    orderId: order.id,
    turnNumber: order.turnNumber,
    invoiceId: invoice.id,
  });

  return NextResponse.json(
    {
      order,
      invoice,
      emailNotification: {
        sentTo: customerEmail,
        deliveryMode: mailRes.deliveryMode,
        message: `¡Pedido confirmado! Turno #${order.turnNumber} asignado. Tu factura POS (${invoice.invoiceNumber}) fue enviada automáticamente al correo ${customerEmail}. Recuerda que el pago se realiza únicamente en efectivo físico en caja.`,
      },
    },
    { status: 201 }
  );
}
