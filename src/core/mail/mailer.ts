import nodemailer from "nodemailer";
import { env, hasSmtpConfig } from "@/core/config/env";
import type { Invoice, Tenant } from "@/core/db/types";
import { formatCOP, formatDateTimeCO } from "@/core/utils/format";

export interface SendInvoiceEmailParams {
  to: string;
  invoice: Invoice;
  tenant: Tenant;
  pdfBytes?: Uint8Array;
}

export interface SendInvoiceEmailResult {
  deliveryMode: "smtp" | "local_outbox";
  subject: string;
  htmlPreview: string;
}

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  invoiceNumber: string;
  pdfBytes?: Uint8Array;
}

export interface MailStrategy {
  readonly deliveryMode: "smtp" | "local_outbox";
  send(message: MailMessage): Promise<SendInvoiceEmailResult>;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getDianStatusLabel(status: Invoice["dianStatus"]): string {
  switch (status) {
    case "accepted":
      return "Validada ante DIAN";
    case "queued":
      return "En cola de transmisión DIAN";
    case "generated_local":
    default:
      return "Documento POS generado localmente (contingencia / modo local)";
  }
}

/**
 * Strategy Pattern: Real SMTP email delivery via Nodemailer (with optional PDF attachment).
 */
export class SmtpMailStrategy implements MailStrategy {
  readonly deliveryMode = "smtp" as const;

  async send(message: MailMessage): Promise<SendInvoiceEmailResult> {
    const transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });

    await transporter.sendMail({
      from: env.smtpFrom,
      to: message.to,
      subject: message.subject,
      html: message.html,
      attachments: message.pdfBytes
        ? [
            {
              filename: `${message.invoiceNumber}.pdf`,
              content: Buffer.from(message.pdfBytes),
              contentType: "application/pdf",
            },
          ]
        : undefined,
    });

    return {
      deliveryMode: this.deliveryMode,
      subject: message.subject,
      htmlPreview: message.html,
    };
  }
}

/**
 * Strategy Pattern: Local outbox fallback that always succeeds and exposes the
 * rendered HTML preview for ServiGastro's built-in invoice inbox.
 */
export class LocalOutboxMailStrategy implements MailStrategy {
  readonly deliveryMode = "local_outbox" as const;

  async send(message: MailMessage): Promise<SendInvoiceEmailResult> {
    return {
      deliveryMode: this.deliveryMode,
      subject: message.subject,
      htmlPreview: message.html,
    };
  }
}

/**
 * Generates a crisp, branded ServiGastro HTML POS receipt ready for email clients
 * and the built-in invoice inbox preview.
 */
