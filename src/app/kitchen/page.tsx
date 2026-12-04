import type { Metadata } from "next";
import { KitchenKDSView } from "@/features/kitchen/KitchenKDSView";

export const metadata: Metadata = {
  title: "Cocina (KDS) · ServiGastro",
  description: "Tablero de comandas en cocina ordenado en FIFO por número de turno.",
};

export default function KitchenPage() {
  return <KitchenKDSView />;
}
