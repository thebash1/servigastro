import type { Metadata } from "next";
import { CashierPOSView } from "@/features/cashier/CashierPOSView";

export const metadata: Metadata = {
  title: "Caja POS (Solo Efectivo) · ServiGastro",
  description:
    "Cobro exclusivo en dinero físico, turnos de caja, arqueo y facturación POS en PDF y correo.",
};

export default function CashierPage() {
  return <CashierPOSView />;
}
