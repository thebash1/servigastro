import { NextRequest, NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import { getSessionFromCookies } from "@/core/security/auth";
import { generatePosInvoicePdf } from "@/core/pdf/pos-invoice-pdf";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const { id } = await context.params;
  const db = dbStore.read();
  const invoice = db.invoices.find(
    (inv) => inv.id === id && inv.tenantId === session.tenantId
  );

  if (!invoice) {
    return NextResponse.json({ error: "Factura POS no encontrada" }, { status: 404 });
  }

  const isStaff = ["super_admin", "admin", "cashier"].includes(session.role);
  if (
    !isStaff &&
    invoice.customerEmail.toLowerCase() !== session.email.toLowerCase()
  ) {
    return NextResponse.json({ error: "No tienes acceso a esta factura" }, { status: 403 });
  }

  const tenant = db.tenants.find((t) => t.id === invoice.tenantId) ?? db.tenants[0];
  const pdfBytes = await generatePosInvoicePdf(invoice, tenant);

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Factura-${invoice.invoiceNumber}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
