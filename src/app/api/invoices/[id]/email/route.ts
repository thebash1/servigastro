import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbStore } from "@/core/db/store";
import { getSessionFromCookies } from "@/core/security/auth";
import { generatePosInvoicePdf } from "@/core/pdf/pos-invoice-pdf";
import { sendInvoiceEmail } from "@/core/mail/mailer";

const emailPayloadSchema = z.object({
  email: z.string().trim().email("Correo electrónico destino inválido"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json().catch(() => ({}));
  const parsed = emailPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Correo inválido" },
      { status: 400 }
    );
  }

  const db = dbStore.read();
  const invoice = db.invoices.find(
    (inv) => inv.id === id && inv.tenantId === session.tenantId
  );
  if (!invoice) {
    return NextResponse.json({ error: "Factura no encontrada" }, { status: 404 });
  }

  const tenant = db.tenants.find((t) => t.id === invoice.tenantId) ?? db.tenants[0];
  const pdfBytes = await generatePosInvoicePdf(invoice, tenant);
  const mailRes = await sendInvoiceEmail({
    to: parsed.data.email,
    invoice,
    tenant,
    pdfBytes,
  });

  dbStore.mutate((state) => {
    const inv = state.invoices.find((i) => i.id === id);
    if (inv && !inv.emailedTo.includes(parsed.data.email)) {
      inv.emailedTo.push(parsed.data.email);
    }
    state.sentEmails.unshift({
      id: dbStore.generateId("mail"),
      to: parsed.data.email,
      subject: mailRes.subject,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      htmlPreview: mailRes.htmlPreview,
      deliveryMode: mailRes.deliveryMode,
      sentAt: new Date().toISOString(),
    });
  });

  return NextResponse.json({
    ok: true,
    sentTo: parsed.data.email,
    deliveryMode: mailRes.deliveryMode,
    message: `Factura ${invoice.invoiceNumber} compartida exitosamente a ${parsed.data.email}.`,
  });
}
