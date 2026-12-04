"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  Building2,
  Check,
  CheckCircle2,
  Crown,
  Database,
  DollarSign,
  Download,
  Edit3,
  Handshake,
  Layers,
  Loader2,
  Lock,
  Package,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import type {
  AuditLog,
  Branch,
  Expense,
  InventoryMovement,
  Invoice,
  MenuCategory,
  Product,
  PublicUser,
  SponsorAlliance,
  SubscriptionPlanId,
  Tenant,
  UserRole,
} from "@/core/db/types";
import {
  formatCOP,
  formatDateTimeCO,
  MENU_CATEGORIES,
  ROLE_LABELS,
} from "@/core/utils/format";
import {
  ALLIANCE_SPONSORSHIP_INFO,
  type SubscriptionPlanStrategy,
} from "@/features/subscriptions/plans";
import { useAuth } from "@/features/auth/AuthContext";
import { POSInvoiceDialog } from "@/features/invoices/POSInvoiceDialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

// ---------------------------------------------------------------------------
// API Response Types
// ---------------------------------------------------------------------------

interface MonthlySeriesPoint {
  month: string;
  revenue: number;
  salesCount: number;
  expenses: number;
}

interface CategoryBreakdownPoint {
  category: string;
  revenue: number;
  quantity: number;
}

interface AnalyticsResponse {
  plan: SubscriptionPlanStrategy;
  reportsEnabledByPlan: boolean;
  kpis: {
    totalSalesCount: number;
    activeOrdersCount: number;
    totalRevenue: number;
    averageMonthlyRevenue: number;
    totalExpenses: number;
    averageMonthlyExpenses: number;
    netProfit: number;
    averageTicket: number;
  };
  monthlySeries: MonthlySeriesPoint[];
  categoryBreakdown: CategoryBreakdownPoint[];
  invoices: Invoice[];
  recentAuditLogs: AuditLog[];
  cacheMeta: {
    hit: boolean;
    mode: "redis" | "memory_fallback";
  };
}

interface StaffQuota {
  allowed: boolean;
  limit: number | null;
  message?: string;
}

interface OrderQuota {
  allowed: boolean;
  limit: number | null;
  remaining: number | null;
  message?: string;
}

interface UsersResponse {
  users: PublicUser[];
  staffCount: number;
  quota: StaffQuota;
  currentUserRole: UserRole;
  currentUserId: string;
}

interface ExpensesResponse {
  expenses: Expense[];
}

interface InventoryResponse {
  enabledByPlan: boolean;
  planName: string;
  products: Product[];
  lowStockCount: number;
  movements: InventoryMovement[];
}

interface SubscriptionsResponse {
  tenant: Tenant;
  currentPlan: SubscriptionPlanStrategy;
  plans: SubscriptionPlanStrategy[];
  allianceInfo: typeof ALLIANCE_SPONSORSHIP_INFO;
  sponsors: SponsorAlliance[];
  branches: Branch[];
  usage: {
    ordersThisCycle: number;
    orderQuota: OrderQuota;
    activeStaff: number;
    staffQuota: StaffQuota;
  };
}

interface MenuResponse {
  products: Product[];
}

interface FeedbackState {
  type: "success" | "error";
  message: string;
}

type AdminTab =
  | "analytics"
  | "expenses"
  | "users"
  | "inventory"
  | "subscriptions"
  | "sponsors";

type AssignableRole = Exclude<UserRole, "super_admin">;

// ---------------------------------------------------------------------------
// Constants & Pure Formatting Helpers
// ---------------------------------------------------------------------------

const EXPENSE_CATEGORIES: Array<{
  value: Expense["category"];
  label: string;
}> = [
  { value: "insumos", label: "Insumos y materia prima" },
  { value: "nomina", label: "Nómina y personal" },
  { value: "servicios", label: "Servicios públicos" },
  { value: "arriendo", label: "Arriendo" },
  { value: "mantenimiento", label: "Mantenimiento y equipos" },
  { value: "otros", label: "Otros gastos" },
];

const EXPENSE_CATEGORY_LABELS: Record<Expense["category"], string> = {
  insumos: "Insumos",
  nomina: "Nómina",
  servicios: "Servicios",
  arriendo: "Arriendo",
  mantenimiento: "Mantenimiento",
  otros: "Otros",
};

const ASSIGNABLE_ROLES: AssignableRole[] = [
  "admin",
  "cashier",
  "cook",
  "waiter",
  "customer",
];

const MOVEMENT_TYPE_META: Record<
  InventoryMovement["type"],
  { label: string; variant: "success" | "warning" | "destructive" | "secondary" }
> = {
  in: { label: "Entrada", variant: "success" },
  out: { label: "Salida", variant: "destructive" },
  sale_deduction: { label: "Venta POS", variant: "secondary" },
  adjustment: { label: "Ajuste", variant: "warning" },
};

const SPANISH_MONTHS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

function getTodayColombiaDate(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Bogota",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatMonthLabel(yyyyMm: string): string {
  const [year, monthStr] = yyyyMm.split("-");
  const idx = Number(monthStr) - 1;
  if (!year || Number.isNaN(idx) || idx < 0 || idx > 11) {
    return yyyyMm;
  }
  return `${SPANISH_MONTHS[idx]} ${year}`;
}

function getCategoryLabel(categoryId: string): string {
  return (
    MENU_CATEGORIES.find((c) => c.id === categoryId)?.label ?? categoryId
  );
}

