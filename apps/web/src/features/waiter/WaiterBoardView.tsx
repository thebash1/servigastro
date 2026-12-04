import * as React from "react";
import { Link } from "react-router-dom";
import {
  BellRing,
  CheckCircle2,
  Clock,
  RefreshCw,
  UtensilsCrossed,
  AlertCircle,
  Lock,
  Loader2,
  User,
  Banknote,
  HandPlatter,
  StickyNote,
} from "lucide-react";
import type { Order, UserRole } from "@servigastro/shared";
import {
  ORDER_STATUS_META,
  ROLE_LABELS,
  formatCOP,
  formatDateTimeCO,
} from "@servigastro/shared";
import { useAuth } from "@/features/auth/AuthContext";
import { apiFetch } from "@/lib/api";
import { useRealtimeEvents } from "@/lib/realtime";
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

const ALLOWED_ROLES: UserRole[] = ["waiter", "admin", "super_admin"];
const POLL_INTERVAL_MS = 10_000;

interface WaiterOrdersResponse {
  orders?: Order[];
  error?: string;
}

function getElapsedMinutes(isoDate: string, nowMs: number): number {
  const parsed = new Date(isoDate).getTime();
  if (Number.isNaN(parsed)) return 0;
  return Math.max(0, Math.floor((nowMs - parsed) / 60_000));
}

