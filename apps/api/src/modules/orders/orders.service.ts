import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import crypto from "crypto";
import {
  createOrderSchema,
  validateOrderTransition,
  type Invoice,
  type Order,
  type OrderItem,
  type OrderStatus,
} from "@servigastro/shared";
import { StoreService } from "../../core/db/store.service";
import { PdfService } from "../../core/pdf/pdf.service";
import { MailService } from "../../core/mail/mail.service";
import type { SessionPayload } from "../../core/security/auth-crypto.service";

@Injectable()
export class OrdersService {
  constructor(
    private readonly store: StoreService,
    private readonly pdfService: PdfService,
    private readonly mailService: MailService,
    private readonly eventEmitter: EventEmitter2
  ) {}

  listOrders(session: SessionPayload | null, view = "all") {
    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session?.tenantId) ?? db.tenants[0];

    let orders = db.orders.filter((o) => o.tenantId === tenant.id);

    if (view === "kitchen") {
      orders = orders
        .filter((o) => o.status === "pending" || o.status === "preparing")
        .sort((a, b) => a.turnNumber - b.turnNumber);
    } else if (view === "waiter") {
      orders = orders
        .filter((o) => o.status === "ready" || o.status === "delivered")
        .sort((a, b) => a.turnNumber - b.turnNumber);
    } else if (view === "cashier") {
      orders = orders
        .filter((o) =>
          ["delivered", "ready", "preparing", "pending", "paid"].includes(
            o.status
          )
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } else if (view === "turns") {
      orders = orders
        .filter((o) =>
          ["pending", "preparing", "ready", "delivered"].includes(o.status)
        )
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

    return {
      orders,
      currentCycle: tenant.billingCycleMonth,
      nextTurnEstimate: tenant.monthlyOrderSequence + 1,
    };
  }

  async createOrder(session: SessionPayload, body: unknown) {
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || "Datos de pedido inválidos"
      );
    }

    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];

    const currentMonth = new Date().toISOString().slice(0, 7);

    // Validate products and build line items (no subscription order quota blocks!)
    const items: OrderItem[] = [];
    for (const reqItem of parsed.data.items) {
      const product = db.products.find(
        (p) => p.id === reqItem.productId && p.tenantId === tenant.id && p.available
      );
      if (!product) {
        throw new BadRequestException(
          "Uno de los productos seleccionados ya no está disponible."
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

    const { order, invoice } = this.store.mutate((state) => {
      const t = state.tenants.find((item) => item.id === tenant.id)!;
      if (t.billingCycleMonth !== currentMonth) {
        t.billingCycleMonth = currentMonth;
        t.monthlyOrderSequence = 0;
      }
      t.monthlyOrderSequence += 1;
      const turnNumber = t.monthlyOrderSequence;

      const orderId = this.store.generateId("ord");
      const invoiceId = this.store.generateId("inv");
      const invoiceSeq = state.invoices.length + 1;
      const invoiceNumber = `${t.invoicePrefix}-${String(invoiceSeq).padStart(
        5,
        "0"
      )}`;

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
        paymentMethod: "cash",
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
          paymentNote: "Pago exclusivo en dinero físico (efectivo) al finalizar.",
        },
      };

      state.orders.push(createdOrder);
      state.invoices.unshift(createdInvoice);
      return { order: createdOrder, invoice: createdInvoice };
    });

    const pdfBytes = await this.pdfService.generatePosInvoicePdf(invoice, tenant);
    const mailRes = await this.mailService.sendInvoiceEmail({
      to: customerEmail,
      invoice,
      tenant,
      pdfBytes,
    });

    this.store.mutate((state) => {
      state.sentEmails.unshift({
        id: this.store.generateId("mail"),
        to: customerEmail,
        subject: mailRes.subject,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        htmlPreview: mailRes.htmlPreview,
        deliveryMode: mailRes.deliveryMode,
        sentAt: new Date().toISOString(),
      });
    });

    this.store.appendAudit({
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

    await this.eventEmitter.emitAsync("order.created", {
      tenantId: tenant.id,
      orderId: order.id,
      turnNumber: order.turnNumber,
      invoiceId: invoice.id,
    });

    return {
      order,
      invoice,
      emailNotification: {
        sentTo: customerEmail,
        deliveryMode: mailRes.deliveryMode,
        message: `¡Pedido confirmado! Turno #${order.turnNumber} asignado. Tu factura POS (${invoice.invoiceNumber}) fue enviada automáticamente al correo ${customerEmail}. Recuerda que el pago se realiza únicamente en efectivo físico en caja.`,
      },
    };
  }

  async transitionOrder(
    session: SessionPayload,
    id: string,
    targetStatus?: OrderStatus
  ) {
    if (!targetStatus) {
      throw new BadRequestException("Estado destino requerido");
    }

    const db = this.store.read();
    const order = db.orders.find(
      (o) => o.id === id && o.tenantId === session.tenantId
    );
    if (!order) {
      throw new NotFoundException("Orden no encontrada");
    }

    const validation = validateOrderTransition(
      order.status,
      targetStatus,
      session.role
    );
    if (!validation.ok) {
      throw new ForbiddenException(validation.error);
    }

    const now = new Date().toISOString();
    const updated = this.store.mutate((state) => {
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

    this.store.appendAudit({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      action: "ORDER_STATUS_CHANGED",
      entity: "order",
      entityId: id,
      details: {
        from: order.status,
        to: targetStatus,
        turnNumber: order.turnNumber,
      },
    });

    await this.eventEmitter.emitAsync("order.status_changed", {
      tenantId: session.tenantId,
      orderId: id,
      status: targetStatus,
      turnNumber: order.turnNumber,
    });

    return { order: updated };
  }
}
