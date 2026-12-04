import * as React from "react";
import { Link } from "react-router-dom";
import {
  ChefHat,
  Clock,
  RefreshCw,
  Flame,
  CheckCircle2,
  AlertCircle,
  Lock,
  UtensilsCrossed,
  Loader2,
  ClipboardList,
  User,
  StickyNote,
} from "lucide-react";
import type { Order, OrderStatus, UserRole } from "@servigastro/shared";
import { ROLE_LABELS, formatDateTimeCO } from "@servigastro/shared";
import { apiFetch } from "@/lib/api";
import { useRealtimeEvents } from "@/lib/realtime";
import { useAuth } from "@/features/auth/AuthContext";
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
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const ALLOWED_ROLES: UserRole[] = ["cook", "admin", "super_admin"];
const POLL_INTERVAL_MS = 10_000;

interface KitchenOrdersResponse {
  orders?: Order[];
  error?: string;
}

function getElapsedMinutes(createdAt: string, nowMs: number): number {
  const createdMs = new Date(createdAt).getTime();
  if (Number.isNaN(createdMs)) return 0;
  return Math.max(0, Math.floor((nowMs - createdMs) / 60_000));
}

function getElapsedBadgeStyle(minutes: number): string {
  if (minutes >= 25) {
    return "border-red-200 bg-red-50 text-red-700";
  }
  if (minutes >= 15) {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  return "border-zinc-200 bg-zinc-50 text-zinc-600";
}

interface KitchenTicketCardProps {
  order: Order;
  nowMs: number;
  isUpdating: boolean;
  onAdvance: (orderId: string, nextStatus: OrderStatus) => Promise<void>;
}

function KitchenTicketCard({
  order,
  nowMs,
  isUpdating,
  onAdvance,
}: KitchenTicketCardProps) {
  const elapsedMinutes = getElapsedMinutes(order.createdAt, nowMs);
  const isPending = order.status === "pending";
  const nextStatus: OrderStatus = isPending ? "preparing" : "ready";
  const totalUnits = order.items.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <Card
      className={
        isPending
          ? "border-l-[3px] border-l-amber-500 transition-colors hover:border-zinc-300 hover:border-l-amber-500"
          : "border-l-[3px] border-l-zinc-900 transition-colors hover:border-zinc-300 hover:border-l-zinc-900"
      }
    >
      <CardHeader className="border-b border-zinc-100 px-4 py-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-semibold tracking-tight text-zinc-950 tabular-nums sm:text-xl">
                Turno #{order.turnNumber}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-800">
                <UtensilsCrossed className="h-3 w-3 text-zinc-500" />
                {order.tableNumber}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
                <User className="h-3 w-3 text-zinc-400" />
                {order.customerName}
              </span>
              <span className="text-zinc-300">·</span>
              <span className="tabular-nums">
                {totalUnits} {totalUnits === 1 ? "ítem" : "ítems"}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1">
            <Badge
              className={`tabular-nums ${getElapsedBadgeStyle(elapsedMinutes)}`}
            >
              <Clock className="h-3 w-3" />
              {elapsedMinutes === 0 ? "Recién llegado" : `${elapsedMinutes} min`}
            </Badge>
            <span className="text-[11px] text-zinc-400 tabular-nums">
              {formatDateTimeCO(order.createdAt)}
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="px-4 py-0">
        <ul className="divide-y divide-zinc-100">
          {order.items.map((item, idx) => (
            <li
              key={`${order.id}-${item.productId}-${idx}`}
              className="py-2.5 space-y-1.5"
            >
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md bg-zinc-900 px-1.5 font-mono text-xs font-semibold text-white tabular-nums">
                  {item.quantity}×
                </span>
                <span className="pt-0.5 text-sm font-medium leading-snug text-zinc-900">
                  {item.productName}
                </span>
              </div>
              {item.notes && item.notes.trim().length > 0 && (
                <div className="ml-9 rounded-md border-l-2 border-l-amber-500 bg-amber-50/70 px-2.5 py-1 text-xs font-medium text-amber-950">
                  Nota: {item.notes}
                </div>
              )}
            </li>
          ))}
        </ul>

        {order.notes && order.notes.trim().length > 0 && (
          <div className="mb-3 flex items-start gap-2 rounded-md border border-amber-200/80 bg-amber-50/60 px-3 py-2 text-xs text-amber-950">
            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold text-amber-900">
                Nota del pedido:{" "}
              </span>
              <span>{order.notes}</span>
            </div>
          </div>
        )}
      </CardContent>

      <CardFooter className="border-t border-zinc-100 px-4 py-3">
        {isPending ? (
          <Button
            type="button"
            variant="default"
            className="h-10 w-full font-medium"
            disabled={isUpdating}
            onClick={() => void onAdvance(order.id, nextStatus)}
          >
            {isUpdating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Actualizando comanda...
              </>
            ) : (
              <>
                <Flame className="h-4 w-4" />
                Tomar y Preparar
              </>
            )}
          </Button>
        ) : (
          <Button
            type="button"
            variant="accent"
            className="h-10 w-full font-medium"
            disabled={isUpdating}
            onClick={() => void onAdvance(order.id, nextStatus)}
          >
            {isUpdating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Notificando a mesero...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Marcar Terminada (Avisar a Mesero)
              </>
            )}
          </Button>
        )}
      </CardFooter>
    </Card>
  );
}

