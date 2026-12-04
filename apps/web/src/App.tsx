import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { HomePage } from "@/pages/HomePage";
import { LoginPage } from "@/pages/LoginPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { TermsPage } from "@/pages/TermsPage";
import { CustomerMenuView } from "@/features/menu/CustomerMenuView";
import { KitchenKDSView } from "@/features/kitchen/KitchenKDSView";
import { WaiterBoardView } from "@/features/waiter/WaiterBoardView";
import { CashierPOSView } from "@/features/cashier/CashierPOSView";
import { AdminDashboardView } from "@/features/admin/AdminDashboardView";

export function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/menu" element={<CustomerMenuView />} />
        <Route path="/kitchen" element={<KitchenKDSView />} />
        <Route path="/waiter" element={<WaiterBoardView />} />
        <Route path="/cashier" element={<CashierPOSView />} />
        <Route path="/admin" element={<AdminDashboardView />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
