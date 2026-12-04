import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import crypto from "crypto";
import type { CashShift, Invoice } from "@servigastro/shared";
import { StoreService } from "../../core/db/store.service";
import { PdfService } from "../../core/pdf/pdf.service";
import { MailService } from "../../core/mail/mail.service";
import type { SessionPayload } from "../../core/security/auth-crypto.service";

@Injectable()
export class CashierService {
  constructor(
    private readonly store: StoreService,
    private readonly pdfService: PdfService,
    private readonly mailService: MailService,
    private readonly eventEmitter: EventEmitter2
  ) {}

  getDashboard(session: SessionPayload) {
    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];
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
        const rank = (s: string) =>
          s === "delivered" ? 0 : s === "ready" ? 1 : 2;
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

    return {
      openShift,
      recentShifts: shifts.slice(0, 8),
      ordersToCollect,
      recentPaid,
      invoices,
    };
  }

  async handleAction(
    session: SessionPayload,
    body: Record<string, unknown>
  ): Promise<{ statusCode: number; data: unknown }> {
    const action = String(body.action || "");
    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];

    if (action === "open_shift") {
      const existing = db.cashShifts.find(
        (s) => s.tenantId === tenant.id && s.status === "open"
      );
      if (existing) {
        throw new BadRequestException("Ya existe un turno de caja abierto.");
      }
      const openingAmount = Math.max(
        0,
        Math.round(Number(body.openingAmount || 0))
      );
      const shift: CashShift = {
        id: this.store.generateId("shift"),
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
      this.store.mutate((state) => {
        state.cashShifts.unshift(shift);
      });
      return { statusCode: 201, data: { shift } };
    }

    if (action === "close_shift") {
      const countedCash = Math.max(0, Math.round(Number(body.countedCash || 0)));
      const closed = this.store.mutate((state) => {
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
        throw new BadRequestException("No hay una caja abierta para cerrar.");
      }
      return { statusCode: 200, data: { shift: closed } };
    }

    if (action === "cash_movement") {
      const type = body.type === "withdrawal" ? "withdrawal" : "income";
      const amount = Math.round(Number(body.amount || 0));
      const description = String(body.description || "").trim();
      if (amount <= 0 || !description) {
        throw new BadRequestException("Monto positivo y concepto requeridos");
      }
      const updated = this.store.mutate((state) => {
        const shift = state.cashShifts.find(
          (s) => s.tenantId === tenant.id && s.status === "open"
        );
        if (!shift) return null;
        shift.movements.unshift({
          id: this.store.generateId("mov"),
          type,
          amount,
          description,
          at: new Date().toISOString(),
        });
        shift.expectedCash += type === "income" ? amount : -amount;
        return shift;
      });
      if (!updated) {
        throw new BadRequestException(
          "Abre la caja antes de registrar movimientos."
        );
      }
      return { statusCode: 200, data: { shift: updated } };
    }

    if (action === "pay_order_cash") {
      const orderId = String(body.orderId || "");
      const cashReceived = Math.round(Number(body.cashReceived || 0));
      const discount = Math.max(0, Math.round(Number(body.discount || 0)));

      const order = db.orders.find(
        (o) => o.id === orderId && o.tenantId === tenant.id
      );
      if (!order) {
        throw new NotFoundException("Orden no encontrada");
      }
      if (order.status === "paid") {
        throw new BadRequestException(
          "Esta orden ya fue cobrada en efectivo."
        );
      }

      const finalTotal = Math.max(0, order.subtotal + order.tax - discount);
      if (cashReceived < finalTotal) {
        throw new BadRequestException(
          `El efectivo recibido ($ ${cashReceived.toLocaleString(
            "es-CO"
          )}) es menor al total ($ ${finalTotal.toLocaleString(
            "es-CO"
          )}). Solo se aceptan pagos en dinero físico.`
        );
      }

      const cashChange = cashReceived - finalTotal;
      const now = new Date().toISOString();

      const { paidOrder, invoice } = this.store.mutate((state) => {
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

        let inv: Invoice | undefined = state.invoices.find(
          (i) => i.orderId === o.id
        );
        if (inv) {
          inv.discount = discount;
          inv.total = finalTotal;
          inv.cashReceived = cashReceived;
          inv.cashChange = cashChange;
          inv.dianStatus = "accepted";
        } else {
          const invoiceSeq = state.invoices.length + 1;
          const invoiceNumber = `${tenant.invoicePrefix}-${String(
            invoiceSeq
          ).padStart(5, "0")}`;
          inv = {
            id: this.store.generateId("inv"),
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
            cufeMock: `SG-DIAN-${tenant.nit.replace(
              /\D/g,
              ""
            )}-${invoiceNumber}-${crypto
              .randomBytes(3)
              .toString("hex")
              .toUpperCase()}`,
            emailedTo: [o.customerEmail],
            createdAt: now,
          };
          state.invoices.unshift(inv);
          o.invoiceId = inv.id;
        }

        const shift = state.cashShifts.find(
          (s) => s.tenantId === tenant.id && s.status === "open"
        );
        if (shift) {
          shift.expectedCash += finalTotal;
          shift.movements.unshift({
            id: this.store.generateId("mov"),
            type: "sale",
            amount: finalTotal,
            description: `Cobro efectivo Turno #${o.turnNumber} (${inv.invoiceNumber})`,
            at: now,
          });
        }

        // Always deduct inventory (all modules unlocked under $1,000 USD license)
        for (const item of o.items) {
          const prod = state.products.find((p) => p.id === item.productId);
          if (prod) {
            prod.stockQuantity = Math.max(0, prod.stockQuantity - item.quantity);
            state.inventoryMovements.unshift({
              id: this.store.generateId("inv-mov"),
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

        return { paidOrder: o, invoice: inv };
      });

      const pdfBytes = await this.pdfService.generatePosInvoicePdf(
        invoice,
        tenant
      );
      const mailRes = await this.mailService.sendInvoiceEmail({
        to: invoice.customerEmail,
        invoice,
        tenant,
        pdfBytes,
      });

      this.store.mutate((state) => {
        state.sentEmails.unshift({
          id: this.store.generateId("mail"),
          to: invoice.customerEmail,
          subject: `Recibo de pago ${invoice.invoiceNumber} - ${tenant.name}`,
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          htmlPreview: mailRes.htmlPreview,
          deliveryMode: mailRes.deliveryMode,
          sentAt: now,
        });
      });

      await this.eventEmitter.emitAsync("order.paid", {
        tenantId: tenant.id,
        orderId: paidOrder.id,
        invoiceId: invoice.id,
        total: finalTotal,
      });

      return {
        statusCode: 200,
        data: { order: paidOrder, invoice, cashChange },
      };
    }

    throw new BadRequestException("Acción de caja no reconocida");
  }
}
