import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { emailPayloadSchema } from "@servigastro/shared";
import { StoreService } from "../../core/db/store.service";
import { PdfService } from "../../core/pdf/pdf.service";
import { MailService } from "../../core/mail/mail.service";
import type { SessionPayload } from "../../core/security/auth-crypto.service";

@Injectable()
export class InvoicesService {
  constructor(
    private readonly store: StoreService,
    private readonly pdfService: PdfService,
    private readonly mailService: MailService
  ) {}

  listInvoices(session: SessionPayload) {
    const db = this.store.read();
    const isStaff = ["super_admin", "admin", "cashier"].includes(session.role);

    const invoices = db.invoices
      .filter((inv) => {
        if (inv.tenantId !== session.tenantId) return false;
        if (isStaff) return true;
        return inv.customerEmail.toLowerCase() === session.email.toLowerCase();
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const sentEmails = db.sentEmails
      .filter((mail) => {
        if (isStaff) return true;
        return mail.to.toLowerCase() === session.email.toLowerCase();
      })
      .slice(0, 30);

    return { invoices, sentEmails };
  }

  async getInvoicePdf(session: SessionPayload, id: string) {
    const db = this.store.read();
    const invoice = db.invoices.find(
      (inv) => inv.id === id && inv.tenantId === session.tenantId
    );
    if (!invoice) {
      throw new NotFoundException("Factura POS no encontrada");
    }

    const isStaff = ["super_admin", "admin", "cashier"].includes(session.role);
    if (
      !isStaff &&
      invoice.customerEmail.toLowerCase() !== session.email.toLowerCase()
    ) {
      throw new ForbiddenException("No tienes acceso a esta factura");
    }

    const tenant =
      db.tenants.find((t) => t.id === invoice.tenantId) ?? db.tenants[0];
    const pdfBytes = await this.pdfService.generatePosInvoicePdf(
      invoice,
      tenant
    );

    return {
      filename: `Factura-${invoice.invoiceNumber}.pdf`,
      buffer: Buffer.from(pdfBytes),
    };
  }

  async sendInvoiceByEmail(
    session: SessionPayload,
    id: string,
    body: unknown
  ) {
    const parsed = emailPayloadSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || "Correo inválido"
      );
    }

    const db = this.store.read();
    const invoice = db.invoices.find(
      (inv) => inv.id === id && inv.tenantId === session.tenantId
    );
    if (!invoice) {
      throw new NotFoundException("Factura no encontrada");
    }

    const tenant =
      db.tenants.find((t) => t.id === invoice.tenantId) ?? db.tenants[0];
    const pdfBytes = await this.pdfService.generatePosInvoicePdf(
      invoice,
      tenant
    );
    const mailRes = await this.mailService.sendInvoiceEmail({
      to: parsed.data.email,
      invoice,
      tenant,
      pdfBytes,
    });

    this.store.mutate((state) => {
      const inv = state.invoices.find((i) => i.id === id);
      if (inv && !inv.emailedTo.includes(parsed.data.email)) {
        inv.emailedTo.push(parsed.data.email);
      }
      state.sentEmails.unshift({
        id: this.store.generateId("mail"),
        to: parsed.data.email,
        subject: mailRes.subject,
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        htmlPreview: mailRes.htmlPreview,
        deliveryMode: mailRes.deliveryMode,
        sentAt: new Date().toISOString(),
      });
    });

    return {
      ok: true,
      sentTo: parsed.data.email,
      deliveryMode: mailRes.deliveryMode,
      message: `Factura ${invoice.invoiceNumber} compartida exitosamente a ${parsed.data.email}.`,
    };
  }
}