function calcPercent(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((value / max) * 100)));
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    cache: "no-store",
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`);
  }
  return data;
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

export function AdminDashboardView() {
  const { user, tenant, loading: authLoading, refresh: refreshAuth } = useAuth();

  const [activeTab, setActiveTab] = React.useState<AdminTab>("analytics");
  const [loadingData, setLoadingData] = React.useState<boolean>(true);
  const [refreshing, setRefreshing] = React.useState<boolean>(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<FeedbackState | null>(null);

  // Domain Datasets
  const [analytics, setAnalytics] = React.useState<AnalyticsResponse | null>(null);
  const [usersData, setUsersData] = React.useState<UsersResponse | null>(null);
  const [expenses, setExpenses] = React.useState<Expense[]>([]);
  const [inventory, setInventory] = React.useState<InventoryResponse | null>(null);
  const [subscriptions, setSubscriptions] =
    React.useState<SubscriptionsResponse | null>(null);
  const [menuProducts, setMenuProducts] = React.useState<Product[]>([]);

  // POS Invoice Modal State
  const [selectedInvoice, setSelectedInvoice] = React.useState<Invoice | null>(
    null
  );
  const [invoiceDialogOpen, setInvoiceDialogOpen] = React.useState(false);

  // Expense Form State
  const [expConcept, setExpConcept] = React.useState("");
  const [expCategory, setExpCategory] =
    React.useState<Expense["category"]>("insumos");
  const [expAmount, setExpAmount] = React.useState("");
  const [expDate, setExpDate] = React.useState<string>(() =>
    getTodayColombiaDate()
  );
  const [expNotes, setExpNotes] = React.useState("");
  const [submittingExpense, setSubmittingExpense] = React.useState(false);
  const [deletingExpenseId, setDeletingExpenseId] = React.useState<string | null>(
    null
  );

  // Create User Form State
  const [newUserName, setNewUserName] = React.useState("");
  const [newUserEmail, setNewUserEmail] = React.useState("");
  const [newUserPassword, setNewUserPassword] = React.useState("");
  const [newUserRole, setNewUserRole] = React.useState<AssignableRole>("waiter");
  const [newUserPhone, setNewUserPhone] = React.useState("");
  const [submittingUser, setSubmittingUser] = React.useState(false);
  const [deletingUserId, setDeletingUserId] = React.useState<string | null>(null);

  // Edit User Modal State
  const [editingUser, setEditingUser] = React.useState<PublicUser | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editPhone, setEditPhone] = React.useState("");
  const [editRole, setEditRole] = React.useState<AssignableRole>("waiter");
  const [editActive, setEditActive] = React.useState(true);
  const [editPassword, setEditPassword] = React.useState("");
  const [savingUserEdit, setSavingUserEdit] = React.useState(false);

  // Transfer Super Admin State
  const [transferTargetId, setTransferTargetId] = React.useState("");
  const [transferReason, setTransferReason] = React.useState(
    "Venta del establecimiento comercial"
  );
  const [transferDialogOpen, setTransferDialogOpen] = React.useState(false);
  const [transferringOwner, setTransferringOwner] = React.useState(false);

  // Create Product Form State
  const [prodName, setProdName] = React.useState("");
  const [prodDesc, setProdDesc] = React.useState("");
  const [prodCategory, setProdCategory] =
    React.useState<MenuCategory>("almuerzos");
  const [prodPrice, setProdPrice] = React.useState("");
  const [prodPrepMinutes, setProdPrepMinutes] = React.useState("15");
  const [prodStock, setProdStock] = React.useState("25");
  const [prodMinStock, setProdMinStock] = React.useState("5");
  const [submittingProduct, setSubmittingProduct] = React.useState(false);
  const [busyProductId, setBusyProductId] = React.useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");

  // Subscriptions & Branches State
  const [changingPlanId, setChangingPlanId] =
    React.useState<SubscriptionPlanId | null>(null);
  const [branchName, setBranchName] = React.useState("");
  const [branchAddress, setBranchAddress] = React.useState("");
  const [branchPhone, setBranchPhone] = React.useState("");
  const [submittingBranch, setSubmittingBranch] = React.useState(false);

  // Sponsors State
  const [sponsorName, setSponsorName] = React.useState("");
  const [sponsorTagline, setSponsorTagline] = React.useState("");
  const [sponsorCategory, setSponsorCategory] = React.useState(
    "Alimentos y Bebidas"
  );
  const [submittingSponsor, setSubmittingSponsor] = React.useState(false);
  const [togglingSponsorId, setTogglingSponsorId] = React.useState<string | null>(
    null
  );

  const isAuthorized =
    Boolean(user) && (user?.role === "admin" || user?.role === "super_admin");

  const showFeedback = React.useCallback(
    (type: "success" | "error", message: string) => {
      setFeedback({ type, message });
    },
    []
  );

  const loadAllData = React.useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setLoadingData(true);
    } else {
      setRefreshing(true);
    }
    setLoadError(null);

    try {
      const [
        analyticsRes,
        usersRes,
        expensesRes,
        inventoryRes,
        subscriptionsRes,
        menuRes,
      ] = await Promise.all([
        fetchJson<AnalyticsResponse>("/api/admin/analytics"),
        fetchJson<UsersResponse>("/api/admin/users"),
        fetchJson<ExpensesResponse>("/api/admin/expenses"),
        fetchJson<InventoryResponse>("/api/admin/inventory"),
        fetchJson<SubscriptionsResponse>("/api/admin/subscriptions"),
        fetchJson<MenuResponse>("/api/menu?all=true"),
      ]);

      setAnalytics(analyticsRes);
      setUsersData(usersRes);
      setExpenses(expensesRes.expenses ?? []);
      setInventory(inventoryRes);
      setSubscriptions(subscriptionsRes);
      setMenuProducts(menuRes.products ?? inventoryRes.products ?? []);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "No se pudo cargar el panel administrativo.";
      setLoadError(msg);
    } finally {
      setLoadingData(false);
      setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    if (!authLoading && isAuthorized) {
      void loadAllData(false);
    } else if (!authLoading) {
      setLoadingData(false);
    }
  }, [authLoading, isAuthorized, loadAllData]);

  // -------------------------------------------------------------------------
  // Handlers: Expenses
  // -------------------------------------------------------------------------

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Math.round(Number(expAmount));
    if (!expConcept.trim() || !Number.isFinite(numericAmount) || numericAmount < 100) {
      showFeedback(
        "error",
        "Ingresa un concepto válido y un monto igual o superior a $ 100 COP."
      );
      return;
    }

    setSubmittingExpense(true);
    setFeedback(null);
    try {
      await fetchJson("/api/admin/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          concept: expConcept.trim(),
          category: expCategory,
          amount: numericAmount,
          date: expDate,
          notes: expNotes.trim() || undefined,
        }),
      });
      setExpConcept("");
      setExpAmount("");
      setExpNotes("");
      showFeedback("success", "Gasto registrado y descontado de la analítica financiera.");
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "Error registrando gasto."
      );
    } finally {
      setSubmittingExpense(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    setDeletingExpenseId(id);
    setFeedback(null);
    try {
      await fetchJson(`/api/admin/expenses?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      showFeedback("success", "Gasto eliminado correctamente.");
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo eliminar el gasto."
      );
    } finally {
      setDeletingExpenseId(null);
    }
  };

  // -------------------------------------------------------------------------
  // Handlers: Users & Super Admin Transfer
  // -------------------------------------------------------------------------

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim() || newUserPassword.length < 6) {
      showFeedback(
        "error",
        "Completa nombre, correo válido y una contraseña de mínimo 6 caracteres."
      );
      return;
    }

    setSubmittingUser(true);
    setFeedback(null);
    try {
      await fetchJson("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newUserName.trim(),
          email: newUserEmail.trim(),
          password: newUserPassword,
          role: newUserRole,
          phone: newUserPhone.trim() || undefined,
        }),
      });
      setNewUserName("");
      setNewUserEmail("");
      setNewUserPassword("");
      setNewUserPhone("");
      showFeedback("success", "Usuario creado correctamente.");
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo crear el usuario."
      );
    } finally {
      setSubmittingUser(false);
    }
  };

  const openEditUserModal = (target: PublicUser) => {
    setEditingUser(target);
    setEditName(target.name);
    setEditPhone(target.phone ?? "");
    setEditRole(target.role === "super_admin" ? "admin" : target.role);
    setEditActive(target.active);
    setEditPassword("");
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    if (editPassword.trim().length > 0 && editPassword.trim().length < 6) {
      showFeedback(
        "error",
        "La nueva contraseña debe tener mínimo 6 caracteres (o dejarse vacía)."
      );
      return;
    }

    setSavingUserEdit(true);
    setFeedback(null);
    try {
      const payload: Record<string, unknown> = {
        id: editingUser.id,
        name: editName.trim(),
        phone: editPhone.trim(),
      };
      if (editingUser.role !== "super_admin") {
        payload.role = editRole;
        payload.active = editActive;
      }
      if (editPassword.trim().length >= 6) {
        payload.password = editPassword.trim();
      }

      await fetchJson("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setEditingUser(null);
      showFeedback("success", "Usuario actualizado correctamente.");
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo actualizar el usuario."
      );
    } finally {
      setSavingUserEdit(false);
    }
  };

  const handleDeleteUser = async (target: PublicUser) => {
    setDeletingUserId(target.id);
    setFeedback(null);
    try {
      await fetchJson(`/api/admin/users?id=${encodeURIComponent(target.id)}`, {
        method: "DELETE",
      });
      showFeedback("success", `Usuario ${target.name} eliminado.`);
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo eliminar el usuario."
      );
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleConfirmSuperAdminTransfer = async () => {
    if (!transferTargetId) {
      showFeedback("error", "Selecciona el usuario que recibirá el rol Super Admin.");
      return;
    }
    setTransferringOwner(true);
    setFeedback(null);
    try {
      const res = await fetchJson<{ ok: boolean; message: string }>(
        "/api/admin/users",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "transfer_super_admin",
            targetUserId: transferTargetId,
            reason:
              transferReason.trim() || "Transferencia por venta del restaurante",
          }),
        }
      );
      setTransferDialogOpen(false);
      setTransferTargetId("");
      showFeedback("success", res.message);
      await refreshAuth();
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error
          ? err.message
          : "No se pudo transferir el rol Super Admin."
      );
    } finally {
      setTransferringOwner(false);
    }
  };

  // -------------------------------------------------------------------------
  // Handlers: Menu & Inventory
  // -------------------------------------------------------------------------

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Math.round(Number(prodPrice));
    const numericPrep = Math.max(1, Math.round(Number(prodPrepMinutes) || 10));
    const numericStock = Math.max(0, Math.round(Number(prodStock) || 0));
    const numericMinStock = Math.max(0, Math.round(Number(prodMinStock) || 0));

    if (!prodName.trim() || prodDesc.trim().length < 2 || numericPrice < 500) {
      showFeedback(
        "error",
        "Completa nombre, descripción (mín. 2 caracteres) y precio desde $ 500 COP."
      );
      return;
    }

    setSubmittingProduct(true);
    setFeedback(null);
    try {
      await fetchJson("/api/menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: prodName.trim(),
          description: prodDesc.trim(),
          category: prodCategory,
          price: numericPrice,
          prepMinutes: numericPrep,
          available: true,
          stockQuantity: numericStock,
          minStock: numericMinStock,
        }),
      });
      setProdName("");
      setProdDesc("");
      setProdPrice("");
      setProdPrepMinutes("15");
      setProdStock("25");
      setProdMinStock("5");
      showFeedback("success", "Producto agregado a la carta digital e inventario.");
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo crear el producto."
      );
    } finally {
      setSubmittingProduct(false);
    }
  };

  const handleToggleProductAvailability = async (product: Product) => {
    setBusyProductId(product.id);
    setFeedback(null);
    try {
      await fetchJson("/api/menu", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: product.id,
          available: !product.available,
        }),
      });
      showFeedback(
        "success",
        `${product.name} ahora está ${!product.available ? "disponible" : "oculto"} en la carta.`
      );
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo cambiar la disponibilidad."
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleQuickStockAdjust = async (
    product: Product,
    type: "in" | "out",
    quantityDelta: number
  ) => {
    setBusyProductId(product.id);
    setFeedback(null);
    try {
      await fetchJson("/api/admin/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          type,
          quantityDelta,
          reason:
            type === "in"
              ? `Entrada rápida (+${quantityDelta} uds) desde panel admin`
              : `Salida manual (-${quantityDelta} ud) desde panel admin`,
        }),
      });
      showFeedback(
        "success",
        `Stock actualizado para ${product.name} (${type === "in" ? `+${quantityDelta}` : `-${quantityDelta}`}).`
      );
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo ajustar el inventario."
      );
    } finally {
      setBusyProductId(null);
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    setBusyProductId(product.id);
    setFeedback(null);
    try {
      await fetchJson(`/api/menu?id=${encodeURIComponent(product.id)}`, {
        method: "DELETE",
      });
      showFeedback("success", `Producto "${product.name}" eliminado de la carta.`);
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo eliminar el producto."
      );
    } finally {
      setBusyProductId(null);
    }
  };

  // -------------------------------------------------------------------------
  // Handlers: Subscriptions, Branches & Sponsors
  // -------------------------------------------------------------------------

  const handleChangePlan = async (planId: SubscriptionPlanId) => {
    setChangingPlanId(planId);
    setFeedback(null);
    try {
      const res = await fetchJson<{ currentPlan: SubscriptionPlanStrategy }>(
        "/api/admin/subscriptions",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "change_plan", planId }),
        }
      );
      showFeedback(
        "success",
        `Plan actualizado a ${res.currentPlan.name}. Límites y módulos sincronizados.`
      );
      await refreshAuth();
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo cambiar de plan."
      );
    } finally {
      setChangingPlanId(null);
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim() || !branchAddress.trim()) {
      showFeedback(
        "error",
        "Indica el nombre y la dirección de la nueva sucursal."
      );
      return;
    }

    setSubmittingBranch(true);
    setFeedback(null);
    try {
      await fetchJson("/api/admin/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_branch",
          name: branchName.trim(),
          address: branchAddress.trim(),
          phone: branchPhone.trim(),
        }),
      });
      setBranchName("");
      setBranchAddress("");
      setBranchPhone("");
      showFeedback("success", "Nueva sucursal registrada correctamente.");
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo crear la sucursal."
      );
    } finally {
      setSubmittingBranch(false);
    }
  };

  const handleToggleSponsor = async (sponsor: SponsorAlliance) => {
    setTogglingSponsorId(sponsor.id);
    setFeedback(null);
    try {
      await fetchJson("/api/admin/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_sponsor",
          sponsorId: sponsor.id,
        }),
      });
      showFeedback(
        "success",
        `Alianza con ${sponsor.providerName} ${sponsor.active ? "pausada" : "activada"}.`
      );
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo actualizar la alianza."
      );
    } finally {
      setTogglingSponsorId(null);
    }
  };

  const handleAddSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sponsorName.trim() || !sponsorTagline.trim()) {
      showFeedback(
        "error",
        "Ingresa el nombre del proveedor y el mensaje promocional."
      );
      return;
    }

    setSubmittingSponsor(true);
    setFeedback(null);
    try {
      await fetchJson("/api/admin/subscriptions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_sponsor",
          providerName: sponsorName.trim(),
          tagline: sponsorTagline.trim(),
          category: sponsorCategory.trim() || "Proveedores",
        }),
      });
      setSponsorName("");
      setSponsorTagline("");
      showFeedback(
        "success",
        "Proveedor patrocinador registrado en la red de alianzas ServiGastro."
      );
      await loadAllData(true);
    } catch (err) {
      showFeedback(
        "error",
        err instanceof Error ? err.message : "No se pudo crear el patrocinio."
      );
    } finally {
      setSubmittingSponsor(false);
    }
  };

  // -------------------------------------------------------------------------
  // Auth Guard Render States
  // -------------------------------------------------------------------------

  if (authLoading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-7xl items-center justify-center px-4 py-12">
        <div className="flex flex-col items-center gap-3 text-zinc-500">
          <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
          <p className="text-sm font-medium">Verificando credenciales de administración…</p>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto flex min-h-[65vh] max-w-lg items-center justify-center px-4 py-12">
        <Card className="w-full">
          <CardHeader className="space-y-3 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <CardTitle className="text-lg font-semibold tracking-[-0.015em] text-zinc-950">
              Acceso exclusivo para Administración y Super Admin
            </CardTitle>
            <CardDescription className="text-zinc-500">
              {user
                ? `Tu sesión actual corresponde al rol "${ROLE_LABELS[user.role]}" (${user.email}). Inicia sesión con una cuenta administrativa para gestionar ventas, gastos, usuarios y suscripciones.`
                : "Inicia sesión con una cuenta de Administrador o Super Admin para ingresar al centro de control de ServiGastro."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border border-zinc-200/90 bg-zinc-50/80 p-3.5 text-sm text-zinc-700 space-y-2">
              <p className="text-xs font-semibold text-zinc-900 flex items-center gap-2">
                <Crown className="h-3.5 w-3.5 text-amber-600" />
                Cuentas administrativas disponibles en el entorno demo:
              </p>
              <ul className="space-y-1 text-xs font-mono text-zinc-600">
                <li>
                  • Super Admin (Propietario):{" "}
                  <strong className="text-zinc-950">superadmin@servigastro.co</strong>
                </li>
                <li>
                  • Administrador:{" "}
                  <strong className="text-zinc-950">admin@servigastro.co</strong>
                </li>
              </ul>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button asChild className="w-full sm:w-auto">
              <Link href="/login">Ir a Iniciar Sesión</Link>
            </Button>
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link href="/">Volver al Inicio</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  // -------------------------------------------------------------------------
  // Derived Metrics for Render
  // -------------------------------------------------------------------------

  const activeTenantName =
    subscriptions?.tenant?.name ?? tenant?.name ?? "Brasa & Sazón Resto-Bar";
  const activePlan = subscriptions?.currentPlan ?? analytics?.plan ?? null;
  const currentUserIsSuperAdmin = user?.role === "super_admin";

  const monthlySeries = analytics?.monthlySeries ?? [];
  const maxMonthlyBarValue = Math.max(
    1,
    ...monthlySeries.flatMap((m) => [m.revenue, m.expenses])
  );

  const categoryBreakdown = analytics?.categoryBreakdown ?? [];
  const totalCategoryRevenue = Math.max(
    1,
    categoryBreakdown.reduce((acc, c) => acc + c.revenue, 0)
  );

  const allUsers = usersData?.users ?? [];
  const transferCandidates = allUsers.filter(
    (u) => u.active && u.id !== user?.id
  );
  const currentSuperAdminUser = allUsers.find((u) => u.role === "super_admin");
  const selectedTransferUser = transferCandidates.find(
    (u) => u.id === transferTargetId
  );

  const filteredProducts =
    categoryFilter === "all"
      ? menuProducts
      : menuProducts.filter((p) => p.category === categoryFilter);

  const sponsors = subscriptions?.sponsors ?? [];
  const activeSponsorsCount = sponsors.filter((s) => s.active).length;
  const allianceAnnualFee =
    subscriptions?.allianceInfo?.annualPriceCop ??
    ALLIANCE_SPONSORSHIP_INFO.annualPriceCop;
  const projectedAllianceAnnualRevenue = activeSponsorsCount * allianceAnnualFee;

  // -------------------------------------------------------------------------
  // Dashboard UI
  // -------------------------------------------------------------------------

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Top Executive Header */}
      <div className="flex flex-col gap-4 border-b border-zinc-200/90 pb-5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5 min-w-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950 truncate">
            Panel Administrativo · {activeTenantName}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <Badge variant="outline" className="text-zinc-700 font-medium">
              {currentUserIsSuperAdmin ? (
                <Crown className="h-3 w-3 text-amber-600" />
              ) : (
                <ShieldCheck className="h-3 w-3 text-zinc-500" />
              )}
              {user ? ROLE_LABELS[user.role] : "Administrador"}
            </Badge>
            {activePlan && (
              <Badge variant="secondary">
                <Sparkles className="h-3 w-3 text-zinc-500" />
                {activePlan.name}
              </Badge>
            )}
            <span className="hidden sm:inline text-zinc-300">·</span>
            <span className="text-zinc-500">
              Control integral de ventas en efectivo, facturación POS, gastos, equipo, carta digital, inventario y suscripción SaaS.
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {analytics?.cacheMeta && (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200/90 bg-zinc-100/80 px-2.5 py-1.5 font-mono text-[11px] text-zinc-600">
              <span
                className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                  analytics.cacheMeta.hit ? "bg-emerald-500" : "bg-zinc-400"
                }`}
              />
              <Database className="h-3 w-3 text-zinc-400" />
              <span>
                Caché: {analytics.cacheMeta.hit ? "HIT" : "MISS"} ·{" "}
                {analytics.cacheMeta.mode}
              </span>
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadAllData(true)}
            disabled={refreshing || loadingData}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-zinc-500 ${refreshing ? "animate-spin" : ""}`}
            />
            {refreshing ? "Actualizando…" : "Actualizar datos"}
          </Button>
        </div>
      </div>

      {/* Global Feedback Alert */}
      {feedback && (
        <Alert
          variant={feedback.type === "success" ? "success" : "destructive"}
          className="flex items-center justify-between gap-4"
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
            )}
            <AlertDescription className="text-xs sm:text-sm font-medium">
              {feedback.message}
            </AlertDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setFeedback(null)}
            className="h-7 px-2 text-xs shrink-0"
          >
            Ocultar
          </Button>
        </Alert>
      )}

      {/* Initial Loading / Error States */}
      {loadingData ? (
        <Card className="p-12">
          <div className="flex flex-col items-center justify-center gap-3 text-zinc-500">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-400" />
            <p className="text-sm font-medium">
              Cargando analítica financiera, inventario, usuarios y suscripción…
            </p>
          </div>
        </Card>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Error cargando el panel administrativo</AlertTitle>
          <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{loadError}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadAllData(false)}
            >
              Reintentar
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as AdminTab)}
          className="space-y-6"
        >
          {/* Responsive Scrollable TabsList */}
          <div className="w-full overflow-x-auto pb-1">
            <TabsList className="inline-flex min-w-max flex-nowrap gap-0.5">
              <TabsTrigger value="analytics" className="gap-1.5">
                <BarChart3 className="h-3.5 w-3.5" />
                Ventas y Finanzas
              </TabsTrigger>
              <TabsTrigger value="expenses" className="gap-1.5">
                <Wallet className="h-3.5 w-3.5" />
                Gastos
                <Badge
                  variant="secondary"
                  className="ml-0.5 text-[10px] px-1.5 py-0 tabular-nums"
                >
                  {expenses.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="users" className="gap-1.5">
                <Users className="h-3.5 w-3.5" />
                Usuarios y Super Admin
              </TabsTrigger>
              <TabsTrigger value="inventory" className="gap-1.5">
                <Package className="h-3.5 w-3.5" />
                Carta e Inventario
                {(inventory?.lowStockCount ?? 0) > 0 && (
                  <Badge
                    variant="warning"
                    className="ml-0.5 text-[10px] px-1.5 py-0 tabular-nums"
                  >
                    {inventory?.lowStockCount} bajo
                  </Badge>
                )}
              </TabsTrigger>
              <TabsTrigger value="subscriptions" className="gap-1.5">
                <Store className="h-3.5 w-3.5" />
                Suscripciones y Sucursales
              </TabsTrigger>
              <TabsTrigger value="sponsors" className="gap-1.5">
                <Handshake className="h-3.5 w-3.5" />
                Alianzas y Patrocinios
              </TabsTrigger>
            </TabsList>
          </div>

          {/* =============================================================== */}
          {/* TAB 1: VENTAS Y FINANZAS                                        */}
          {/* =============================================================== */}
          <TabsContent value="analytics" className="space-y-6">
            {/* Cache Status + Plan Report Notice */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">
                  Resumen Ejecutivo de Ventas, Ingresos y Gastos
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Métricas consolidadas en pesos colombianos (COP) para pagos en dinero físico.
                </p>
              </div>
              {analytics?.cacheMeta && (
                <div className="inline-flex items-center gap-2 rounded-md border border-zinc-200/90 bg-zinc-100/80 px-2.5 py-1 font-mono text-[11px] text-zinc-600 self-start sm:self-auto">
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      analytics.cacheMeta.hit ? "bg-emerald-500" : "bg-zinc-400"
                    }`}
                  />
                  <Database className="h-3 w-3 text-zinc-400" />
                  <span>Redis Cache:</span>
                  <span
                    className={`font-semibold ${
                      analytics.cacheMeta.hit ? "text-emerald-700" : "text-zinc-700"
                    }`}
                  >
                    {analytics.cacheMeta.hit ? "HIT" : "MISS"}
                  </span>
                  <span className="text-zinc-400">
                    ({analytics.cacheMeta.mode})
                  </span>
                </div>
              )}
            </div>

            {analytics && !analytics.reportsEnabledByPlan && (
              <Alert variant="warning">
                <Lock className="h-4 w-4" />
                <AlertTitle>
                  Reportes avanzados recomendados en Plan Pro o Premium
                </AlertTitle>
                <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Tu plan actual ({analytics.plan.name}) incluye vista básica. Actualiza a Plan Pro o Premium para desbloquear reportes completos e inventario automático.
                  </span>
                  <Button
                    size="sm"
                    variant="default"
                    onClick={() => setActiveTab("subscriptions")}
                  >
                    Ver Planes
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {/* 6 KPI Cards */}
            {analytics && (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {/* 1. Total de Ventas Actualmente */}
                <Card className="p-4 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-500">
                      Total de Ventas Actualmente
                    </span>
                    <Receipt className="h-4 w-4 text-zinc-400 shrink-0" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
                        {analytics.kpis.totalSalesCount}
                      </span>
                      <Badge variant="warning" className="tabular-nums">
                        {analytics.kpis.activeOrdersCount} pedidos activos
                      </Badge>
                    </div>
                    <p className="text-xs text-zinc-500 tabular-nums">
                      Ticket promedio: {formatCOP(analytics.kpis.averageTicket)}
                    </p>
                  </div>
                </Card>

                {/* 2. Ingresos Obtenidos */}
                <Card className="p-4 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-500">
                      Ingresos Obtenidos
                    </span>
                    <DollarSign className="h-4 w-4 text-zinc-400 shrink-0" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-2xl font-semibold tracking-tight tabular-nums text-emerald-700">
                      {formatCOP(analytics.kpis.totalRevenue)}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Acumulado de ventas cobradas en efectivo POS
                    </p>
                  </div>
                </Card>

                {/* 3. Promedio de Venta Mensual */}
                <Card className="p-4 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-500">
                      Promedio de Venta Mensual
                    </span>
                    <TrendingUp className="h-4 w-4 text-zinc-400 shrink-0" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
                      {formatCOP(analytics.kpis.averageMonthlyRevenue)}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Promedio mensual sobre meses con ventas registradas
                    </p>
                  </div>
                </Card>

                {/* 4. Valor de Gastos */}
                <Card className="p-4 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-500">
                      Valor de Gastos
                    </span>
                    <Wallet className="h-4 w-4 text-zinc-400 shrink-0" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
                      {formatCOP(analytics.kpis.totalExpenses)}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Total acumulado de egresos operativos registrados
                    </p>
                  </div>
                </Card>

                {/* 5. Promedio de Gastos Mensuales */}
                <Card className="p-4 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-500">
                      Promedio de Gastos Mensuales
                    </span>
                    <TrendingDown className="h-4 w-4 text-zinc-400 shrink-0" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
                      {formatCOP(analytics.kpis.averageMonthlyExpenses)}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Egreso mensual promedio de operación del local
                    </p>
                  </div>
                </Card>

                {/* 6. Utilidad Neta */}
                <Card className="p-4 flex flex-col justify-between gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-zinc-500">
                      Utilidad Neta
                    </span>
                    <BarChart3 className="h-4 w-4 text-zinc-400 shrink-0" />
                  </div>
                  <div className="space-y-1">
                    <p
                      className={`text-2xl font-semibold tracking-tight tabular-nums ${
                        analytics.kpis.netProfit >= 0
                          ? "text-emerald-700"
                          : "text-red-600"
                      }`}
                    >
                      {formatCOP(analytics.kpis.netProfit)}
                    </p>
                    <p className="text-xs text-zinc-500">
                      Ingresos obtenidos menos valor total de gastos
                    </p>
                  </div>
                </Card>
              </div>
            )}

            {/* Pure Tailwind Visual Charts: Monthly Comparison + Category Breakdown */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Ingresos vs Gastos por Mes */}
              <Card className="lg:col-span-7">
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-4">
                  <div>
                    <CardTitle className="text-sm font-semibold text-zinc-900">
                      Ingresos vs. Gastos por Mes
                    </CardTitle>
                    <CardDescription>
                      Comparativa visual mensual de flujo de caja en COP
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-zinc-600">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-[2px] bg-[#3B86FA]" />
                      Ingresos
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-[2px] bg-zinc-300" />
                      Gastos
                    </span>
                  </div>
                </CardHeader>
                <CardContent>
                  {monthlySeries.length === 0 ? (
                    <p className="py-10 text-center text-xs text-zinc-500">
                      Aún no hay series mensuales registradas.
                    </p>
                  ) : (
                    <div className="space-y-5">
                      {/* Vertical Grouped Bars on md+, Clean Stacked Bars on mobile */}
                      <div className="relative">
                        {/* Subtle desktop hairline gridlines */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none hidden md:flex flex-col justify-between absolute inset-x-0 top-4 h-40"
                        >
                          <div className="border-t border-dashed border-zinc-100 w-full" />
                          <div className="border-t border-dashed border-zinc-100 w-full" />
                          <div className="border-t border-dashed border-zinc-100 w-full" />
                        </div>

                        <div className="relative grid grid-cols-1 gap-3 sm:grid-cols-2 md:flex md:items-end md:justify-around md:gap-4 md:h-56 md:pt-4 md:border-b md:border-zinc-200">
                          {monthlySeries.map((item) => {
                            const revPct = calcPercent(
                              item.revenue,
                              maxMonthlyBarValue
                            );
                            const expPct = calcPercent(
                              item.expenses,
                              maxMonthlyBarValue
                            );

                            return (
                              <div
                                key={item.month}
                                className="flex flex-col gap-2 rounded-md border border-zinc-200/80 bg-zinc-50/50 p-3 md:flex-1 md:border-0 md:bg-transparent md:p-0 md:items-center md:h-full md:justify-end"
                              >
                                {/* Desktop Vertical Bars */}
                                <div className="hidden md:flex items-end justify-center gap-1.5 h-40 w-full">
                                  <div className="flex flex-col items-center justify-end h-full w-7 group">
                                    <span className="text-[10px] font-mono tabular-nums font-medium text-[#2563EB] mb-1 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                      {formatCOP(item.revenue)}
                                    </span>
                                    <div
                                      className="w-full rounded-t-[3px] bg-[#3B86FA] transition-colors duration-200 hover:bg-[#2563EB]"
                                      style={{
                                        height: `${Math.max(item.revenue > 0 ? 6 : 2, revPct)}%`,
                                      }}
                                      title={`Ingresos ${formatMonthLabel(item.month)}: ${formatCOP(item.revenue)}`}
                                    />
                                  </div>
                                  <div className="flex flex-col items-center justify-end h-full w-7 group">
                                    <span className="text-[10px] font-mono tabular-nums font-medium text-zinc-600 mb-1 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                      {formatCOP(item.expenses)}
                                    </span>
                                    <div
                                      className="w-full rounded-t-[3px] bg-zinc-300 transition-colors duration-200 hover:bg-zinc-400"
                                      style={{
                                        height: `${Math.max(item.expenses > 0 ? 6 : 2, expPct)}%`,
                                      }}
                                      title={`Gastos ${formatMonthLabel(item.month)}: ${formatCOP(item.expenses)}`}
                                    />
                                  </div>
                                </div>

                                {/* Mobile Horizontal Bars */}
                                <div className="space-y-1.5 md:hidden">
                                  <div className="flex justify-between text-xs font-medium text-zinc-900">
                                    <span>{formatMonthLabel(item.month)}</span>
                                    <span className="text-zinc-500 tabular-nums">
                                      {item.salesCount} ventas
                                    </span>
                                  </div>
                                  <div className="space-y-1">
                                    <div className="flex items-center justify-between text-[11px]">
                                      <span className="text-zinc-500">Ingresos</span>
                                      <span className="font-mono tabular-nums font-medium text-[#2563EB]">
                                        {formatCOP(item.revenue)}
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-[#3B86FA]"
                                        style={{ width: `${revPct}%` }}
                                      />
                                    </div>
                                    <div className="flex items-center justify-between text-[11px] pt-1">
                                      <span className="text-zinc-500">Gastos</span>
                                      <span className="font-mono tabular-nums font-medium text-zinc-700">
                                        {formatCOP(item.expenses)}
                                      </span>
                                    </div>
                                    <div className="h-1.5 w-full rounded-full bg-zinc-100 overflow-hidden">
                                      <div
                                        className="h-full rounded-full bg-zinc-400"
                                        style={{ width: `${expPct}%` }}
                                      />
                                    </div>
                                  </div>
                                </div>

                                {/* Desktop Month Footer */}
                                <div className="hidden md:block text-center pt-1.5 pb-1">
                                  <p className="text-[11px] font-medium text-zinc-700">
                                    {formatMonthLabel(item.month)}
                                  </p>
                                  <p className="text-[10px] font-mono tabular-nums text-zinc-400">
                                    {item.salesCount} ventas
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Exact Numeric Summary Strip */}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 pt-1">
                        {monthlySeries.map((m) => (
                          <div
                            key={`sum-${m.month}`}
                            className="flex items-center justify-between rounded-md border border-zinc-200/80 bg-zinc-50/50 px-3 py-2 text-xs"
                          >
                            <span className="font-medium text-zinc-700">
                              {formatMonthLabel(m.month)}
                            </span>
                            <div className="text-right font-mono tabular-nums">
                              <p className="font-medium text-emerald-700">
                                +{formatCOP(m.revenue)}
                              </p>
                              <p className="text-[11px] text-zinc-500">
                                -{formatCOP(m.expenses)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Ventas por Categoría */}
              <Card className="lg:col-span-5">
                <CardHeader className="pb-4">
                  <CardTitle className="text-sm font-semibold text-zinc-900">
                    Ventas por Categoría
                  </CardTitle>
                  <CardDescription>
                    Participación por línea de la carta digital
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {categoryBreakdown.length === 0 ? (
                    <p className="py-10 text-center text-xs text-zinc-500">
                      No hay ventas cobradas por categoría todavía.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {categoryBreakdown.map((cat) => {
                        const share = calcPercent(
                          cat.revenue,
                          totalCategoryRevenue
                        );
                        return (
                          <div key={cat.category} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-medium text-zinc-900 truncate">
                                  {getCategoryLabel(cat.category)}
                                </span>
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] py-0 tabular-nums"
                                >
                                  {cat.quantity} uds
                                </Badge>
                              </div>
                              <div className="text-right shrink-0 font-mono tabular-nums">
                                <span className="font-semibold text-zinc-950">
                                  {formatCOP(cat.revenue)}
                                </span>
                                <span className="ml-1.5 text-[11px] text-zinc-400">
                                  {share}%
                                </span>
                              </div>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                              <div
                                className="h-full rounded-full bg-zinc-900 transition-all duration-300"
                                style={{ width: `${Math.max(4, share)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Facturas Generadas Tipo POS */}
            <Card>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-4">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                    <Receipt className="h-4 w-4 text-zinc-400" />
                    Facturas Generadas Tipo POS
                  </CardTitle>
                  <CardDescription>
                    Visualiza el comprobante térmico, descárgalo en PDF o compártelo por correo electrónico.
                  </CardDescription>
                </div>
                <Badge variant="secondary" className="tabular-nums self-start sm:self-auto">
                  {analytics?.invoices.length ?? 0} facturas emitidas
                </Badge>
              </CardHeader>
              <CardContent>
                {!analytics || analytics.invoices.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    Todavía no se han generado facturas POS.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>N° Factura</TableHead>
                        <TableHead>Turno</TableHead>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Fecha</TableHead>
                        <TableHead className="text-right">Total (Efectivo)</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {analytics.invoices.map((inv) => (
                        <TableRow key={inv.id}>
                          <TableCell className="font-mono text-xs font-medium text-zinc-950 whitespace-nowrap">
                            {inv.invoiceNumber}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-mono tabular-nums">
                              #{inv.turnNumber}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="text-sm font-medium text-zinc-900">
                              {inv.customerName}
                            </div>
                            <div className="text-xs text-zinc-500">
                              {inv.customerEmail}
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-xs text-zinc-500 tabular-nums">
                            {formatDateTimeCO(inv.createdAt)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                            {formatCOP(inv.total)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-xs"
                                onClick={() => {
                                  setSelectedInvoice(inv);
                                  setInvoiceDialogOpen(true);
                                }}
                              >
                                <Receipt className="h-3.5 w-3.5 text-zinc-500" />
                                Ver / PDF / Correo
                              </Button>
                              <Button
                                asChild
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-xs"
                                title="Descargar PDF directo"
                              >
                                <a
                                  href={`/api/invoices/${inv.id}/pdf`}
                                  download={`Factura-${inv.invoiceNumber}.pdf`}
                                >
                                  <Download className="h-3.5 w-3.5 text-zinc-500" />
                                  PDF
                                </a>
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* =============================================================== */}
          {/* TAB 2: GASTOS                                                   */}
          {/* =============================================================== */}
          <TabsContent value="expenses" className="space-y-6">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Register Expense Form */}
              <Card className="lg:col-span-4 h-fit">
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                    <Plus className="h-4 w-4 text-zinc-400" />
                    Registrar Nuevo Gasto
                  </CardTitle>
                  <CardDescription>
                    Registra compras de insumos, nómina, servicios o arriendos para calcular tu utilidad neta real.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateExpense} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="exp-concept">Concepto *</Label>
                      <Input
                        id="exp-concept"
                        required
                        minLength={2}
                        value={expConcept}
                        onChange={(e) => setExpConcept(e.target.value)}
                        placeholder="Ej. Compra de carnes y verduras"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="exp-category">Categoría *</Label>
                      <Select
                        value={expCategory}
                        onValueChange={(v) =>
                          setExpCategory(v as Expense["category"])
                        }
                      >
                        <SelectTrigger id="exp-category">
                          <SelectValue placeholder="Selecciona categoría" />
                        </SelectTrigger>
                        <SelectContent>
                          {EXPENSE_CATEGORIES.map((c) => (
                            <SelectItem key={c.value} value={c.value}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="exp-amount">Monto (COP) *</Label>
                        <Input
                          id="exp-amount"
                          type="number"
                          required
                          min={100}
                          step={100}
                          className="font-mono tabular-nums"
                          value={expAmount}
                          onChange={(e) => setExpAmount(e.target.value)}
                          placeholder="150000"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="exp-date">Fecha *</Label>
                        <Input
                          id="exp-date"
                          type="date"
                          required
                          className="font-mono tabular-nums"
                          value={expDate}
                          onChange={(e) => setExpDate(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="exp-notes">Notas (opcional)</Label>
                      <Input
                        id="exp-notes"
                        value={expNotes}
                        onChange={(e) => setExpNotes(e.target.value)}
                        placeholder="Proveedor, recibo o detalle"
                      />
                    </div>

                    <Button
                      type="submit"
                      className="w-full"
                      disabled={submittingExpense}
                    >
                      {submittingExpense ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      Guardar Gasto
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Expenses Table */}
              <Card className="lg:col-span-8">
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-4">
                  <div>
                    <CardTitle className="text-sm font-semibold text-zinc-900">
                      Historial de Gastos Operativos
                    </CardTitle>
                    <CardDescription>
                      Total acumulado:{" "}
                      <strong className="font-mono tabular-nums text-zinc-950">
                        {formatCOP(
                          expenses.reduce((acc, e) => acc + e.amount, 0)
                        )}
                      </strong>
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="tabular-nums self-start sm:self-auto">
                    {expenses.length} registros
                  </Badge>
                </CardHeader>
                <CardContent>
                  {expenses.length === 0 ? (
                    <p className="py-10 text-center text-xs text-zinc-500">
                      No hay gastos registrados aún.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Fecha</TableHead>
                          <TableHead>Concepto</TableHead>
                          <TableHead>Categoría</TableHead>
                          <TableHead>Registrado por</TableHead>
                          <TableHead className="text-right">Monto</TableHead>
                          <TableHead className="text-right">Acción</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {expenses.map((exp) => (
                          <TableRow key={exp.id}>
                            <TableCell className="whitespace-nowrap font-mono text-xs text-zinc-500 tabular-nums">
                              {exp.date}
                            </TableCell>
                            <TableCell>
                              <p className="text-sm font-medium text-zinc-900">
                                {exp.concept}
                              </p>
                              {exp.notes && (
                                <p className="text-xs text-zinc-500">
                                  {exp.notes}
                                </p>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {EXPENSE_CATEGORY_LABELS[exp.category]}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs text-zinc-500">
                              {exp.recordedBy}
                            </TableCell>
                            <TableCell className="text-right font-mono font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                              {formatCOP(exp.amount)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 w-7 p-0 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                                disabled={deletingExpenseId === exp.id}
                                onClick={() => void handleDeleteExpense(exp.id)}
                                aria-label={`Eliminar gasto ${exp.concept}`}
                              >
                                {deletingExpenseId === exp.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* =============================================================== */}
          {/* TAB 3: USUARIOS Y SUPER ADMIN                                   */}
          {/* =============================================================== */}
          <TabsContent value="users" className="space-y-6">
            {/* Staff Quota Banner */}
            {usersData && (
              <Card className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-zinc-900 flex items-center gap-2">
                      <Users className="h-4 w-4 text-zinc-400" />
                      Cupo de Personal Activo ({activePlan?.name ?? "Plan Actual"})
                    </p>
                    <p className="text-xs text-zinc-500 tabular-nums">
                      {usersData.quota.limit === null
                        ? `${usersData.staffCount} usuarios operativos activos · Cupo ilimitado en Plan Premium.`
                        : `${usersData.staffCount} / ${usersData.quota.limit} usuarios operativos activos (excluye clientes).`}
                    </p>
                  </div>
                  <Badge
                    variant={usersData.quota.allowed ? "secondary" : "destructive"}
                    className="font-mono tabular-nums self-start sm:self-auto"
                  >
                    {usersData.quota.limit === null
                      ? `${usersData.staffCount} / Ilimitados`
                      : `${usersData.staffCount} / ${usersData.quota.limit} usuarios`}
                  </Badge>
                </div>
                {usersData.quota.limit !== null && (
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        usersData.quota.allowed
                          ? "bg-zinc-900"
                          : "bg-red-600"
                      }`}
                      style={{
                        width: `${calcPercent(
                          usersData.staffCount,
                          usersData.quota.limit
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </Card>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Create User Form */}
              <Card className="lg:col-span-4 h-fit">
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                    <UserPlus className="h-4 w-4 text-zinc-400" />
                    Crear Nuevo Usuario
                  </CardTitle>
                  <CardDescription>
                    Agrega administradores, cajeros, cocineros, meseros o clientes.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateUser} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="usr-name">Nombre completo *</Label>
                      <Input
                        id="usr-name"
                        required
                        minLength={2}
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        placeholder="Ej. Laura Mendoza"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="usr-email">Correo electrónico *</Label>
                      <Input
                        id="usr-email"
                        type="email"
                        required
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        placeholder="laura@servigastro.co"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="usr-pass">Contraseña temporal *</Label>
                      <Input
                        id="usr-pass"
                        type="password"
                        required
                        minLength={6}
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="usr-role">Rol *</Label>
                        <Select
                          value={newUserRole}
                          onValueChange={(v) =>
                            setNewUserRole(v as AssignableRole)
                          }
                        >
                          <SelectTrigger id="usr-role">
                            <SelectValue placeholder="Selecciona rol" />
                          </SelectTrigger>
                          <SelectContent>
                            {ASSIGNABLE_ROLES.map((r) => (
                              <SelectItem key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="usr-phone">Teléfono</Label>
                        <Input
                          id="usr-phone"
                          value={newUserPhone}
                          onChange={(e) => setNewUserPhone(e.target.value)}
                          placeholder="310 000 0000"
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      className="w-full"
                      disabled={submittingUser}
                    >
                      {submittingUser ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserPlus className="h-4 w-4" />
                      )}
                      Crear Usuario
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Users Table */}
              <Card className="lg:col-span-8">
                <CardHeader className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between pb-4">
                  <div>
                    <CardTitle className="text-sm font-semibold text-zinc-900">
                      Equipo y Usuarios Registrados
                    </CardTitle>
                    <CardDescription>
                      Edita roles, restablece contraseñas o desactiva cuentas sin perder trazabilidad.
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="tabular-nums self-start sm:self-auto">
                    {allUsers.length} totales
                  </Badge>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Usuario</TableHead>
                        <TableHead>Rol</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead className="text-right">Acciones</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allUsers.map((u) => {
                        const isSuper = u.role === "super_admin";
                        const isSelf = u.id === user?.id;
                        const canEdit = !isSuper || currentUserIsSuperAdmin;
                        const canDelete = !isSuper && !isSelf;

                        return (
                          <TableRow key={u.id}>
                            <TableCell>
                              <div className="text-sm font-medium text-zinc-900 flex items-center gap-1.5">
                                {u.name}
                                {isSelf && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] py-0"
                                  >
                                    Tú
                                  </Badge>
                                )}
                              </div>
                              <div className="text-xs text-zinc-500">
                                {u.email}
                                {u.phone ? ` · ${u.phone}` : ""}
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  isSuper
                                    ? "warning"
                                    : u.role === "admin"
                                    ? "default"
                                    : "secondary"
                                }
                              >
                                {isSuper && <Crown className="h-3 w-3" />}
                                {ROLE_LABELS[u.role]}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    u.active ? "bg-emerald-500" : "bg-red-500"
                                  }`}
                                />
                                {u.active ? "Activo" : "Inactivo"}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2.5 text-xs"
                                  disabled={!canEdit}
                                  onClick={() => openEditUserModal(u)}
                                >
                                  <Pencil className="h-3 w-3 text-zinc-500" />
                                  Editar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 w-7 p-0 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                                  disabled={
                                    !canDelete || deletingUserId === u.id
                                  }
                                  onClick={() => void handleDeleteUser(u)}
                                  title={
                                    isSuper
                                      ? "Transfiere primero el rol Super Admin"
                                      : isSelf
                                      ? "No puedes eliminar tu cuenta activa"
                                      : "Eliminar usuario"
                                  }
                                >
                                  {deletingUserId === u.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>

            {/* Transferir Administrador del Negocio ("Super Admin") Dedicated Card */}
            <Card className="border-zinc-200/90 border-l-[3px] border-l-amber-500 bg-white">
              <CardHeader className="pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                    <Crown className="h-4 w-4 text-amber-600" />
                    Transferir Administrador del Negocio (“Super Admin”)
                  </CardTitle>
                  <Badge variant="outline" className="border-amber-200 bg-amber-50/70 text-amber-800">
                    Venta o traspaso del local
                  </Badge>
                </div>
                <CardDescription className="text-zinc-600">
                  En caso de venta o cesión del restaurante, el{" "}
                  <strong className="font-medium text-zinc-900">Super Admin propietario</strong> puede transferir de forma auditada la titularidad completa a otro usuario activo. Tu cuenta pasará automáticamente a rol Administrador.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-md border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 text-xs sm:text-sm flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-zinc-500">
                    Propietario actual (Super Admin):
                  </span>
                  <span className="font-medium text-zinc-950">
                    {currentSuperAdminUser
                      ? `${currentSuperAdminUser.name} (${currentSuperAdminUser.email})`
                      : "No asignado"}
                  </span>
                </div>

                {currentUserIsSuperAdmin ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-12 items-end">
                    <div className="space-y-1.5 md:col-span-5">
                      <Label htmlFor="transfer-target">
                        Nuevo Super Admin (usuario activo) *
                      </Label>
                      <Select
                        value={transferTargetId}
                        onValueChange={setTransferTargetId}
                      >
                        <SelectTrigger id="transfer-target">
                          <SelectValue placeholder="Selecciona el nuevo propietario" />
                        </SelectTrigger>
                        <SelectContent>
                          {transferCandidates.map((cand) => (
                            <SelectItem key={cand.id} value={cand.id}>
                              {cand.name} · {cand.email} ({ROLE_LABELS[cand.role]})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5 md:col-span-5">
                      <Label htmlFor="transfer-reason">
                        Motivo de la transferencia *
                      </Label>
                      <Input
                        id="transfer-reason"
                        value={transferReason}
                        onChange={(e) => setTransferReason(e.target.value)}
                        placeholder="Ej. Venta del restaurante"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <Button
                        type="button"
                        variant="default"
                        className="w-full"
                        disabled={!transferTargetId}
                        onClick={() => setTransferDialogOpen(true)}
                      >
                        <Crown className="h-3.5 w-3.5" />
                        Transferir
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Alert variant="warning">
                    <Lock className="h-4 w-4" />
                    <AlertDescription>
                      Solo el <strong>Super Admin</strong> actual puede ejecutar la transferencia de titularidad del negocio. Inicia sesión como{" "}
                      <span className="font-mono font-semibold">
                        {currentSuperAdminUser?.email ?? "superadmin@servigastro.co"}
                      </span>{" "}
                      para realizar esta operación.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* =============================================================== */}
          {/* TAB 4: CARTA E INVENTARIO                                       */}
          {/* =============================================================== */}
          <TabsContent value="inventory" className="space-y-6">
            {inventory && !inventory.enabledByPlan && (
              <Alert variant="warning">
                <Lock className="h-4 w-4" />
                <AlertTitle>
                  Control de Inventario Avanzado disponible desde Plan Pro
                </AlertTitle>
                <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Tu plan actual ({inventory.planName}) permite gestionar la carta digital, pero los ajustes rápidos de stock (+10 Entrada / -1 Salida) y el descuento automático por venta requieren <strong>Plan Pro</strong> o <strong>Plan Premium</strong>.
                  </span>
                  <Button
                    size="sm"
                    variant="default"
                    onClick={() => setActiveTab("subscriptions")}
                  >
                    Mejorar a Plan Pro
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Create Product Form */}
              <Card className="lg:col-span-4 h-fit">
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                    <Plus className="h-4 w-4 text-zinc-400" />
                    Agregar Producto a la Carta
                  </CardTitle>
                  <CardDescription>
                    Disponible en las 7 categorías oficiales de ServiGastro.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateProduct} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="prod-name">Nombre del plato / bebida *</Label>
                      <Input
                        id="prod-name"
                        required
                        minLength={2}
                        value={prodName}
                        onChange={(e) => setProdName(e.target.value)}
                        placeholder="Ej. Mojarra Frita Especial"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="prod-desc">Descripción *</Label>
                      <Input
                        id="prod-desc"
                        required
                        minLength={2}
                        value={prodDesc}
                        onChange={(e) => setProdDesc(e.target.value)}
                        placeholder="Acompañada de patacón, arroz con coco y ensalada"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="prod-cat">Categoría *</Label>
                      <Select
                        value={prodCategory}
                        onValueChange={(v) =>
                          setProdCategory(v as MenuCategory)
                        }
                      >
                        <SelectTrigger id="prod-cat">
                          <SelectValue placeholder="Selecciona categoría" />
                        </SelectTrigger>
                        <SelectContent>
                          {MENU_CATEGORIES.map((cat) => (
                            <SelectItem key={cat.id} value={cat.id}>
                              {cat.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="prod-price">Precio (COP) *</Label>
                        <Input
                          id="prod-price"
                          type="number"
                          required
                          min={500}
                          step={500}
                          className="font-mono tabular-nums"
                          value={prodPrice}
                          onChange={(e) => setProdPrice(e.target.value)}
                          placeholder="28000"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="prod-prep">Prep. (min)</Label>
                        <Input
                          id="prod-prep"
                          type="number"
                          min={1}
                          max={120}
                          className="font-mono tabular-nums"
                          value={prodPrepMinutes}
                          onChange={(e) => setProdPrepMinutes(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="prod-stock">Stock inicial</Label>
                        <Input
                          id="prod-stock"
                          type="number"
                          min={0}
                          className="font-mono tabular-nums"
                          value={prodStock}
                          onChange={(e) => setProdStock(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="prod-min">Stock mínimo</Label>
                        <Input
                          id="prod-min"
                          type="number"
                          min={0}
                          className="font-mono tabular-nums"
                          value={prodMinStock}
                          onChange={(e) => setProdMinStock(e.target.value)}
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      className="w-full"
                      disabled={submittingProduct}
                    >
                      {submittingProduct ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      Crear Producto
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Products & Stock Table */}
              <Card className="lg:col-span-8">
                <CardHeader className="space-y-3 pb-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <CardTitle className="text-sm font-semibold text-zinc-900">
                        Catálogo de Carta Digital e Inventario
                      </CardTitle>
                      <CardDescription>
                        Activa/oculta productos y controla existencias en tiempo real.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <Badge variant="secondary" className="tabular-nums">
                        {menuProducts.length} productos
                      </Badge>
                      {(inventory?.lowStockCount ?? 0) > 0 && (
                        <Badge variant="warning" className="tabular-nums">
                          {inventory?.lowStockCount} con stock bajo
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Category Filter Bar */}
                  <div className="flex flex-wrap gap-1.5 border-t border-zinc-100 pt-3">
                    <Button
                      size="sm"
                      variant={categoryFilter === "all" ? "default" : "outline"}
                      className="h-7 px-2.5 text-xs"
                      onClick={() => setCategoryFilter("all")}
                    >
                      Todas
                    </Button>
                    {MENU_CATEGORIES.map((cat) => (
                      <Button
                        key={cat.id}
                        size="sm"
                        variant={
                          categoryFilter === cat.id ? "default" : "outline"
                        }
                        className="h-7 px-2.5 text-xs"
                        onClick={() => setCategoryFilter(cat.id)}
                      >
                        {cat.shortLabel}
                      </Button>
                    ))}
                  </div>
                </CardHeader>
                <CardContent>
                  {filteredProducts.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-500">
                      No hay productos en esta categoría.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Producto</TableHead>
                          <TableHead className="text-right">Precio</TableHead>
                          <TableHead>Disponible</TableHead>
                          <TableHead>Stock</TableHead>
                          <TableHead className="text-right">
                            Inventario / Acción
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredProducts.map((prod) => {
                          const isLowStock = prod.stockQuantity <= prod.minStock;
                          const isBusy = busyProductId === prod.id;
                          const invEnabled = Boolean(inventory?.enabledByPlan);

                          return (
                            <TableRow key={prod.id}>
                              <TableCell>
                                <p className="text-sm font-medium text-zinc-900">
                                  {prod.name}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] py-0"
                                  >
                                    {getCategoryLabel(prod.category)}
                                  </Badge>
                                  <span className="tabular-nums">
                                    {prod.prepMinutes} min
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell className="text-right font-mono font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                                {formatCOP(prod.price)}
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center gap-2">
                                  <Switch
                                    checked={prod.available}
                                    disabled={isBusy}
                                    onCheckedChange={() =>
                                      void handleToggleProductAvailability(prod)
                                    }
                                    aria-label={`Disponibilidad de ${prod.name}`}
                                  />
                                  <span className="text-xs text-zinc-500">
                                    {prod.available ? "Sí" : "No"}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${
                                      prod.stockQuantity === 0
                                        ? "bg-red-500"
                                        : isLowStock
                                        ? "bg-amber-500"
                                        : "bg-emerald-500"
                                    }`}
                                  />
                                  <span className="font-mono text-xs font-semibold tabular-nums text-zinc-900">
                                    {prod.stockQuantity} uds
                                  </span>
                                </div>
                                <span className="block text-[10px] font-mono tabular-nums text-zinc-400 mt-0.5 pl-3.5">
                                  Mín: {prod.minStock}
                                </span>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-1">
                                  {invEnabled ? (
                                    <>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 text-xs font-mono tabular-nums"
                                        disabled={isBusy}
                                        onClick={() =>
                                          void handleQuickStockAdjust(
                                            prod,
                                            "in",
                                            10
                                          )
                                        }
                                        title="Sumar 10 unidades"
                                      >
                                        <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-600" />
                                        +10 Entrada
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 text-xs font-mono tabular-nums"
                                        disabled={
                                          isBusy || prod.stockQuantity <= 0
                                        }
                                        onClick={() =>
                                          void handleQuickStockAdjust(
                                            prod,
                                            "out",
                                            1
                                          )
                                        }
                                        title="Descontar 1 unidad"
                                      >
                                        <ArrowDownCircle className="h-3.5 w-3.5 text-zinc-500" />
                                        -1 Salida
                                      </Button>
                                    </>
                                  ) : (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2.5 text-xs border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100/70"
                                      onClick={() =>
                                        setActiveTab("subscriptions")
                                      }
                                    >
                                      <Lock className="h-3 w-3" />
                                      Plan Pro
                                    </Button>
                                  )}
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 p-0 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                                    disabled={isBusy}
                                    onClick={() => void handleDeleteProduct(prod)}
                                    aria-label={`Eliminar ${prod.name}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Recent Inventory Movements Log */}
            <Card>
              <CardHeader className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between pb-4">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                    <Layers className="h-4 w-4 text-zinc-400" />
                    Movimientos Recientes de Inventario
                  </CardTitle>
                  <CardDescription>
                    Trazabilidad de entradas, salidas manuales y descuentos automáticos por ventas POS.
                  </CardDescription>
                </div>
                <Badge variant="secondary" className="tabular-nums self-start sm:self-auto">
                  {inventory?.movements.length ?? 0} movimientos
                </Badge>
              </CardHeader>
              <CardContent>
                {!inventory || inventory.movements.length === 0 ? (
                  <p className="py-8 text-center text-xs text-zinc-500">
                    Aún no se registran movimientos de inventario.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Fecha</TableHead>
                        <TableHead>Producto</TableHead>
                        <TableHead>Tipo</TableHead>
                        <TableHead>Variación</TableHead>
                        <TableHead>Stock Resultante</TableHead>
                        <TableHead>Motivo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inventory.movements.slice(0, 20).map((mov) => {
                        const meta = MOVEMENT_TYPE_META[mov.type];
                        return (
                          <TableRow key={mov.id}>
                            <TableCell className="whitespace-nowrap font-mono text-xs text-zinc-500 tabular-nums">
                              {formatDateTimeCO(mov.createdAt)}
                            </TableCell>
                            <TableCell className="text-sm font-medium text-zinc-900">
                              {mov.productName}
                            </TableCell>
                            <TableCell>
                              <Badge variant={meta.variant}>{meta.label}</Badge>
                            </TableCell>
                            <TableCell
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                mov.quantityDelta >= 0
                                  ? "text-emerald-700"
                                  : "text-red-600"
                              }`}
                            >
                              {mov.quantityDelta > 0
                                ? `+${mov.quantityDelta}`
                                : mov.quantityDelta}
                            </TableCell>
                            <TableCell className="font-mono text-xs font-semibold tabular-nums text-zinc-900">
                              {mov.resultingStock} uds
                            </TableCell>
                            <TableCell className="text-xs text-zinc-500">
                              {mov.reason}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* =============================================================== */}
          {/* TAB 5: SUSCRIPCIONES Y SUCURSALES                               */}
          {/* =============================================================== */}
          <TabsContent value="subscriptions" className="space-y-6">
            {/* Active Plan & Current Billing Cycle Usage */}
            {subscriptions && (
              <Card>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="default">Plan Activo</Badge>
                      <span className="text-xs font-mono tabular-nums text-zinc-500">
                        Ciclo: {subscriptions.tenant.billingCycleMonth}
                      </span>
                    </div>
                    <CardTitle className="pt-1 text-lg font-semibold tracking-tight text-zinc-950 tabular-nums">
                      {subscriptions.currentPlan.name} ·{" "}
                      {formatCOP(subscriptions.currentPlan.monthlyPriceCop)} / mes
                    </CardTitle>
                    <CardDescription>
                      Modelo: {subscriptions.currentPlan.model}
                      {subscriptions.currentPlan.launchPriceCop > 0
                        ? ` · Tarifa de lanzamiento: ${formatCOP(subscriptions.currentPlan.launchPriceCop)}/mes`
                        : " · Sin costo mensual"}
                    </CardDescription>
                  </div>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Monthly Orders Cycle Usage Bar */}
                  <div className="rounded-md border border-zinc-200/80 bg-zinc-50/50 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-600">
                        Pedidos en el ciclo actual
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-zinc-950">
                        {subscriptions.currentPlan.maxMonthlyOrders === null
                          ? `${subscriptions.usage.ordersThisCycle} / Ilimitados`
                          : `${subscriptions.usage.ordersThisCycle} / ${subscriptions.currentPlan.maxMonthlyOrders}`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80">
                      <div
                        className="h-full rounded-full bg-[#3B86FA] transition-all"
                        style={{
                          width:
                            subscriptions.currentPlan.maxMonthlyOrders === null
                              ? "18%"
                              : `${calcPercent(
                                  subscriptions.usage.ordersThisCycle,
                                  subscriptions.currentPlan.maxMonthlyOrders
                                )}%`,
                        }}
                      />
                    </div>
                    <p className="text-xs text-zinc-500 tabular-nums">
                      {subscriptions.currentPlan.maxMonthlyOrders === null
                        ? "Sin tope mensual de ventas ni pedidos."
                        : `Quedan ${subscriptions.usage.orderQuota.remaining ?? 0} pedidos disponibles este mes.`}
                    </p>
                  </div>

                  {/* Active Staff Usage Bar */}
                  <div className="rounded-md border border-zinc-200/80 bg-zinc-50/50 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-600">
                        Usuarios internos activos
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-zinc-950">
                        {subscriptions.currentPlan.maxStaffUsers === null
                          ? `${subscriptions.usage.activeStaff} / Ilimitados`
                          : `${subscriptions.usage.activeStaff} / ${subscriptions.currentPlan.maxStaffUsers}`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/80">
                      <div
                        className="h-full rounded-full bg-zinc-900 transition-all"
                        style={{
                          width:
                            subscriptions.currentPlan.maxStaffUsers === null
                              ? "18%"
                              : `${calcPercent(
                                  subscriptions.usage.activeStaff,
                                  subscriptions.currentPlan.maxStaffUsers
                                )}%`,
                        }}
                      />
                    </div>
                    <p className="text-xs text-zinc-500 tabular-nums">
                      Sucursales activas: {subscriptions.branches.length}{" "}
                      {subscriptions.currentPlan.maxBranches === null
                        ? "(Multi-sucursal ilimitada)"
                        : `/ ${subscriptions.currentPlan.maxBranches}`}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 4 Plan Comparison Cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {(subscriptions?.plans ?? []).map((plan) => {
                const isCurrent = subscriptions?.currentPlan.id === plan.id;
                const isSwitching = changingPlanId === plan.id;

                return (
                  <Card
                    key={plan.id}
                    className={`flex flex-col justify-between transition-colors ${
                      isCurrent
                        ? "border-[#2563EB] ring-1 ring-[#3B86FA]/25"
                        : "hover:border-zinc-300"
                    }`}
                  >
                    <CardHeader className="space-y-2.5 pb-4">
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant={
                            isCurrent
                              ? "default"
                              : plan.id === "pro"
                              ? "outline"
                              : "secondary"
                          }
                        >
                          {isCurrent
                            ? "Plan actual"
                            : plan.badge ?? plan.model}
                        </Badge>
                      </div>
                      <CardTitle className="text-base font-semibold text-zinc-950">
                        {plan.name}
                      </CardTitle>
                      <div>
                        <p className="text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
                          {formatCOP(plan.monthlyPriceCop)}
                          <span className="text-xs font-normal text-zinc-500">
                            {" "}
                            / mes
                          </span>
                        </p>
                        {plan.launchPriceCop > 0 && (
                          <p className="text-xs text-emerald-700 font-medium tabular-nums mt-0.5">
                            Precio lanzamiento: {formatCOP(plan.launchPriceCop)}/mes
                          </p>
                        )}
                      </div>
                    </CardHeader>

                    <CardContent className="flex-1 space-y-4">
                      <div className="border-y border-zinc-100 py-3 text-xs space-y-1.5 text-zinc-600">
                        <div className="flex justify-between">
                          <span>Pedidos/mes</span>
                          <strong className="font-mono font-medium tabular-nums text-zinc-950">
                            {plan.maxMonthlyOrders === null
                              ? "Ilimitados"
                              : plan.maxMonthlyOrders.toLocaleString("es-CO")}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Usuarios</span>
                          <strong className="font-mono font-medium tabular-nums text-zinc-950">
                            {plan.maxStaffUsers === null
                              ? "Ilimitados"
                              : `Hasta ${plan.maxStaffUsers}`}
                          </strong>
                        </div>
                        <div className="flex justify-between">
                          <span>Sucursales</span>
                          <strong className="font-mono font-medium tabular-nums text-zinc-950">
                            {plan.maxBranches === null
                              ? "Múltiples"
                              : `${plan.maxBranches} sede`}
                          </strong>
                        </div>
                      </div>

                      <ul className="space-y-2 text-xs text-zinc-600">
                        {plan.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2">
                            <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>

                    <CardFooter>
                      <Button
                        className="w-full"
                        size="sm"
                        variant={isCurrent ? "secondary" : "default"}
                        disabled={isCurrent || changingPlanId !== null}
                        onClick={() => void handleChangePlan(plan.id)}
                      >
                        {isSwitching ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isCurrent ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        ) : null}
                        {isCurrent ? "Plan Activo" : "Cambiar a este Plan"}
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>

            {/* Branches (Sucursales) Section */}
            <Card>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-4">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                    <Building2 className="h-4 w-4 text-zinc-400" />
                    Sucursales del Establecimiento
                  </CardTitle>
                  <CardDescription>
                    Opera múltiples sedes independientes bajo la misma cuenta empresarial.
                  </CardDescription>
                </div>
                <Badge
                  variant={
                    subscriptions?.currentPlan.features.multiBranch
                      ? "success"
                      : "secondary"
                  }
                  className="self-start sm:self-auto"
                >
                  {subscriptions?.currentPlan.features.multiBranch
                    ? "Multi-sucursal habilitada"
                    : "Requiere Plan Premium"}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {(subscriptions?.branches ?? []).map((b) => (
                    <div
                      key={b.id}
                      className="flex items-start justify-between gap-3 rounded-md border border-zinc-200/90 bg-white p-3.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-zinc-900">
                            {b.name}
                          </p>
                          {b.isMain && (
                            <Badge variant="secondary" className="text-[10px] py-0">
                              Sede Principal
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-zinc-600">{b.address}</p>
                        <p className="text-xs font-mono text-zinc-500">
                          Tel: {b.phone}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 shrink-0">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            b.active ? "bg-emerald-500" : "bg-red-500"
                          }`}
                        />
                        {b.active ? "Activa" : "Inactiva"}
                      </span>
                    </div>
                  ))}
                </div>

                {subscriptions?.currentPlan.features.multiBranch ? (
                  <form
                    onSubmit={handleAddBranch}
                    className="rounded-md border border-zinc-200/90 bg-zinc-50/60 p-4 space-y-4"
                  >
                    <p className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                      <Plus className="h-3.5 w-3.5 text-zinc-500" />
                      Registrar Nueva Sucursal
                    </p>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                      <div className="space-y-1">
                        <Label htmlFor="branch-name">Nombre de sucursal *</Label>
                        <Input
                          id="branch-name"
                          required
                          value={branchName}
                          onChange={(e) => setBranchName(e.target.value)}
                          placeholder="Ej. Sede Norte Aguachica"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="branch-address">Dirección *</Label>
                        <Input
                          id="branch-address"
                          required
                          value={branchAddress}
                          onChange={(e) => setBranchAddress(e.target.value)}
                          placeholder="Calle 5 # 18-40"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="branch-phone">Teléfono</Label>
                        <Input
                          id="branch-phone"
                          value={branchPhone}
                          onChange={(e) => setBranchPhone(e.target.value)}
                          placeholder="315 220 9900"
                        />
                      </div>
                    </div>
                    <Button type="submit" size="sm" disabled={submittingBranch}>
                      {submittingBranch ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Building2 className="h-3.5 w-3.5" />
                      )}
                      Agregar Sucursal
                    </Button>
                  </form>
                ) : (
                  <Alert variant="warning">
                    <Lock className="h-4 w-4" />
                    <AlertTitle>Gestión multi-sucursal bloqueada</AlertTitle>
                    <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <span>
                        Para abrir y administrar nuevas sucursales desde este panel, actualiza tu suscripción al{" "}
                        <strong className="tabular-nums">
                          Plan Premium ({formatCOP(349000)}/mes)
                        </strong>
                        .
                      </span>
                      <Button
                        size="sm"
                        variant="default"
                        disabled={changingPlanId !== null}
                        onClick={() => void handleChangePlan("premium")}
                      >
                        Activar Plan Premium
                      </Button>
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* =============================================================== */}
          {/* TAB 6: ALIANZAS Y PATROCINIOS                                   */}
          {/* =============================================================== */}
          <TabsContent value="sponsors" className="space-y-6">
            {/* 3rd Income Model Overview Card */}
            <Card>
              <CardHeader className="pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="secondary">
                    3er Modelo de Ingresos · ServiGastro
                  </Badge>
                  <Badge variant="success" className="font-mono tabular-nums">
                    {formatCOP(allianceAnnualFee)} / año por proveedor
                  </Badge>
                </div>
                <CardTitle className="pt-2 flex items-center gap-2 text-lg font-semibold tracking-tight text-zinc-950 tabular-nums">
                  <Handshake className="h-4 w-4 text-zinc-400" />
                  Alianzas y Patrocinio de Proveedores — {formatCOP(allianceAnnualFee)} / año
                </CardTitle>
                <CardDescription>
                  {subscriptions?.allianceInfo.benefit ??
                    ALLIANCE_SPONSORSHIP_INFO.benefit}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 pt-1">
                <div className="rounded-md border border-zinc-200/80 bg-zinc-50/50 p-3.5">
                  <p className="text-xs font-medium text-zinc-500">Quién paga</p>
                  <p className="mt-1.5 text-sm font-medium text-zinc-950">
                    {subscriptions?.allianceInfo.payer ??
                      ALLIANCE_SPONSORSHIP_INFO.payer}
                  </p>
                </div>
                <div className="rounded-md border border-zinc-200/80 bg-zinc-50/50 p-3.5">
                  <p className="text-xs font-medium text-zinc-500">
                    Alianzas activas
                  </p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
                    {activeSponsorsCount}{" "}
                    <span className="text-sm font-normal text-zinc-400">
                      / {sponsors.length}
                    </span>
                  </p>
                </div>
                <div className="rounded-md border border-zinc-200/80 bg-zinc-50/50 p-3.5">
                  <p className="text-xs font-medium text-zinc-500">
                    Ingreso anual proyectado
                  </p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-emerald-700">
                    {formatCOP(projectedAllianceAnnualRevenue)}
                  </p>
                </div>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Add Sponsor Form */}
              <Card className="lg:col-span-4 h-fit">
                <CardHeader className="pb-4">
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                    <Plus className="h-4 w-4 text-zinc-400" />
                    Registrar Proveedor Patrocinador
                  </CardTitle>
                  <CardDescription className="tabular-nums">
                    Tarifa anual estándar de {formatCOP(allianceAnnualFee)} COP.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddSponsor} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="sp-name">Nombre del proveedor *</Label>
                      <Input
                        id="sp-name"
                        required
                        value={sponsorName}
                        onChange={(e) => setSponsorName(e.target.value)}
                        placeholder="Ej. Distribuidora Carnes del Cesar"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sp-cat">Categoría</Label>
                      <Input
                        id="sp-cat"
                        value={sponsorCategory}
                        onChange={(e) => setSponsorCategory(e.target.value)}
                        placeholder="Alimentos, Bebidas, Empaques…"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sp-tagline">
                        Mensaje / Beneficio destacado *
                      </Label>
                      <Input
                        id="sp-tagline"
                        required
                        value={sponsorTagline}
                        onChange={(e) => setSponsorTagline(e.target.value)}
                        placeholder="Ej. 10% de descuento en cortes premium para restaurantes"
                      />
                    </div>
                    <Button
                      type="submit"
                      className="w-full"
                      disabled={submittingSponsor}
                    >
                      {submittingSponsor ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Handshake className="h-4 w-4" />
                      )}
                      Registrar Alianza
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Sponsors List */}
              <Card className="lg:col-span-8">
                <CardHeader className="pb-4">
                  <CardTitle className="text-sm font-semibold text-zinc-900">
                    Proveedores Aliados y Patrocinios
                  </CardTitle>
                  <CardDescription>
                    Activa o pausa la visibilidad de cada proveedor en la carta digital.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {sponsors.length === 0 ? (
                    <p className="py-10 text-center text-xs text-zinc-500">
                      Aún no hay proveedores patrocinadores registrados.
                    </p>
                  ) : (
                    <div className="divide-y divide-zinc-100 rounded-md border border-zinc-200/80">
                      {sponsors.map((sp) => (
                        <div
                          key={sp.id}
                          className="flex flex-col gap-3 bg-white p-4 transition-colors hover:bg-zinc-50/50 sm:flex-row sm:items-center sm:justify-between first:rounded-t-md last:rounded-b-md"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-semibold text-zinc-950">
                                {sp.providerName}
                              </p>
                              <Badge variant="secondary" className="text-[10px] py-0">
                                {sp.category}
                              </Badge>
                              <Badge
                                variant={sp.active ? "success" : "outline"}
                                className="text-[10px] py-0"
                              >
                                {sp.active ? "Activo" : "Pausado"}
                              </Badge>
                            </div>
                            <p className="text-xs text-zinc-600">{sp.tagline}</p>
                            <p className="text-xs font-mono tabular-nums text-zinc-500">
                              Cuota anual:{" "}
                              <span className="font-medium text-emerald-700">
                                {formatCOP(sp.annualFeeCop)}
                              </span>{" "}
                              · {sp.promoBadge}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                            <span className="text-xs text-zinc-500">
                              {sp.active ? "Visible" : "Pausado"}
                            </span>
                            <Switch
                              checked={sp.active}
                              disabled={togglingSponsorId === sp.id}
                              onCheckedChange={() =>
                                void handleToggleSponsor(sp)
                              }
                              aria-label={`Activar o pausar alianza ${sp.providerName}`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      )}

      {/* =================================================================== */}
      {/* MODAL: POS INVOICE PREVIEW / PDF / EMAIL                            */}
      {/* =================================================================== */}
      <POSInvoiceDialog
        invoice={selectedInvoice}
        open={invoiceDialogOpen}
        onOpenChange={setInvoiceDialogOpen}
        restaurantName={activeTenantName}
      />

      {/* =================================================================== */}
      {/* MODAL: EDIT USER                                                    */}
      {/* =================================================================== */}
      <Dialog
        open={Boolean(editingUser)}
        onOpenChange={(open) => {
          if (!open) setEditingUser(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
              <Edit3 className="h-4 w-4 text-zinc-500" />
              Editar Usuario
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {editingUser?.email}
            </DialogDescription>
          </DialogHeader>

          {editingUser && (
            <form onSubmit={handleSaveUserEdit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-usr-name">Nombre completo</Label>
                <Input
                  id="edit-usr-name"
                  required
                  minLength={2}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-usr-phone">Teléfono</Label>
                <Input
                  id="edit-usr-phone"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
              </div>

              {editingUser.role !== "super_admin" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-usr-role">Rol</Label>
                    <Select
                      value={editRole}
                      onValueChange={(v) => setEditRole(v as AssignableRole)}
                    >
                      <SelectTrigger id="edit-usr-role">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ASSIGNABLE_ROLES.map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center justify-between rounded-md border border-zinc-200/90 bg-zinc-50/50 p-3">
                    <div>
                      <p className="text-sm font-medium text-zinc-900">
                        Usuario activo
                      </p>
                      <p className="text-xs text-zinc-500">
                        Desactiva el acceso sin borrar su historial.
                      </p>
                    </div>
                    <Switch
                      checked={editActive}
                      onCheckedChange={setEditActive}
                    />
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="edit-usr-pass">
                  Restablecer contraseña (opcional)
                </Label>
                <Input
                  id="edit-usr-pass"
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="Dejar en blanco para no cambiar"
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingUser(null)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={savingUserEdit}>
                  {savingUserEdit && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Guardar Cambios
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}
      {/* MODAL: CONFIRM SUPER ADMIN OWNERSHIP TRANSFER                       */}
      {/* =================================================================== */}
      <Dialog open={transferDialogOpen} onOpenChange={setTransferDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
              <Crown className="h-4 w-4 text-amber-600" />
              Confirmar Transferencia de Super Admin
            </DialogTitle>
            <DialogDescription>
              Esta acción transfiere la titularidad máxima del negocio y quedará registrada en la auditoría de ServiGastro.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 rounded-md border border-zinc-200/90 border-l-[3px] border-l-amber-500 bg-zinc-50/70 p-3.5 text-xs sm:text-sm text-zinc-700">
            <p>
              <strong className="font-medium text-zinc-950">
                Propietario saliente:
              </strong>{" "}
              {user?.name} ({user?.email})
            </p>
            <p>
              <strong className="font-medium text-zinc-950">
                Nuevo Super Admin:
              </strong>{" "}
              {selectedTransferUser
                ? `${selectedTransferUser.name} (${selectedTransferUser.email})`
                : "No seleccionado"}
            </p>
            <p>
              <strong className="font-medium text-zinc-950">Motivo:</strong>{" "}
              {transferReason.trim() || "Transferencia por venta del establecimiento"}
            </p>
            <p className="text-xs text-zinc-500 pt-2 border-t border-zinc-200/80">
              Tu cuenta pasará automáticamente al rol de Administrador estándar.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setTransferDialogOpen(false)}
              disabled={transferringOwner}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="default"
              onClick={() => void handleConfirmSuperAdminTransfer()}
              disabled={transferringOwner || !selectedTransferUser}
            >
              {transferringOwner ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Crown className="h-4 w-4" />
              )}
              Confirmar Transferencia
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
