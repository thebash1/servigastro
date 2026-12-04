import { NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import { getSessionFromCookies } from "@/core/security/auth";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  }

  const db = dbStore.read();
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

  return NextResponse.json({ invoices, sentEmails });
}