export function buildInvoiceEmailHtml(invoice: Invoice, tenant: Tenant): string {
  const formattedDate = formatDateTimeCO(invoice.createdAt);
  const taxPercent = Math.round((tenant.settings.taxRate || 0) * 100);
  const dianLabel = getDianStatusLabel(invoice.dianStatus);

  const itemRowsHtml = invoice.items
    .map((item) => {
      const notesHtml = item.notes
        ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">Nota: ${escapeHtml(item.notes)}</div>`
        : "";
      return `
        <tr>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-size:13px;">
            <div style="font-weight:600;">${escapeHtml(item.productName)}</div>
            ${notesHtml}
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:center;color:#334155;font-size:13px;">
            ${item.quantity}
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;color:#334155;font-size:13px;white-space:nowrap;">
            ${escapeHtml(formatCOP(item.unitPrice))}
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;text-align:right;color:#0f172a;font-weight:600;font-size:13px;white-space:nowrap;">
            ${escapeHtml(formatCOP(item.subtotal))}
          </td>
        </tr>`;
    })
    .join("");

  const discountRowHtml =
    invoice.discount > 0
      ? `
        <tr>
          <td style="padding:4px 0;color:#475569;font-size:13px;">Descuento</td>
          <td style="padding:4px 0;text-align:right;color:#059669;font-size:13px;font-weight:600;">
            -${escapeHtml(formatCOP(invoice.discount))}
          </td>
        </tr>`
      : "";

  return `<!DOCTYPE html>
<html lang="es-CO">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Factura POS ${escapeHtml(invoice.invoiceNumber)} - ${escapeHtml(tenant.name)}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 4px 16px rgba(15,23,42,0.06);">
    <!-- Header -->
    <tr>
      <td style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);padding:24px 28px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#f59e0b;font-weight:700;">
          Comprobante POS Electrónico · ServiGastro
        </div>
        <h1 style="margin:6px 0 4px;font-size:22px;line-height:1.25;color:#ffffff;">
          ${escapeHtml(tenant.name)}
        </h1>
        <div style="font-size:13px;color:#cbd5e1;line-height:1.5;">
          NIT: <strong>${escapeHtml(tenant.nit)}</strong><br />
          ${escapeHtml(tenant.address)} · ${escapeHtml(tenant.city)}<br />
          Tel: ${escapeHtml(tenant.phone)} · ${escapeHtml(tenant.email)}
        </div>
      </td>
    </tr>

    <!-- Invoice & Turn Banner -->
    <tr>
      <td style="padding:18px 28px;background-color:#fffbeb;border-bottom:1px solid #fde68a;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="vertical-align:top;">
              <div style="font-size:11px;text-transform:uppercase;color:#92400e;font-weight:700;">
                Factura POS
              </div>
              <div style="font-size:18px;font-weight:800;color:#78350f;margin-top:2px;">
                ${escapeHtml(invoice.invoiceNumber)}
              </div>
            </td>
            <td style="text-align:center;vertical-align:top;">
              <div style="font-size:11px;text-transform:uppercase;color:#92400e;font-weight:700;">
                Turno de Pedido
              </div>
              <div style="font-size:18px;font-weight:800;color:#b45309;margin-top:2px;">
                Turno #${invoice.turnNumber}
              </div>
            </td>
            <td style="text-align:right;vertical-align:top;">
              <div style="font-size:11px;text-transform:uppercase;color:#92400e;font-weight:700;">
                Fecha y Hora
              </div>
              <div style="font-size:13px;font-weight:600;color:#78350f;margin-top:4px;">
                ${escapeHtml(formattedDate)}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Customer Details -->
    <tr>
      <td style="padding:20px 28px 12px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
          <tr>
            <td style="padding:12px 16px;font-size:13px;line-height:1.6;">
              <div><strong style="color:#475569;">Cliente:</strong> ${escapeHtml(invoice.customerName)}</div>
              <div><strong style="color:#475569;">Correo:</strong> ${escapeHtml(invoice.customerEmail)}</div>
              <div><strong style="color:#475569;">Medio de pago:</strong> Efectivo (Dinero Físico)</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Items Table -->
    <tr>
      <td style="padding:12px 28px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
          <thead>
            <tr style="background-color:#f1f5f9;">
              <th style="padding:10px 8px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#475569;border-bottom:2px solid #cbd5e1;">
                Descripción
              </th>
              <th style="padding:10px 8px;text-align:center;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#475569;border-bottom:2px solid #cbd5e1;">
                Cant.
              </th>
              <th style="padding:10px 8px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#475569;border-bottom:2px solid #cbd5e1;">
                Unitario
              </th>
              <th style="padding:10px 8px;text-align:right;font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#475569;border-bottom:2px solid #cbd5e1;">
                Subtotal
              </th>
            </tr>
          </thead>
          <tbody>
            ${itemRowsHtml}
          </tbody>
        </table>
      </td>
    </tr>

    <!-- Totals & Cash Summary -->
    <tr>
      <td style="padding:8px 28px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:2px solid #0f172a;padding-top:12px;">
          <tr>
            <td style="padding:4px 0;color:#475569;font-size:13px;">Subtotal</td>
            <td style="padding:4px 0;text-align:right;color:#0f172a;font-size:13px;">
              ${escapeHtml(formatCOP(invoice.subtotal))}
            </td>
          </tr>
          <tr>
            <td style="padding:4px 0;color:#475569;font-size:13px;">
              Impoconsumo / IVA (${taxPercent}%)
            </td>
            <td style="padding:4px 0;text-align:right;color:#0f172a;font-size:13px;">
              ${escapeHtml(formatCOP(invoice.tax))}
            </td>
          </tr>
          ${discountRowHtml}
          <tr>
            <td style="padding:10px 0 6px;font-size:16px;font-weight:800;color:#0f172a;border-top:1px dashed #cbd5e1;">
              TOTAL PAGADO (COP)
            </td>
            <td style="padding:10px 0 6px;text-align:right;font-size:18px;font-weight:800;color:#0f172a;border-top:1px dashed #cbd5e1;">
              ${escapeHtml(formatCOP(invoice.total))}
            </td>
          </tr>
          <tr>
            <td style="padding:3px 0;color:#475569;font-size:13px;">Efectivo recibido</td>
            <td style="padding:3px 0;text-align:right;color:#0f172a;font-size:13px;font-weight:600;">
              ${escapeHtml(formatCOP(invoice.cashReceived))}
            </td>
          </tr>
          <tr>
            <td style="padding:3px 0;color:#475569;font-size:13px;">Cambio entregado</td>
            <td style="padding:3px 0;text-align:right;color:#059669;font-size:13px;font-weight:700;">
              ${escapeHtml(formatCOP(invoice.cashChange))}
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- DIAN Notice -->
    <tr>
      <td style="padding:0 28px 20px;">
        <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #0ea5e9;border-radius:6px;padding:12px 14px;font-size:11px;color:#475569;line-height:1.55;">
          <strong style="color:#0f172a;">Información Tributaria / DIAN</strong><br />
          ${escapeHtml(tenant.dianResolution)}<br />
          <strong>Estado DIAN:</strong> ${escapeHtml(dianLabel)}<br />
          <strong>Código de verificación (CUFE):</strong>
          <span style="font-family:Consolas,'Courier New',monospace;word-break:break-all;color:#0f172a;">
            ${escapeHtml(invoice.cufeMock)}
          </span>
        </div>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;text-align:center;font-size:11px;color:#64748b;line-height:1.5;">
        Gracias por su compra en <strong>${escapeHtml(tenant.name)}</strong>.<br />
        Emitido por <strong>ServiGastro SaaS</strong> · Desarrollado por <strong>JKA Devs S.A.S.</strong> · Aguachica, Cesar, Colombia.
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Dispatches a POS invoice email using `SmtpMailStrategy` when SMTP is configured,
 * or falls back seamlessly to `LocalOutboxMailStrategy`.
 */
export async function sendInvoiceEmail(
  params: SendInvoiceEmailParams
): Promise<SendInvoiceEmailResult> {
  const { to, invoice, tenant, pdfBytes } = params;
  const subject = `Factura POS ${invoice.invoiceNumber} - ${tenant.name} | ServiGastro`;
  const html = buildInvoiceEmailHtml(invoice, tenant);

  const message: MailMessage = {
    to,
    subject,
    html,
    invoiceNumber: invoice.invoiceNumber,
    pdfBytes,
  };

  if (hasSmtpConfig()) {
    const smtpStrategy = new SmtpMailStrategy();
    try {
      return await smtpStrategy.send(message);
    } catch (error) {
      console.warn(
        "[ServiGastro][Mailer] SMTP delivery failed, falling back to local outbox:",
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  const localStrategy = new LocalOutboxMailStrategy();
  return localStrategy.send(message);
}
