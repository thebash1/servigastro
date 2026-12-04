"use client";

import * as React from "react";
import Link from "next/link";
import {
  Banknote,
  Ban,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Lock,
  Loader2,
  RefreshCw,
  Receipt,
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  DoorOpen,
  DoorClosed,
  UtensilsCrossed,
  User,
  FileText,
  Sparkles,
  Scale,
} from "lucide-react";
import type { CashShift, Invoice, Order, UserRole } from "@/core/db/types";
import {
  ORDER_STATUS_META,
  ROLE_LABELS,
  formatCOP,
  formatDateTimeCO,
} from "@/core/utils/format";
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const ALLOWED_ROLES: UserRole[] = ["cashier", "admin", "super_admin"];
const QUICK_DENOMINATIONS = [20_000, 50_000, 100_000, 200_000] as const;

interface CashierDataResponse {
  openShift: CashShift | null;
  recentShifts: CashShift[];
  ordersToCollect: Order[];
  recentPaid: Order[];
  invoices: Invoice[];
  cashierEnabledByPlan: boolean;
  error?: string;
}

interface PayOrderResponse {
  order?: Order;
  invoice?: Invoice;
  cashChange?: number;
  error?: string;
}

interface ShiftActionResponse {
  shift?: CashShift;
  error?: string;
}

function parseCopInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function formatDifferenceLabel(diff: number): {
  label: string;
  toneClass: string;
} {
  if (diff === 0) {
    return {
      label: "Caja cuadrada ($ 0)",
      toneClass: "text-emerald-800 bg-emerald-50 border-emerald-200/90",
    };
  }
  if (diff > 0) {
    return {
      label: `Sobrante: +${formatCOP(diff)}`,
      toneClass: "text-amber-800 bg-amber-50 border-amber-200/90",
    };
  }
  return {
    label: `Faltante: ${formatCOP(diff)}`,
    toneClass: "text-red-700 bg-red-50 border-red-200/90",
  };
}

