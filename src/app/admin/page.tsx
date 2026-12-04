import type { Metadata } from "next";
import { AdminDashboardView } from "@/features/admin/AdminDashboardView";

export const metadata: Metadata = {
  title: "Panel Administrativo | ServiGastro",
  description:
    "Analítica de ventas y gastos, facturación POS, gestión de usuarios, transferencia de Super Admin, carta digital, inventario, planes SaaS y alianzas.",
};

export default function AdminPage() {
  return <AdminDashboardView />;
}