export function KitchenKDSView() {
  const { user, tenant, loading: authLoading } = useAuth();
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [fetching, setFetching] = React.useState<boolean>(false);
  const [initialLoaded, setInitialLoaded] = React.useState<boolean>(false);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState<string | null>(null);
  const [nowMs, setNowMs] = React.useState<number>(() => Date.now());

  const isAuthorized = Boolean(user && ALLOWED_ROLES.includes(user.role));

  const fetchOrders = React.useCallback(async (silent = false) => {
    if (!silent) {
      setFetching(true);
    }
    try {
      const res = await apiFetch("/api/orders?view=kitchen", {
        method: "GET",
        cache: "no-store",
      });
      const data = (await res.json()) as KitchenOrdersResponse;
      if (!res.ok) {
        setError(data.error || "No se pudieron cargar las comandas de cocina.");
        return;
      }
      const fifoSorted = [...(data.orders ?? [])].sort(
        (a, b) => a.turnNumber - b.turnNumber
      );
      setOrders(fifoSorted);
      setError(null);
      setLastUpdated(new Date().toISOString());
    } catch {
      setError("Error de conexión al consultar la cola de cocina.");
    } finally {
      setFetching(false);
      setInitialLoaded(true);
    }
  }, []);

  React.useEffect(() => {
    if (!isAuthorized) return;
    void fetchOrders(false);
    const pollTimer = window.setInterval(() => {
      void fetchOrders(true);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(pollTimer);
  }, [isAuthorized, fetchOrders]);

  useRealtimeEvents(
    ["order:created", "order:status_changed", "order:paid"],
    () => {
      if (isAuthorized) {
        void fetchOrders(true);
      }
    },
    tenant?.id
  );

  React.useEffect(() => {
    const clockTimer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(clockTimer);
  }, []);

  const handleAdvanceStatus = React.useCallback(
    async (orderId: string, nextStatus: OrderStatus) => {
      setUpdatingId(orderId);
      setError(null);
      setFeedback(null);
      try {
        const res = await apiFetch(`/api/orders/${orderId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        });
        const data = (await res.json()) as { order?: Order; error?: string };
        if (!res.ok) {
          setError(data.error || "No se pudo actualizar el estado del pedido.");
          return;
        }
        const turnNum = data.order?.turnNumber;
        if (nextStatus === "preparing") {
          setFeedback(
            `Turno #${turnNum ?? ""} pasado a En Preparación.`
          );
        } else {
          setFeedback(
            `Turno #${turnNum ?? ""} marcado como terminado. Meseros notificados para recoger.`
          );
        }
        await fetchOrders(true);
      } catch {
        setError("Error de red al actualizar la comanda.");
      } finally {
        setUpdatingId(null);
      }
    },
    [fetchOrders]
  );

  if (authLoading) {
    return (
      <div className="mx-auto flex max-w-5xl items-center justify-center px-4 py-20">
        <div className="flex items-center gap-2.5 rounded-lg border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-600 shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
          <Loader2 className="h-4 w-4 animate-spin text-zinc-500" />
          Verificando permisos de cocina...
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-md px-4 py-14">
        <Card className="border-zinc-200 bg-white rounded-lg">
          <CardHeader className="items-center text-center pb-3">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700">
              <Lock className="h-4 w-4" />
            </div>
            <CardTitle className="text-base font-semibold text-zinc-950">
              Acceso exclusivo para Cocina (KDS)
            </CardTitle>
            <CardDescription className="text-xs text-zinc-500">
              {user
                ? `Tu sesión actual corresponde al rol ${ROLE_LABELS[user.role]}. Esta pantalla está reservada para Cocinero o Administración.`
                : "Debes iniciar sesión con una cuenta de cocina o administración para gestionar las comandas."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-md border border-zinc-200 bg-zinc-50/80 px-3.5 py-3">
              <ChefHat className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
              <div className="space-y-1 text-xs">
                <p className="font-medium text-zinc-800">Cuenta demo de Cocina</p>
                <p className="text-zinc-500">
                  Ingresa desde la pantalla de acceso con{" "}
                  <span className="inline-flex items-center rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-900">
                    cocina@servigastro.co
                  </span>
                </p>
              </div>
            </div>
            <Button asChild size="lg" variant="default" className="w-full">
              <Link to="/login">Ir a Iniciar Sesión</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const pendingOrders = orders.filter((o) => o.status === "pending");
  const preparingOrders = orders.filter((o) => o.status === "preparing");

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-zinc-200/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-950 sm:text-2xl">
              Pantalla de Cocina (KDS)
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              En vivo
            </span>
          </div>
          <p className="text-xs text-zinc-500 sm:text-sm">
            {tenant?.name ?? "ServiGastro"} · Cola estricta por orden de llegada (FIFO por
            número de turno)
          </p>
          {lastUpdated && (
            <p className="text-[11px] text-zinc-400 tabular-nums">
              Actualización automática cada 10s · Última sincronización:{" "}
              {formatDateTimeCO(lastUpdated)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center divide-x divide-zinc-200 rounded-md border border-zinc-200 bg-white text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-zinc-600">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Por atender
              <strong className="font-mono font-semibold text-zinc-950 tabular-nums">
                {pendingOrders.length}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-zinc-600">
              <span className="h-1.5 w-1.5 rounded-full bg-zinc-900" />
              En preparación
              <strong className="font-mono font-semibold text-zinc-950 tabular-nums">
                {preparingOrders.length}
              </strong>
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void fetchOrders(false)}
            disabled={fetching}
            className="h-8"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${fetching ? "animate-spin" : ""}`} />
            Actualizar
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Atención en Cocina</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {feedback && (
        <Alert variant="success">
          <CheckCircle2 className="h-4 w-4" />
          <AlertDescription className="font-medium">{feedback}</AlertDescription>
        </Alert>
      )}

      {!initialLoaded ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {[1, 2].map((col) => (
            <div
              key={col}
              className="rounded-lg border border-zinc-200 bg-white p-6"
            >
              <div className="flex items-center gap-2 text-sm text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />
                Cargando comandas...
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
          {/* Column 1: Pending */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                <ClipboardList className="h-4 w-4 text-zinc-500" />
                <h2 className="text-sm font-semibold text-zinc-900">
                  Por Atender (Sin Despachar)
                </h2>
              </div>
              <Badge variant="secondary" className="font-mono tabular-nums">
                {pendingOrders.length}
              </Badge>
            </div>

            {pendingOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-white/70 px-6 py-12 text-center">
                <CheckCircle2 className="mb-2 h-7 w-7 text-emerald-600/80" />
                <p className="text-sm font-medium text-zinc-800">
                  No hay comandas pendientes por tomar
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Los nuevos pedidos aparecerán aquí automáticamente en orden de turno.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingOrders.map((order) => (
                  <KitchenTicketCard
                    key={order.id}
                    order={order}
                    nowMs={nowMs}
                    isUpdating={updatingId === order.id}
                    onAdvance={handleAdvanceStatus}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Column 2: Preparing */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-zinc-900" />
                <Flame className="h-4 w-4 text-zinc-500" />
                <h2 className="text-sm font-semibold text-zinc-900">
                  En Preparación
                </h2>
              </div>
              <Badge variant="secondary" className="font-mono tabular-nums">
                {preparingOrders.length}
              </Badge>
            </div>

            {preparingOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-white/70 px-6 py-12 text-center">
                <Flame className="mb-2 h-7 w-7 text-zinc-300" />
                <p className="text-sm font-medium text-zinc-800">
                  Sin pedidos en fogón en este momento
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Presiona &ldquo;Tomar y Preparar&rdquo; en una comanda pendiente para
                  iniciar su preparación.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {preparingOrders.map((order) => (
                  <KitchenTicketCard
                    key={order.id}
                    order={order}
                    nowMs={nowMs}
                    isUpdating={updatingId === order.id}
                    onAdvance={handleAdvanceStatus}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