export function CashierPOSView() {
  const { user, tenant, loading: authLoading } = useAuth();

  const [data, setData] = React.useState<CashierDataResponse | null>(null);
  const [fetching, setFetching] = React.useState<boolean>(false);
  const [activeTab, setActiveTab] = React.useState<string>("cobro");
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  // Selected order & cash checkout form state
  const [selectedOrderId, setSelectedOrderId] = React.useState<string | null>(
    null
  );
  const [discountRaw, setDiscountRaw] = React.useState<string>("0");
  const [cashReceivedRaw, setCashReceivedRaw] = React.useState<string>("");
  const [paying, setPaying] = React.useState<boolean>(false);

  // Shift management forms
  const [openingAmountRaw, setOpeningAmountRaw] = React.useState<string>("200000");
  const [openingBusy, setOpeningBusy] = React.useState<boolean>(false);

  const [movementType, setMovementType] = React.useState<"income" | "withdrawal">(
    "income"
  );
  const [movementAmountRaw, setMovementAmountRaw] = React.useState<string>("");
  const [movementDesc, setMovementDesc] = React.useState<string>("");
  const [movementBusy, setMovementBusy] = React.useState<boolean>(false);

  const [countedCashRaw, setCountedCashRaw] = React.useState<string>("");
  const [closingBusy, setClosingBusy] = React.useState<boolean>(false);
  const [lastClosedShift, setLastClosedShift] = React.useState<CashShift | null>(
    null
  );

  // POS Invoice Dialog state
  const [activeInvoice, setActiveInvoice] = React.useState<Invoice | null>(null);
  const [invoiceDialogOpen, setInvoiceDialogOpen] = React.useState<boolean>(false);

  const isAuthorized = Boolean(user && ALLOWED_ROLES.includes(user.role));

  const fetchCashierData = React.useCallback(async (silent = false) => {
    if (!silent) {
      setFetching(true);
    }
    try {
      const res = await fetch("/api/cashier", {
        method: "GET",
        cache: "no-store",
        credentials: "include",
      });
      const json = (await res.json()) as CashierDataResponse;
      if (!res.ok) {
        setError(json.error || "No se pudo cargar el módulo de Caja POS.");
        return;
      }
      setData(json);
      setError(null);
    } catch {
      setError("Error de conexión al consultar los datos de Caja POS.");
    } finally {
      setFetching(false);
    }
  }, []);

  React.useEffect(() => {
    if (!isAuthorized) return;
    void fetchCashierData(false);
    const interval = window.setInterval(() => {
      void fetchCashierData(true);
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [isAuthorized, fetchCashierData]);

  const ordersToCollect = data?.ordersToCollect ?? [];
  const openShift = data?.openShift ?? null;
  const recentShifts = data?.recentShifts ?? [];
  const invoices = data?.invoices ?? [];

  const selectedOrder = React.useMemo(
    () => ordersToCollect.find((o) => o.id === selectedOrderId) ?? null,
    [ordersToCollect, selectedOrderId]
  );

  // Auto-select first delivered (or first) order if current selection is gone
  React.useEffect(() => {
    if (selectedOrderId && !selectedOrder) {
      setSelectedOrderId(null);
      setDiscountRaw("0");
      setCashReceivedRaw("");
    }
  }, [selectedOrderId, selectedOrder]);

  const handleSelectOrder = (order: Order) => {
    setSelectedOrderId(order.id);
    setDiscountRaw(String(order.discount || 0));
    const initialTotal = Math.max(
      0,
      order.subtotal + order.tax - (order.discount || 0)
    );
    setCashReceivedRaw(String(initialTotal));
    setError(null);
  };

  const openInvoicePreview = (invoice: Invoice) => {
    setActiveInvoice(invoice);
    setInvoiceDialogOpen(true);
  };

  // Computed Checkout totals
  const rawTotalBeforeDiscount = selectedOrder
    ? selectedOrder.subtotal + selectedOrder.tax
    : 0;
  const discountValue = Math.min(
    parseCopInput(discountRaw),
    rawTotalBeforeDiscount
  );
  const finalTotal = Math.max(0, rawTotalBeforeDiscount - discountValue);
  const cashReceivedValue = parseCopInput(cashReceivedRaw);
  const cashChange = cashReceivedValue - finalTotal;
  const isCashSufficient =
    Boolean(selectedOrder) && cashReceivedValue >= finalTotal;

  // Shift Handlers
  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpeningBusy(true);
    setError(null);
    setFeedback(null);
    setLastClosedShift(null);
    try {
      const openingAmount = parseCopInput(openingAmountRaw);
      const res = await fetch("/api/cashier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "open_shift", openingAmount }),
      });
      const json = (await res.json()) as ShiftActionResponse;
      if (!res.ok) {
        setError(json.error || "No se pudo abrir el turno de caja.");
        return;
      }
      setFeedback(
        `Turno de caja abierto con base inicial en efectivo de ${formatCOP(
          openingAmount
        )}.`
      );
      await fetchCashierData(true);
    } catch {
      setError("Error de red al abrir el turno de caja.");
    } finally {
      setOpeningBusy(false);
    }
  };

  const handleCashMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseCopInput(movementAmountRaw);
    const description = movementDesc.trim();
    if (amount <= 0 || !description) {
      setError("Ingresa un monto positivo y un concepto claro para el movimiento.");
      return;
    }
    setMovementBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/cashier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "cash_movement",
          type: movementType,
          amount,
          description,
        }),
      });
      const json = (await res.json()) as ShiftActionResponse;
      if (!res.ok) {
        setError(json.error || "No se pudo registrar el movimiento de efectivo.");
        return;
      }
      setMovementAmountRaw("");
      setMovementDesc("");
      setFeedback(
        movementType === "income"
          ? `Ingreso registrado: +${formatCOP(amount)} (${description}).`
          : `Retiro registrado: -${formatCOP(amount)} (${description}).`
      );
      await fetchCashierData(true);
    } catch {
      setError("Error de red al registrar movimiento en caja.");
    } finally {
      setMovementBusy(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!countedCashRaw.trim()) {
      setError("Ingresa el total de dinero físico contado en el arqueo.");
      return;
    }
    setClosingBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const countedCash = parseCopInput(countedCashRaw);
      const res = await fetch("/api/cashier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "close_shift", countedCash }),
      });
      const json = (await res.json()) as ShiftActionResponse;
      if (!res.ok) {
        setError(json.error || "No se pudo cerrar el turno de caja.");
        return;
      }
      if (json.shift) {
        setLastClosedShift(json.shift);
      }
      setCountedCashRaw("");
      setFeedback("Turno de caja cerrado y arqueo registrado correctamente.");
      await fetchCashierData(true);
    } catch {
      setError("Error de red al cerrar el turno de caja.");
    } finally {
      setClosingBusy(false);
    }
  };

  const handleConfirmCashPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    if (cashReceivedValue < finalTotal) {
      setError(
        `El efectivo recibido (${formatCOP(
          cashReceivedValue
        )}) es insuficiente para cubrir ${formatCOP(finalTotal)}.`
      );
      return;
    }

    setPaying(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/cashier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "pay_order_cash",
          orderId: selectedOrder.id,
          cashReceived: cashReceivedValue,
          discount: discountValue,
        }),
      });
      const json = (await res.json()) as PayOrderResponse;
      if (!res.ok) {
        setError(json.error || "No se pudo completar el cobro en efectivo.");
        return;
      }

      const returnedChange = json.cashChange ?? cashReceivedValue - finalTotal;
      setFeedback(
        `Cobro en efectivo confirmado para Turno #${selectedOrder.turnNumber}. Cambio a devolver: ${formatCOP(
          returnedChange
        )}.`
      );
      setSelectedOrderId(null);
      setDiscountRaw("0");
      setCashReceivedRaw("");

      if (json.invoice) {
        openInvoicePreview(json.invoice);
      }
      await fetchCashierData(true);
    } catch {
      setError("Error de conexión al registrar el cobro en efectivo.");
    } finally {
      setPaying(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center justify-center px-4 py-20">
        <div className="flex items-center gap-2.5 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-600 shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
          <Loader2 className="h-4 w-4 animate-spin text-zinc-500" />
          Verificando permisos de Caja POS...
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <Card className="rounded-lg border-zinc-200 bg-white">
          <CardHeader className="items-center text-center pb-3">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700">
              <Lock className="h-4 w-4" />
            </div>
            <CardTitle className="text-base font-semibold text-zinc-950">
              Acceso exclusivo para Caja POS
            </CardTitle>
            <CardDescription className="text-xs text-zinc-500">
              {user
                ? `Tu sesión actual tiene rol ${ROLE_LABELS[user.role]}. El módulo de Caja y Arqueo está reservado para Caja o Administración.`
                : "Inicia sesión para gestionar turnos de caja, cobrar pedidos en efectivo y emitir facturas POS."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-md border border-zinc-200 bg-zinc-50/80 px-3.5 py-3">
              <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
              <div className="space-y-1 text-xs">
                <p className="font-medium text-zinc-800">Cuenta demo de Caja POS</p>
                <p className="text-zinc-500">
                  Ingresa desde la pantalla de acceso con{" "}
                  <span className="inline-flex items-center rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-900">
                    caja@servigastro.co
                  </span>
                </p>
              </div>
            </div>
            <Button asChild size="lg" variant="default" className="w-full">
              <Link href="/login">Ir a Iniciar Sesión</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const deliveredCount = ordersToCollect.filter(
    (o) => o.status === "delivered"
  ).length;

  const countedCashPreview = countedCashRaw.trim()
    ? parseCopInput(countedCashRaw)
    : null;
  const liveArqueoDiff =
    openShift && countedCashPreview !== null
      ? countedCashPreview - openShift.expectedCash
      : null;

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header + Inline Shift KPIs */}
      <div className="flex flex-col gap-4 border-b border-zinc-200/80 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-950 sm:text-2xl">
              Módulo de Caja POS y Arqueo
            </h1>
            {openShift && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Turno activo
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 sm:text-sm">
            {tenant?.name ?? "ServiGastro"} · Operador: {user?.name} (
            {user ? ROLE_LABELS[user.role] : ""})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {openShift ? (
            <div className="inline-flex items-center divide-x divide-zinc-200 rounded-lg border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
              <div className="px-3.5 py-2">
                <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                  Base inicial
                </p>
                <p className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                  {formatCOP(openShift.openingAmount)}
                </p>
              </div>
              <div className="px-3.5 py-2">
                <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  Efectivo esperado
                </p>
                <p className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                  {formatCOP(openShift.expectedCash)}
                </p>
              </div>
            </div>
          ) : (
            <Badge variant="warning" className="px-2.5 py-1 text-xs">
              <DoorClosed className="h-3.5 w-3.5" />
              Turno de caja sin abrir
            </Badge>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchCashierData(false)}
            disabled={fetching}
            className="h-9"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        </div>
      </div>

      {/* Subtle Authoritative Cash-Only Policy Strip */}
      <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 sm:items-center">
          <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-zinc-600 sm:mt-0" />
          <div className="text-xs leading-relaxed">
            <span className="font-semibold text-zinc-900">
              Caja POS — Solo Dinero Físico (Efectivo). No se aceptan transferencias ni
              pagos en línea.
            </span>{" "}
            <span className="text-zinc-500">
              Todos los cobros se validan contra efectivo recibido y generan factura POS
              descargable en PDF y compartible por correo.
            </span>
          </div>
        </div>
        <Badge
          variant="outline"
          className="w-fit shrink-0 border-zinc-200 bg-white text-zinc-700"
        >
          <Ban className="h-3 w-3 text-zinc-500" />
          100% Efectivo
        </Badge>
      </div>

      {data && !data.cashierEnabledByPlan && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Plan actual con funciones limitadas de Caja</AlertTitle>
          <AlertDescription className="text-xs">
            El plan contratado por el establecimiento no incluye todas las funciones
            avanzadas de Caja POS. Puedes continuar operando en modo demostrativo o actualizar
            el plan desde Administración.
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error en Caja POS</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {feedback && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription className="font-medium">{feedback}</AlertDescription>
        </Alert>
      )}

      {/* Last Closed Shift Arqueo Summary */}
      {lastClosedShift && (
        <Card className="overflow-hidden border-l-[3px] border-l-emerald-600">
          <CardHeader className="border-b border-zinc-100 px-5 py-3.5">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
              <Scale className="h-4 w-4 text-emerald-600" />
              Resultado del Último Cierre y Arqueo de Caja
            </CardTitle>
            <CardDescription>
              Cerrado el{" "}
              {lastClosedShift.closedAt
                ? formatDateTimeCO(lastClosedShift.closedAt)
                : ""}{" "}
              por {lastClosedShift.cashierName}
            </CardDescription>
          </CardHeader>
          <div className="grid grid-cols-2 divide-y divide-zinc-100 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Base Inicial
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-zinc-950 tabular-nums">
                {formatCOP(lastClosedShift.openingAmount)}
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Esperado
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-zinc-950 tabular-nums">
                {formatCOP(lastClosedShift.expectedCash)}
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Contado Físico
              </p>
              <p className="mt-1 font-mono text-base font-semibold text-zinc-950 tabular-nums">
                {formatCOP(lastClosedShift.countedCash ?? 0)}
              </p>
            </div>
            <div className="px-5 py-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Diferencia
              </p>
              <Badge
                className={`mt-1.5 border font-mono tabular-nums ${
                  formatDifferenceLabel(lastClosedShift.difference ?? 0).toneClass
                }`}
              >
                {formatDifferenceLabel(lastClosedShift.difference ?? 0).label}
              </Badge>
            </div>
          </div>
        </Card>
      )}

      {/* Main Operational Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="cobro" className="gap-2">
            <Calculator className="h-3.5 w-3.5" />
            Cobro en Efectivo
            <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 tabular-nums">
              {ordersToCollect.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="turno" className="gap-2">
            <Wallet className="h-3.5 w-3.5" />
            Turno de Caja y Arqueo
            {openShift ? (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                Abierto
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                Cerrado
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="facturas" className="gap-2">
            <Receipt className="h-3.5 w-3.5" />
            Facturas POS Recientes
            <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 tabular-nums">
              {invoices.length}
            </span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: COBRO EN EFECTIVO */}
        <TabsContent value="cobro" className="space-y-4">
          {!openShift && (
            <Alert variant="warning">
              <DoorClosed className="h-4 w-4" />
              <AlertTitle>No hay un turno de caja abierto</AlertTitle>
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span>
                  Abre tu turno de caja con la base en efectivo para que cada cobro quede
                  contabilizado automáticamente en el arqueo.
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  onClick={() => setActiveTab("turno")}
                >
                  <DoorOpen className="h-3.5 w-3.5" />
                  Abrir Turno Ahora
                </Button>
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Orders Queue */}
            <div className="space-y-3 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900">
                    Pedidos por Cobrar{" "}
                    <span className="font-mono text-zinc-500 tabular-nums">
                      ({ordersToCollect.length})
                    </span>
                  </h2>
                  <p className="text-xs text-zinc-500">
                    Los pedidos ya entregados en mesa aparecen destacados primero.
                  </p>
                </div>
                {deliveredCount > 0 && (
                  <Badge variant="success" className="tabular-nums">
                    {deliveredCount} entregados listos para cobro
                  </Badge>
                )}
              </div>

              {!data ? (
                <div className="rounded-lg border border-zinc-200 bg-white p-8">
                  <div className="flex items-center justify-center gap-2 text-sm text-zinc-500">
                    <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />
                    Cargando pedidos pendientes de cobro...
                  </div>
                </div>
              ) : ordersToCollect.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-white/70 px-6 py-12 text-center">
                  <CheckCircle2 className="mb-2 h-7 w-7 text-emerald-600/80" />
                  <p className="text-sm font-medium text-zinc-800">
                    No hay pedidos pendientes por cobrar
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Todos los pedidos activos han sido cobrados o aún no llegan órdenes
                    nuevas.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {ordersToCollect.map((order) => {
                    const isDelivered = order.status === "delivered";
                    const isSelected = order.id === selectedOrderId;
                    const statusMeta = ORDER_STATUS_META[order.status];
                    const itemCount = order.items.reduce(
                      (acc, it) => acc + it.quantity,
                      0
                    );

                    return (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => handleSelectOrder(order)}
                        className={`w-full rounded-lg border p-3.5 text-left transition-all cursor-pointer ${
                          isSelected
                            ? "border-[#2563EB] bg-white ring-1 ring-[#3B86FA]/25"
                            : isDelivered
                            ? "border-zinc-200/90 border-l-[3px] border-l-emerald-600 bg-white hover:border-zinc-300 hover:border-l-emerald-600 hover:bg-zinc-50/50"
                            : "border-zinc-200/90 bg-white hover:border-zinc-300 hover:bg-zinc-50/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-zinc-950 tabular-nums">
                                Turno #{order.turnNumber}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                                <UtensilsCrossed className="h-3 w-3 text-zinc-400" />
                                {order.tableNumber}
                              </span>
                              {isDelivered && (
                                <Badge variant="success" className="text-[10px]">
                                  <Sparkles className="h-3 w-3" />
                                  Prioridad · Entregada
                                </Badge>
                              )}
                            </div>
                            <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                              <User className="h-3 w-3 text-zinc-400" />
                              <span className="font-medium text-zinc-700">
                                {order.customerName}
                              </span>
                              <span className="text-zinc-300">·</span>
                              <span className="tabular-nums">
                                {itemCount} {itemCount === 1 ? "ítem" : "ítems"}
                              </span>
                            </p>
                          </div>

                          <div className="space-y-1 text-right">
                            <p className="font-mono text-base font-semibold text-zinc-950 tabular-nums">
                              {formatCOP(order.total)}
                            </p>
                            <Badge className={`border text-[10px] ${statusMeta.colorClass}`}>
                              {statusMeta.label}
                            </Badge>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Cash Checkout Panel */}
            <div className="lg:col-span-6 lg:sticky lg:top-6">
              {!selectedOrder ? (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-white/70 px-6 py-16 text-center">
                  <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600">
                    <Banknote className="h-5 w-5" />
                  </div>
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Selecciona un pedido para cobrar en efectivo
                  </h3>
                  <p className="mt-1 max-w-sm text-xs text-zinc-500">
                    Haz clic en cualquiera de los pedidos de la lista para revisar el
                    detalle, aplicar descuentos, calcular el cambio y emitir la factura
                    POS.
                  </p>
                </div>
              ) : (
                <Card className="overflow-hidden border-zinc-200/90 bg-white">
                  <CardHeader className="border-b border-zinc-100 px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
                          <Calculator className="h-4 w-4 text-zinc-500" />
                          <span>
                            Cobro en Efectivo ·{" "}
                            <span className="font-mono tabular-nums">
                              Turno #{selectedOrder.turnNumber}
                            </span>
                          </span>
                        </CardTitle>
                        <CardDescription className="mt-0.5">
                          {selectedOrder.tableNumber} · {selectedOrder.customerName} (
                          {selectedOrder.customerEmail})
                        </CardDescription>
                      </div>
                      <Badge
                        className={`border ${
                          ORDER_STATUS_META[selectedOrder.status].colorClass
                        }`}
                      >
                        {ORDER_STATUS_META[selectedOrder.status].label}
                      </Badge>
                    </div>
                  </CardHeader>

                  <form onSubmit={handleConfirmCashPayment}>
                    {/* Itemized hairline list */}
                    <div className="border-b border-zinc-100 px-5 py-3.5">
                      <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                        Detalle del Consumo
                      </p>
                      <div className="divide-y divide-zinc-100 text-sm">
                        {selectedOrder.items.map((item, idx) => (
                          <div
                            key={`${selectedOrder.id}-chk-${item.productId}-${idx}`}
                            className="flex items-center justify-between gap-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-zinc-900">
                                <span className="font-mono text-xs font-semibold text-zinc-500 tabular-nums">
                                  {item.quantity}×
                                </span>{" "}
                                {item.productName}
                              </p>
                              <p className="text-[11px] text-zinc-400 tabular-nums">
                                {formatCOP(item.unitPrice)} c/u
                              </p>
                            </div>
                            <span className="shrink-0 font-mono text-sm font-medium text-zinc-900 tabular-nums">
                              {formatCOP(item.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="mt-2.5 space-y-1.5 border-t border-zinc-100 pt-2.5 text-xs">
                        <div className="flex justify-between text-zinc-500">
                          <span>Subtotal</span>
                          <span className="font-mono tabular-nums text-zinc-700">
                            {formatCOP(selectedOrder.subtotal)}
                          </span>
                        </div>
                        <div className="flex justify-between text-zinc-500">
                          <span>Impoconsumo (8%)</span>
                          <span className="font-mono tabular-nums text-zinc-700">
                            {formatCOP(selectedOrder.tax)}
                          </span>
                        </div>
                        {discountValue > 0 && (
                          <div className="flex justify-between font-medium text-emerald-700">
                            <span>Descuento aplicado</span>
                            <span className="font-mono tabular-nums">
                              - {formatCOP(discountValue)}
                            </span>
                          </div>
                        )}
                        <div className="flex items-baseline justify-between border-t border-zinc-200 pt-2.5">
                          <span className="text-xs font-semibold uppercase tracking-wider text-zinc-700">
                            Total a cobrar
                          </span>
                          <span className="font-mono text-lg font-semibold text-zinc-950 tabular-nums">
                            {formatCOP(finalTotal)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Cash Calculator Controls */}
                    <CardContent className="space-y-4 px-5 py-4">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="pos-discount"
                            className="text-xs font-medium text-zinc-600"
                          >
                            Descuento opcional (COP)
                          </label>
                          <Input
                            id="pos-discount"
                            type="text"
                            inputMode="numeric"
                            value={discountRaw}
                            onChange={(e) => setDiscountRaw(e.target.value)}
                            placeholder="0"
                            className="h-11 font-mono text-sm tabular-nums"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label
                            htmlFor="pos-cash-received"
                            className="text-xs font-semibold text-zinc-900"
                          >
                            Efectivo Recibido (COP) *
                          </label>
                          <Input
                            id="pos-cash-received"
                            type="text"
                            inputMode="numeric"
                            required
                            value={cashReceivedRaw}
                            onChange={(e) => setCashReceivedRaw(e.target.value)}
                            placeholder="Ej: 50000"
                            className="h-11 border-zinc-300 font-mono text-lg font-semibold text-zinc-950 tabular-nums focus-visible:border-zinc-900"
                          />
                        </div>
                      </div>

                      {/* Quick Denomination Chips */}
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                          Denominaciones rápidas en efectivo
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCashReceivedRaw(String(finalTotal))}
                            className="rounded-md bg-zinc-900 px-2.5 py-1.5 font-mono text-xs font-medium text-white tabular-nums transition-colors hover:bg-zinc-800 cursor-pointer"
                          >
                            Exacto ({formatCOP(finalTotal)})
                          </button>
                          {QUICK_DENOMINATIONS.map((denom) => (
                            <button
                              key={denom}
                              type="button"
                              onClick={() => setCashReceivedRaw(String(denom))}
                              className="rounded-md bg-zinc-100 px-2.5 py-1.5 font-mono text-xs font-medium text-zinc-800 tabular-nums transition-colors hover:bg-zinc-200 cursor-pointer"
                            >
                              {formatCOP(denom)}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Live Change Readout */}
                      <div
                        className={
                          isCashSufficient
                            ? "rounded-lg bg-zinc-950 p-3.5 text-white"
                            : "rounded-lg border border-red-200 bg-red-50/80 p-3.5"
                        }
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p
                              className={`text-[11px] font-medium uppercase tracking-wider ${
                                isCashSufficient ? "text-zinc-400" : "text-red-700"
                              }`}
                            >
                              {isCashSufficient
                                ? "Cambio a devolver al cliente"
                                : "Efectivo insuficiente"}
                            </p>
                            <p
                              className={`font-mono text-xs tabular-nums ${
                                isCashSufficient ? "text-zinc-400" : "text-red-600/80"
                              }`}
                            >
                              Recibido: {formatCOP(cashReceivedValue)} · Total:{" "}
                              {formatCOP(finalTotal)}
                            </p>
                          </div>
                          <p
                            className={`font-mono text-xl font-semibold tabular-nums ${
                              isCashSufficient ? "text-emerald-400" : "text-red-700"
                            }`}
                          >
                            {isCashSufficient
                              ? formatCOP(cashChange)
                              : `Falta ${formatCOP(Math.abs(cashChange))}`}
                          </p>
                        </div>
                      </div>
                    </CardContent>

                    <CardFooter className="flex flex-col gap-2 border-t border-zinc-100 bg-zinc-50/50 px-5 py-4">
                      <Button
                        type="submit"
                        variant="default"
                        className="h-11 w-full font-medium"
                        disabled={paying || !isCashSufficient}
                      >
                        {paying ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Procesando cobro y factura POS...
                          </>
                        ) : (
                          <>
                            <Banknote className="h-4 w-4" />
                            Confirmar Cobro en Efectivo y Emitir Factura POS
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="w-full text-zinc-500"
                        onClick={() => setSelectedOrderId(null)}
                      >
                        Cancelar selección
                      </Button>
                    </CardFooter>
                  </form>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: TURNO DE CAJA Y ARQUEO */}
        <TabsContent value="turno" className="space-y-6">
          {!openShift ? (
            <Card className="max-w-lg border-zinc-200 bg-white">
              <CardHeader className="border-b border-zinc-100 pb-4">
                <CardTitle className="flex items-center gap-2 text-base font-semibold text-zinc-950">
                  <DoorOpen className="h-4 w-4 text-zinc-600" />
                  Apertura de Turno de Caja
                </CardTitle>
                <CardDescription>
                  Registra la base inicial en efectivo físico disponible en la gaveta para
                  comenzar el turno operativo.
                </CardDescription>
              </CardHeader>
              <form onSubmit={handleOpenShift}>
                <CardContent className="space-y-4 pt-5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="opening-amount"
                      className="text-xs font-semibold text-zinc-800"
                    >
                      Base en efectivo inicial (COP)
                    </label>
                    <Input
                      id="opening-amount"
                      type="text"
                      inputMode="numeric"
                      required
                      value={openingAmountRaw}
                      onChange={(e) => setOpeningAmountRaw(e.target.value)}
                      placeholder="200000"
                      className="h-11 font-mono text-base font-semibold tabular-nums"
                    />
                    <p className="text-xs text-zinc-500">
                      Valor a registrar:{" "}
                      <strong className="font-mono font-semibold text-zinc-900 tabular-nums">
                        {formatCOP(parseCopInput(openingAmountRaw))}
                      </strong>
                    </p>
                  </div>
                </CardContent>
                <CardFooter className="border-t border-zinc-100 bg-zinc-50/50 pt-4">
                  <Button
                    type="submit"
                    size="lg"
                    variant="default"
                    className="w-full"
                    disabled={openingBusy}
                  >
                    {openingBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Abriendo turno...
                      </>
                    ) : (
                      <>
                        <DoorOpen className="h-4 w-4" />
                        Abrir Turno de Caja
                      </>
                    )}
                  </Button>
                </CardFooter>
              </form>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              {/* Left: Open Shift KPIs + Cash Movement Form + Movements Table */}
              <div className="space-y-6 lg:col-span-7">
                <Card className="overflow-hidden border-zinc-200/90 bg-white">
                  <CardHeader className="border-b border-zinc-100 px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                          <Wallet className="h-4 w-4 text-zinc-500" />
                          Turno de Caja Activo
                        </CardTitle>
                        <CardDescription>
                          Abierto por {openShift.cashierName} el{" "}
                          {formatDateTimeCO(openShift.openedAt)}
                        </CardDescription>
                      </div>
                      <Badge variant="success">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                        Abierto
                      </Badge>
                    </div>
                  </CardHeader>
                  <div className="grid grid-cols-1 divide-y divide-zinc-100 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    <div className="px-5 py-4">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                        Base Inicial
                      </p>
                      <p className="mt-1 font-mono text-2xl font-semibold text-zinc-950 tabular-nums">
                        {formatCOP(openShift.openingAmount)}
                      </p>
                    </div>
                    <div className="px-5 py-4">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                        Efectivo Esperado en Caja
                      </p>
                      <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                        {formatCOP(openShift.expectedCash)}
                      </p>
                    </div>
                  </div>
                </Card>

                {/* Quick Cash Income / Withdrawal Form */}
                <Card className="border-zinc-200/90 bg-white">
                  <CardHeader className="border-b border-zinc-100 px-5 py-4">
                    <CardTitle className="text-sm font-semibold text-zinc-950">
                      Registrar Ingreso o Retiro de Efectivo
                    </CardTitle>
                    <CardDescription>
                      Controla entradas de sencillo o retiros de caja menor durante el turno.
                    </CardDescription>
                  </CardHeader>
                  <form onSubmit={handleCashMovement}>
                    <CardContent className="space-y-4 px-5 py-4">
                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-1">
                        <Button
                          type="button"
                          size="sm"
                          variant={movementType === "income" ? "default" : "ghost"}
                          className="h-8"
                          onClick={() => setMovementType("income")}
                        >
                          <ArrowDownCircle className="h-3.5 w-3.5" />
                          Ingreso (+)
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={
                            movementType === "withdrawal" ? "destructive" : "ghost"
                          }
                          className="h-8"
                          onClick={() => setMovementType("withdrawal")}
                        >
                          <ArrowUpCircle className="h-3.5 w-3.5" />
                          Retiro (-)
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <label
                            htmlFor="mov-amount"
                            className="text-xs font-medium text-zinc-700"
                          >
                            Monto (COP)
                          </label>
                          <Input
                            id="mov-amount"
                            type="text"
                            inputMode="numeric"
                            required
                            value={movementAmountRaw}
                            onChange={(e) => setMovementAmountRaw(e.target.value)}
                            placeholder="Ej: 30000"
                            className="font-mono tabular-nums"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label
                            htmlFor="mov-desc"
                            className="text-xs font-medium text-zinc-700"
                          >
                            Concepto
                          </label>
                          <Input
                            id="mov-desc"
                            type="text"
                            required
                            value={movementDesc}
                            onChange={(e) => setMovementDesc(e.target.value)}
                            placeholder={
                              movementType === "income"
                                ? "Ej: Base adicional en billetes de $2.000"
                                : "Ej: Pago domicilio insumos cocina"
                            }
                          />
                        </div>
                      </div>
                    </CardContent>
                    <CardFooter className="border-t border-zinc-100 bg-zinc-50/50 px-5 py-3.5">
                      <Button
                        type="submit"
                        size="default"
                        variant={
                          movementType === "withdrawal" ? "destructive" : "default"
                        }
                        disabled={movementBusy}
                        className="w-full sm:w-auto"
                      >
                        {movementBusy ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Guardando...
                          </>
                        ) : movementType === "income" ? (
                          "Registrar Ingreso en Caja"
                        ) : (
                          "Registrar Retiro de Caja"
                        )}
                      </Button>
                    </CardFooter>
                  </form>
                </Card>

                {/* Open Shift Movements Log */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-zinc-900">
                      Movimientos del Turno{" "}
                      <span className="font-mono text-zinc-500 tabular-nums">
                        ({openShift.movements.length})
                      </span>
                    </h3>
                  </div>

                  {openShift.movements.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-zinc-200 bg-white/70 py-8 text-center text-xs text-zinc-500">
                      Aún no se registran ventas ni movimientos manuales en este turno.
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Tipo</TableHead>
                          <TableHead>Concepto</TableHead>
                          <TableHead>Fecha</TableHead>
                          <TableHead className="text-right">Monto</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {openShift.movements.map((mov) => (
                          <TableRow key={mov.id}>
                            <TableCell>
                              {mov.type === "sale" && (
                                <Badge variant="success">Venta</Badge>
                              )}
                              {mov.type === "income" && (
                                <Badge variant="secondary">Ingreso</Badge>
                              )}
                              {mov.type === "withdrawal" && (
                                <Badge variant="destructive">Retiro</Badge>
                              )}
                            </TableCell>
                            <TableCell className="font-medium text-zinc-900">
                              {mov.description}
                            </TableCell>
                            <TableCell className="text-xs text-zinc-500 tabular-nums">
                              {formatDateTimeCO(mov.at)}
                            </TableCell>
                            <TableCell
                              className={`text-right font-mono text-xs font-semibold tabular-nums ${
                                mov.type === "withdrawal"
                                  ? "text-red-600"
                                  : "text-emerald-700"
                              }`}
                            >
                              {mov.type === "withdrawal" ? "- " : "+ "}
                              {formatCOP(mov.amount)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </div>

              {/* Right: Close Shift & Arqueo */}
              <div className="lg:col-span-5 lg:sticky lg:top-6">
                <Card className="overflow-hidden border-zinc-200/90 bg-white">
                  <CardHeader className="border-b border-zinc-100 px-5 py-4">
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                      <Scale className="h-4 w-4 text-zinc-500" />
                      Cierre y Arqueo de Caja
                    </CardTitle>
                    <CardDescription>
                      Cuenta el efectivo físico total en gaveta e ingrésalo para calcular
                      sobrantes o faltantes al cerrar el turno.
                    </CardDescription>
                  </CardHeader>
                  <form onSubmit={handleCloseShift}>
                    <div className="divide-y divide-zinc-100 border-b border-zinc-100 bg-zinc-50/60 px-5 py-1 text-xs">
                      <div className="flex items-center justify-between py-2.5 text-zinc-600">
                        <span>Base inicial</span>
                        <span className="font-mono font-medium text-zinc-900 tabular-nums">
                          {formatCOP(openShift.openingAmount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between py-2.5 font-semibold text-zinc-950">
                        <span>Efectivo esperado en sistema</span>
                        <span className="font-mono text-sm text-emerald-700 tabular-nums">
                          {formatCOP(openShift.expectedCash)}
                        </span>
                      </div>
                    </div>

                    <CardContent className="space-y-4 px-5 py-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="counted-cash"
                          className="text-xs font-semibold text-zinc-800"
                        >
                          Efectivo físico contado (COP) *
                        </label>
                        <Input
                          id="counted-cash"
                          type="text"
                          inputMode="numeric"
                          required
                          value={countedCashRaw}
                          onChange={(e) => setCountedCashRaw(e.target.value)}
                          placeholder={String(openShift.expectedCash)}
                          className="h-11 font-mono text-lg font-semibold tabular-nums"
                        />
                      </div>

                      {liveArqueoDiff !== null && (
                        <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5">
                          <span className="text-xs font-medium text-zinc-600">
                            Vista previa (Arqueo)
                          </span>
                          <Badge
                            className={`border font-mono tabular-nums ${
                              formatDifferenceLabel(liveArqueoDiff).toneClass
                            }`}
                          >
                            {formatDifferenceLabel(liveArqueoDiff).label}
                          </Badge>
                        </div>
                      )}
                    </CardContent>
                    <CardFooter className="border-t border-zinc-100 bg-zinc-50/50 px-5 py-4">
                      <Button
                        type="submit"
                        variant="default"
                        className="h-10 w-full font-medium"
                        disabled={closingBusy}
                      >
                        {closingBusy ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Cerrando turno...
                          </>
                        ) : (
                          <>
                            <DoorClosed className="h-4 w-4" />
                            Cerrar Turno y Registrar Arqueo
                          </>
                        )}
                      </Button>
                    </CardFooter>
                  </form>
                </Card>
              </div>
            </div>
          )}

          {/* Recent Shifts History */}
          {recentShifts.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <h3 className="text-sm font-semibold text-zinc-900">
                Historial de Turnos de Caja
              </h3>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cajero</TableHead>
                    <TableHead>Apertura</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Base</TableHead>
                    <TableHead className="text-right">Esperado</TableHead>
                    <TableHead className="text-right">Contado</TableHead>
                    <TableHead className="text-right">Diferencia</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentShifts.map((shift) => {
                    const diffInfo =
                      typeof shift.difference === "number"
                        ? formatDifferenceLabel(shift.difference)
                        : null;
                    return (
                      <TableRow key={shift.id}>
                        <TableCell className="font-medium text-zinc-900">
                          {shift.cashierName}
                        </TableCell>
                        <TableCell className="text-xs text-zinc-500 tabular-nums">
                          {formatDateTimeCO(shift.openedAt)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={shift.status === "open" ? "success" : "outline"}
                          >
                            {shift.status === "open" ? "Abierto" : "Cerrado"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {formatCOP(shift.openingAmount)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs font-semibold text-zinc-900 tabular-nums">
                          {formatCOP(shift.expectedCash)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {typeof shift.countedCash === "number"
                            ? formatCOP(shift.countedCash)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          {diffInfo ? (
                            <Badge
                              className={`border font-mono tabular-nums ${diffInfo.toneClass}`}
                            >
                              {diffInfo.label}
                            </Badge>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {/* TAB 3: FACTURAS POS RECIENTES */}
        <TabsContent value="facturas" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                <Receipt className="h-4 w-4 text-zinc-500" />
                Facturas POS Recientes
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Abre cualquier documento equivalente POS para descargar el PDF o compartirlo
                por correo electrónico.
              </p>
            </div>
            <Badge variant="secondary" className="font-mono tabular-nums">
              {invoices.length} {invoices.length === 1 ? "factura" : "facturas"}
            </Badge>
          </div>

          {invoices.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-200 bg-white/70 py-12 text-center text-sm text-zinc-500">
              Aún no hay facturas POS emitidas.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Factura</TableHead>
                  <TableHead>Turno</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Efectivo / Cambio</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs font-semibold text-zinc-950 tabular-nums">
                      {inv.invoiceNumber}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium text-zinc-700 tabular-nums">
                      #{inv.turnNumber}
                    </TableCell>
                    <TableCell>
                      <p className="text-sm font-medium text-zinc-900">
                        {inv.customerName}
                      </p>
                      <p className="text-xs text-zinc-500">{inv.customerEmail}</p>
                    </TableCell>
                    <TableCell className="text-xs text-zinc-500 tabular-nums">
                      {formatDateTimeCO(inv.createdAt)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-sm font-semibold text-zinc-950 tabular-nums">
                      {formatCOP(inv.total)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-zinc-500 tabular-nums">
                      <p>Rec: {formatCOP(inv.cashReceived)}</p>
                      <p>Cam: {formatCOP(inv.cashChange)}</p>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          inv.dianStatus === "accepted" ? "success" : "secondary"
                        }
                      >
                        {inv.dianStatus === "accepted" ? "Pagada" : "Emitida"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openInvoicePreview(inv)}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Ver / PDF / Correo
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TabsContent>
      </Tabs>

      {/* POS Invoice Dialog for immediate PDF download & Email sharing */}
      <POSInvoiceDialog
        invoice={activeInvoice}
        open={invoiceDialogOpen}
        onOpenChange={setInvoiceDialogOpen}
        restaurantName={tenant?.name}
      />
    </div>
  );
}
