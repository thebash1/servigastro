import type { Metadata } from "next";
import { WaiterBoardView } from "@/features/waiter/WaiterBoardView";

export const metadata: Metadata = {
  title: "Meseros · ServiGastro",
  description:
    "Tablero operativo de meseros para recoger pedidos listos en cocina y confirmar entregas en mesa.",
};

export default function WaiterPage() {
  return <WaiterBoardView />;
}