export function WaiterBoardView() {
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
      const res = await apiFetch("/api/orders?view=waiter", {
        method: "GET",
        cache: "no-store",
      });
      const data = (await res.json()) as WaiterOrdersResponse;
      if (!res.ok) {
        setError(data.error || "No se pudieron cargar los pedidos para servicio.");
        return;
      }
      const sorted = [...(data.orders ?? [])].sort(
        (a, b) => a.turnNumber - b.turnNumber
      );
      setOrders(sorted);
      setError(null);
      setLastUpdated(new Date().toISOString());
    } catch {
      setError("Error de conexión al actualizar el tablero de meseros.");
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
    ["order:status_changed", "order:paid"],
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

  const handleMarkDelivered = React.useCallback(
    async (order: Order) => {
      setUpdatingId(order.id);
      setError(null);
      setFeedback(null);
      try {
        const res = await apiFetch(`/api/orders/${order.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "delivered" }),
        });
        const data = (await res.json()) as { order?: Order; error?: string };
        if (!res.ok) {
          setError(
            data.error || "No se pudo confirmar la entrega del pedido en mesa."
          );
          return;
        }
        setFeedback(
          `Turno #${order.turnNumber} (${order.tableNumber}) marcado como entregado en mesa. Ya figura listo para cobro en efectivo en Caja.`
        );
        await fetchOrders(true);
      } catch {
        setError("Error de red al confirmar la entrega.");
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
          Verificando sesión de mesero...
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
              Acceso exclusivo para Meseros
            </CardTitle>
            <CardDescription className="text-xs text-zinc-500">
              {user
                ? `Tu sesión actual tiene rol ${ROLE_LABELS[user.role]}. Esta vista está reservada para Mesero o Administración.`
                : "Inicia sesión para recibir avisos de cocina y confirmar entregas en mesa."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-md border border-zinc-200 bg-zinc-50/80 px-3.5 py-3">
              <HandPlatter className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
              <div className="space-y-1 text-xs">
                <p className="font-medium text-zinc-800">Cuenta demo de Mesero</p>
                <p className="text-zinc-500">
                  Ingresa desde la pantalla de acceso con{" "}
                  <span className="inline-flex items-center rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-900">
                    mesero@servigastro.co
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

  const readyOrders = orders.filter((o) => o.status === "ready");
  const deliveredOrders = orders.filter((o) => o.status === "delivered");

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-zinc-200/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-950 sm:text-2xl">
              Tablero de Meseros
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              En vivo
            </span>
          </div>
          <p className="text-xs text-zinc-500 sm:text-sm">
            {tenant?.name ?? "ServiGastro"} · Recoge platos terminados en cocina y confirma
            entrega en mesa
          </p>
          {lastUpdated && (
            <p className="text-[11px] text-zinc-400 tabular-nums">
              Sincronización automática cada 10s · Última actualización:{" "}
              {formatDateTimeCO(lastUpdated)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center divide-x divide-zinc-200 rounded-md border border-zinc-200 bg-white text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-zinc-600">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              Listas en cocina
              <strong className="font-mono font-semibold text-zinc-950 tabular-nums">
                {readyOrders.length}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-zinc-600">
              En mesa
              <strong className="font-mono font-semibold text-zinc-950 tabular-nums">
                {deliveredOrders.length}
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
          <AlertTitle>Error en Tablero de Meseros</AlertTitle>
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
        <div className="rounded-lg border border-zinc-200 bg-white p-8">
          <div className="flex items-center justify-center gap-2 text-sm text-zinc-500">
            <Loader2 className="h-4 w-4 animate-spin text-zinc-400" />
            Cargando pedidos listos para recoger...
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Top Priority Section: Ready to Pick Up */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3">
              <div className="flex items-start gap-2.5 sm:items-center">
                <span className="relative mt-1 flex h-2 w-2 shrink-0 sm:mt-0">
                  {readyOrders.length > 0 && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                  )}
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
                </span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <BellRing className="h-3.5 w-3.5 text-emerald-700" />
                    <h2 className="text-sm font-semibold text-zinc-900">
                      Listas en Cocina para Recoger
                    </h2>
                  </div>
                  <p className="text-xs text-zinc-500">
                    Prioridad máxima · Lleva estos pedidos calientes a la mesa correspondiente
                  </p>
                </div>
              </div>

              <Badge variant="success" className="font-mono tabular-nums">
                {readyOrders.length} {readyOrders.length === 1 ? "lista" : "listas"}
              </Badge>
            </div>

            {readyOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-200 bg-white/70 px-6 py-11 text-center">
                <CheckCircle2 className="mb-2 h-7 w-7 text-emerald-600/80" />
                <p className="text-sm font-medium text-zinc-800">
                  No hay pedidos esperando en barra de cocina
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Cuando cocina marque un turno como terminado, aparecerá destacado aquí.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {readyOrders.map((order) => {
                  const waitingMins = getElapsedMinutes(order.updatedAt, nowMs);
                  const isBusy = updatingId === order.id;
                  return (
                    <Card
                      key={order.id}
                      className="flex flex-col justify-between border-l-[3px] border-l-emerald-600 transition-colors hover:border-zinc-300 hover:border-l-emerald-600"
                    >
                      <CardHeader className="border-b border-zinc-100 px-4 py-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-lg font-semibold tracking-tight text-zinc-950 tabular-nums">
                                Turno #{order.turnNumber}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-xs font-medium text-zinc-800">
                                <UtensilsCrossed className="h-3 w-3 text-zinc-500" />
                                {order.tableNumber}
                              </span>
                            </div>
                            <p className="flex items-center gap-1 text-xs text-zinc-500">
                              <User className="h-3 w-3 text-zinc-400" />
                              <span className="font-medium text-zinc-700">
                                {order.customerName}
                              </span>
                            </p>
                          </div>

                          <Badge variant="success" className="shrink-0 tabular-nums">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                            <Clock className="h-3 w-3" />
                            {waitingMins === 0 ? "Ahora" : `${waitingMins} min`}
                          </Badge>
                        </div>
                      </CardHeader>

                      <CardContent className="px-4 py-0">
                        <ul className="divide-y divide-zinc-100">
                          {order.items.map((item, idx) => (
                            <li
                              key={`${order.id}-${item.productId}-${idx}`}
                              className="py-2.5 text-sm"
                            >
                              <div className="flex items-start gap-2.5">
                                <span className="inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md bg-zinc-900 px-1.5 font-mono text-xs font-semibold text-white tabular-nums">
                                  {item.quantity}×
                                </span>
                                <span className="pt-0.5 font-medium leading-snug text-zinc-900">
                                  {item.productName}
                                </span>
                              </div>
                              {item.notes && item.notes.trim().length > 0 && (
                                <p className="ml-9 mt-1.5 rounded-md border-l-2 border-l-amber-500 bg-amber-50/70 px-2 py-1 text-xs text-amber-950">
                                  Nota: {item.notes}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>

                        {order.notes && order.notes.trim().length > 0 && (
                          <div className="mb-3 flex items-start gap-2 rounded-md border border-amber-200/80 bg-amber-50/60 px-2.5 py-2 text-xs text-amber-950">
                            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <span>{order.notes}</span>
                          </div>
                        )}
                      </CardContent>

                      <CardFooter className="border-t border-zinc-100 px-4 py-3">
                        <Button
                          type="button"
                          variant="accent"
                          className="h-10 w-full font-medium"
                          disabled={isBusy}
                          onClick={() => void handleMarkDelivered(order)}
                        >
                          {isBusy ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Confirmando entrega...
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-4 w-4" />
                              Recogida y Entregada en Mesa
                            </>
                          )}
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          {/* Second Section: Delivered at Table (Pending Cashier) */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-900">
                  Entregadas en Mesa (Pendientes de Caja)
                </h2>
                <p className="text-xs text-zinc-500">
                  Pedidos servidos cuyo pago se realiza exclusivamente en efectivo físico en
                  Caja POS
                </p>
              </div>
              <Badge variant="secondary" className="font-mono tabular-nums">
                {deliveredOrders.length} en mesa
              </Badge>
            </div>

            {deliveredOrders.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-200 bg-white/70 px-6 py-10 text-center text-sm text-zinc-500">
                No hay mesas entregadas pendientes de cobro en este momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {deliveredOrders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status];
                  const totalUnits = order.items.reduce(
                    (sum, item) => sum + item.quantity,
                    0
                  );
                  return (
                    <Card
                      key={order.id}
                      className="flex flex-col justify-between overflow-hidden"
                    >
                      <div>
                        <CardHeader className="border-b border-zinc-100 px-4 py-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-sm font-semibold text-zinc-950 tabular-nums">
                                  Turno #{order.turnNumber}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                                  <UtensilsCrossed className="h-3 w-3 text-zinc-400" />
                                  {order.tableNumber}
                                </span>
                              </div>
                              <p className="text-xs text-zinc-500">
                                {order.customerName}
                              </p>
                            </div>
                            <Badge className={`border ${statusMeta.colorClass}`}>
                              {statusMeta.label}
                            </Badge>
                          </div>
                        </CardHeader>

                        <CardContent className="px-4 py-2">
                          <div className="divide-y divide-zinc-100 text-xs text-zinc-600">
                            {order.items.map((item, idx) => (
                              <div
                                key={`${order.id}-del-${item.productId}-${idx}`}
                                className="flex items-center justify-between gap-2 py-1.5"
                              >
                                <span className="truncate">
                                  <span className="font-mono font-medium text-zinc-500 tabular-nums">
                                    {item.quantity}×
                                  </span>{" "}
                                  <span className="text-zinc-800">
                                    {item.productName}
                                  </span>
                                </span>
                                <span className="shrink-0 font-mono font-medium text-zinc-900 tabular-nums">
                                  {formatCOP(item.subtotal)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </div>

                      <div className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50/60 px-4 py-3">
                        <div className="space-y-0.5 text-xs">
                          <p className="inline-flex items-center gap-1 font-medium text-zinc-700">
                            <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                            Pendiente en Caja (Efectivo)
                          </p>
                          <p className="text-[11px] text-zinc-400 tabular-nums">
                            {totalUnits} {totalUnits === 1 ? "producto" : "productos"} ·{" "}
                            {formatDateTimeCO(order.updatedAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
                            Total COP
                          </p>
                          <p className="font-mono text-base font-semibold text-zinc-950 tabular-nums">
                            {formatCOP(order.total)}
                          </p>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
