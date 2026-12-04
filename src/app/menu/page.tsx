import type { Metadata } from "next";
import { CustomerMenuView } from "@/features/menu/CustomerMenuView";

export const metadata: Metadata = {
  title: "Carta Digital y Turnos en Vivo | ServiGastro",
  description:
    "Explora la carta digital organizada por categorías, realiza pedidos con pago en efectivo físico, sigue tu turno en vivo y consulta tus facturas POS enviadas al correo.",
};

export default function MenuPage() {
  return <CustomerMenuView />;
}
