import * as React from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Baby,
  Banknote,
  Beer,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Coffee,
  CupSoda,
  Download,
  Eye,
  Flame,
  LayoutGrid,
  Loader2,
  LogIn,
  Mail,
  MapPin,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Sunrise,
  Tag,
  Timer,
  Trash2,
  UserPlus,
  UtensilsCrossed,
  X,
} from "lucide-react";
import type {
  Invoice,
  MenuCategory,
  Order,
  OrderStatus,
  Product,
  SentEmailRecord,
  SponsorAlliance,
} from "@servigastro/shared";
import {
  formatCOP,
  formatDateTimeCO,
  MENU_CATEGORIES,
  ORDER_STATUS_META,
} from "@servigastro/shared";
import { useAuth } from "@/features/auth/AuthContext";
import { POSInvoiceDialog } from "@/features/invoices/POSInvoiceDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiFetch, apiUrl } from "@/lib/api";
import { useRealtimeEvents } from "@/lib/realtime";
import { cn } from "@/lib/utils";

type CategoryFilter = "all" | MenuCategory;
type ActiveTab = "menu" | "turns" | "inbox";

interface MenuTenantInfo {
  id: string;
  name: string;
  city: string;
  address: string;
  licenseModel?: string;
  taxRate: number;
  cashOnly: boolean;
}

interface MenuApiResponse {
  products: Product[];
  sponsors: SponsorAlliance[];
  tenant: MenuTenantInfo;
}

interface OrdersApiResponse {
  orders: Order[];
  currentCycle: string;
  nextTurnEstimate: number;
}

interface InvoicesApiResponse {
  invoices: Invoice[];
  sentEmails: SentEmailRecord[];
}

interface CreateOrderApiResponse {
  order: Order;
  invoice: Invoice;
  emailNotification: {
    sentTo: string;
    deliveryMode: "smtp" | "local_outbox";
    message: string;
  };
}

interface CartEntry {
  product: Product;
  quantity: number;
}

interface TurnStageConfig {
  status: Extract<OrderStatus, "pending" | "preparing" | "ready" | "delivered">;
  label: string;
  description: string;
  badgeVariant: "warning" | "secondary" | "success" | "outline";
  dotClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TURN_STAGES: TurnStageConfig[] = [
  {
    status: "pending",
    label: "En cola",
    description: "Recibidos y esperando turno en cocina",
    badgeVariant: "warning",
    dotClass: "bg-amber-500",
    icon: Timer,
  },
  {
    status: "preparing",
    label: "En preparación",
    description: "Cocinándose en este momento",
    badgeVariant: "secondary",
    dotClass: "bg-orange-500",
    icon: ChefHat,
  },
  {
    status: "ready",
    label: "Lista para recoger",
    description: "Listos para servir en mesa o barra",
    badgeVariant: "success",
    dotClass: "bg-emerald-500",
    icon: BellRing,
  },
  {
    status: "delivered",
    label: "Entregada",
    description: "Entregados en mesa · pago en efectivo en caja",
    badgeVariant: "outline",
    dotClass: "bg-zinc-400",
    icon: CheckCircle2,
  },
];

const TURN_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "En cola",
  preparing: "En preparación",
  ready: "Lista para recoger",
  delivered: "Entregada",
  paid: "Pagado en efectivo",
  cancelled: "Cancelado",
};

const CATEGORY_ICONS: Record<
  MenuCategory,
  React.ComponentType<{ className?: string }>
> = {
  entradas: UtensilsCrossed,
  menu_infantil: Baby,
  desayunos: Sunrise,
  almuerzos: Coffee,
  comida: Flame,
  bebidas: CupSoda,
  licores: Beer,
};

const CATEGORY_LABEL_MAP: Record<MenuCategory, string> = MENU_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<MenuCategory, string>
);

const TABLE_PRESETS = [
  "Mesa 1",
  "Mesa 2",
  "Mesa 3",
  "Mesa 4",
  "Barra 1",
  "Para llevar",
] as const;

const CASH_ONLY_NOTICE =
  "Solo se reciben pagos en dinero físico (efectivo). No se procesan transferencias ni pagos en línea.";

function getStockInfo(product: Product): {
  label: string;
  variant: "success" | "warning" | "destructive";
  canOrder: boolean;
} {
  if (!product.available || product.stockQuantity <= 0) {
    return {
      label: "Agotado",
      variant: "destructive",
      canOrder: false,
    };
  }
  if (product.stockQuantity <= product.minStock) {
    return {
      label: `Últimas ${product.stockQuantity} uds`,
      variant: "warning",
      canOrder: true,
    };
  }
  return {
    label: "Disponible",
    variant: "success",
    canOrder: true,
  };
}

function getFirstName(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0];
  return first || "Cliente";
}

export function CustomerMenuView() {
  const { user, tenant: authTenant, loading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = React.useState<ActiveTab>("menu");
  const [selectedCategory, setSelectedCategory] =
    React.useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = React.useState("");

  // Server data
  const [products, setProducts] = React.useState<Product[]>([]);
  const [sponsors, setSponsors] = React.useState<SponsorAlliance[]>([]);
  const [menuTenant, setMenuTenant] = React.useState<MenuTenantInfo | null>(
    null
  );
  const [turns, setTurns] = React.useState<Order[]>([]);
  const [nextTurnEstimate, setNextTurnEstimate] = React.useState<number>(1);
  const [myOrders, setMyOrders] = React.useState<Order[]>([]);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [sentEmails, setSentEmails] = React.useState<SentEmailRecord[]>([]);

  // Loading & error states
  const [loadingMenu, setLoadingMenu] = React.useState(true);
  const [loadingTurns, setLoadingTurns] = React.useState(true);
  const [loadingInbox, setLoadingInbox] = React.useState(false);
  const [refreshing, setRefreshing] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Cart & checkout state
  const [cart, setCart] = React.useState<Record<string, number>>({});
  const [tableNumber, setTableNumber] = React.useState("Mesa 1");
  const [orderNotes, setOrderNotes] = React.useState("");
  const [submittingOrder, setSubmittingOrder] = React.useState(false);
  const [checkoutError, setCheckoutError] = React.useState<string | null>(null);

  // Modals & notifications
  const [orderConfirmation, setOrderConfirmation] =
    React.useState<CreateOrderApiResponse | null>(null);
  const [confirmationModalOpen, setConfirmationModalOpen] =
    React.useState(false);
  const [activeInvoice, setActiveInvoice] = React.useState<Invoice | null>(
    null
  );
  const [invoiceDialogOpen, setInvoiceDialogOpen] = React.useState(false);
  const [previewEmail, setPreviewEmail] =
    React.useState<SentEmailRecord | null>(null);
  const [selectedSponsor, setSelectedSponsor] =
    React.useState<SponsorAlliance | null>(null);

  const checkoutSectionRef = React.useRef<HTMLDivElement | null>(null);

  const restaurantName =
    menuTenant?.name || authTenant?.name || "Brasa & Sazón Resto-Bar";
  const taxRate = menuTenant?.taxRate ?? authTenant?.settings.taxRate ?? 0.08;
  const taxPercent = Math.round(taxRate * 100);

  const fetchMenu = React.useCallback(async () => {
    try {
      const res = await apiFetch("/api/menu", { cache: "no-store" });
      if (!res.ok) {
        throw new Error("No se pudo cargar la carta digital.");
      }
      const data = (await res.json()) as MenuApiResponse;
      setProducts(data.products ?? []);
      setSponsors(data.sponsors ?? []);
      setMenuTenant(data.tenant ?? null);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Error de conexión al cargar la carta."
      );
    } finally {
      setLoadingMenu(false);
    }
  }, []);

  const fetchTurns = React.useCallback(async () => {
    try {
      const res = await apiFetch("/api/orders?view=turns", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as OrdersApiResponse;
      setTurns(data.orders ?? []);
      if (typeof data.nextTurnEstimate === "number") {
        setNextTurnEstimate(data.nextTurnEstimate);
      }
    } catch {
      // Non-blocking live turns refresh
    } finally {
      setLoadingTurns(false);
    }
  }, []);

  const fetchCustomerInbox = React.useCallback(async () => {
    if (!user) {
      setMyOrders([]);
      setInvoices([]);
      setSentEmails([]);
      return;
    }
    setLoadingInbox(true);
    try {
      const [ordersRes, invoicesRes] = await Promise.all([
        apiFetch("/api/orders?view=mine", {
          cache: "no-store",
        }),
        apiFetch("/api/invoices", {
          cache: "no-store",
        }),
      ]);

      if (ordersRes.ok) {
        const ordersData = (await ordersRes.json()) as OrdersApiResponse;
        setMyOrders(ordersData.orders ?? []);
      }
      if (invoicesRes.ok) {
        const invData = (await invoicesRes.json()) as InvoicesApiResponse;
        setInvoices(invData.invoices ?? []);
        setSentEmails(invData.sentEmails ?? []);
      }
    } catch {
      // Keep previous data on transient error
    } finally {
      setLoadingInbox(false);
    }
  }, [user]);

  React.useEffect(() => {
    void fetchMenu();
    void fetchTurns();
  }, [fetchMenu, fetchTurns]);

  useRealtimeEvents(
    ["order:created", "order:status_changed", "order:paid"],
    () => {
      void fetchTurns();
      if (user) {
        void fetchCustomerInbox();
      }
    },
    menuTenant?.id || authTenant?.id
  );

  useRealtimeEvents(
    ["menu:updated"],
    () => {
      void fetchMenu();
    },
    menuTenant?.id || authTenant?.id
  );

  React.useEffect(() => {
    if (!authLoading) {
      void fetchCustomerInbox();
    }
  }, [authLoading, fetchCustomerInbox]);

  // Periodic live refresh for turns board
  React.useEffect(() => {
    const interval = window.setInterval(() => {
      void fetchTurns();
    }, 15000);
    return () => window.clearInterval(interval);
  }, [fetchTurns]);

  const handleRefreshAll = async () => {
    setRefreshing(true);
    await Promise.all([fetchMenu(), fetchTurns(), fetchCustomerInbox()]);
    setRefreshing(false);
  };

  // Category counts from all loaded products
  const categoryCounts = React.useMemo(() => {
    const counts: Record<string, number> = { all: products.length };
    for (const cat of MENU_CATEGORIES) {
      counts[cat.id] = 0;
    }
    for (const prod of products) {
      counts[prod.category] = (counts[prod.category] ?? 0) + 1;
    }
    return counts;
  }, [products]);

  const filteredProducts = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((product) => {
      if (selectedCategory !== "all" && product.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const inName = product.name.toLowerCase().includes(q);
      const inDesc = product.description.toLowerCase().includes(q);
      const inTags = (product.tags ?? []).some((t) =>
        t.toLowerCase().includes(q)
      );
      const inCat = (CATEGORY_LABEL_MAP[product.category] ?? "")
        .toLowerCase()
        .includes(q);
      return inName || inDesc || inTags || inCat;
    });
  }, [products, selectedCategory, searchQuery]);

  // Cart derived values
  const cartEntries = React.useMemo<CartEntry[]>(() => {
    const productMap = new Map(products.map((p) => [p.id, p]));
    const entries: CartEntry[] = [];
    for (const [productId, quantity] of Object.entries(cart)) {
      if (quantity <= 0) continue;
      const product = productMap.get(productId);
      if (product) {
        entries.push({ product, quantity });
      }
    }
    return entries;
  }, [cart, products]);

  const totalCartItems = React.useMemo(
    () => cartEntries.reduce((sum, entry) => sum + entry.quantity, 0),
    [cartEntries]
  );

  const cartSubtotal = React.useMemo(
    () =>
      cartEntries.reduce(
        (sum, entry) => sum + entry.product.price * entry.quantity,
        0
      ),
    [cartEntries]
  );

  const cartTax = Math.round(cartSubtotal * taxRate);
  const cartTotal = cartSubtotal + cartTax;

  const updateCartQuantity = (product: Product, delta: number) => {
    setCheckoutError(null);
    setCart((prev) => {
      const current = prev[product.id] ?? 0;
      const maxAllowed = Math.min(50, Math.max(0, product.stockQuantity));
      const next = Math.max(0, Math.min(maxAllowed, current + delta));
      if (next === 0) {
        const rest = { ...prev };
        delete rest[product.id];
        return rest;
      }
      return { ...prev, [product.id]: next };
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => {
      const rest = { ...prev };
      delete rest[productId];
      return rest;
    });
  };

  const clearCart = () => {
    setCart({});
    setCheckoutError(null);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (cartEntries.length === 0) {
      setCheckoutError("Agrega al menos un producto antes de confirmar.");
      return;
    }
    if (!tableNumber.trim()) {
      setCheckoutError("Indica tu mesa, barra o modalidad (ej. Mesa 1).");
      return;
    }

    setSubmittingOrder(true);
    setCheckoutError(null);

    try {
      const response = await apiFetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber: tableNumber.trim(),
          notes: orderNotes.trim() || undefined,
          items: cartEntries.map((entry) => ({
            productId: entry.product.id,
            quantity: entry.quantity,
          })),
        }),
      });

      const data = (await response.json()) as Partial<CreateOrderApiResponse> & {
        error?: string;
      };

      if (!response.ok || !data.order || !data.invoice) {
        setCheckoutError(
          data.error || "No pudimos procesar tu pedido. Intenta nuevamente."
        );
        return;
      }

      const confirmed: CreateOrderApiResponse = {
        order: data.order,
        invoice: data.invoice,
        emailNotification: data.emailNotification ?? {
          sentTo: data.invoice.customerEmail,
          deliveryMode: "local_outbox",
          message: `Tu factura POS fue enviada automáticamente al correo con el que te registraste (${data.invoice.customerEmail}).`,
        },
      };

      setOrderConfirmation(confirmed);
      setConfirmationModalOpen(true);
      setCart({});
      setOrderNotes("");

      await Promise.all([fetchTurns(), fetchCustomerInbox(), fetchMenu()]);
    } catch {
      setCheckoutError("Error de conexión al enviar tu pedido.");
    } finally {
      setSubmittingOrder(false);
    }
  };

  const openInvoiceModal = (invoice: Invoice) => {
    setActiveInvoice(invoice);
    setInvoiceDialogOpen(true);
  };

  const scrollToCheckout = () => {
    checkoutSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const invoicesById = React.useMemo(
    () => new Map(invoices.map((inv) => [inv.id, inv])),
    [invoices]
  );

  const selectedCategoryMeta =
    selectedCategory === "all"
      ? null
      : MENU_CATEGORIES.find((c) => c.id === selectedCategory) ?? null;

  return (
    <div className="min-h-screen bg-[#fafafa] pb-24 lg:pb-12">
      {/* Top Hero Header */}
      <div className="border-b border-zinc-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                  <Store className="h-3.5 w-3.5 text-zinc-400" />
                  Carta Digital ServiGastro
                </span>
                <span className="text-zinc-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-zinc-600">
                  <Banknote className="h-3.5 w-3.5 text-zinc-400" />
                  Solo efectivo físico
                </span>
                <span className="text-zinc-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-zinc-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  Próximo turno estimado: #{nextTurnEstimate}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-zinc-950">
                {restaurantName}
              </h1>
              <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-zinc-500">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                  {menuTenant?.address || "Cra. 14 # 5-42 Centro"} ·{" "}
                  {menuTenant?.city || "Aguachica, Cesar"}
                </span>
                {user && (
                  <span className="font-medium text-zinc-700">
                    · Hola, {getFirstName(user.name)} ({user.email})
                  </span>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleRefreshAll()}
                disabled={refreshing}
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
                />
                Actualizar
              </Button>
              {!authLoading && !user && (
                <>
                  <Button asChild variant="outline" size="sm">
                    <Link to="/login">
                      <LogIn className="h-3.5 w-3.5" />
                      Iniciar sesión
                    </Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link to="/register">
                      <UserPlus className="h-3.5 w-3.5" />
                      Crear cuenta
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 space-y-5">
        {/* Persistent on-site confirmation banner after placing an order */}
        {orderConfirmation && (
          <div
            role="alert"
            className="rounded-lg border border-zinc-200/90 border-l-2 border-l-emerald-600 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.025)]"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-zinc-950">
                    <span>
                      ¡Pedido confirmado! Turno{" "}
                      <span className="font-mono tabular-nums">
                        #{orderConfirmation.order.turnNumber}
                      </span>
                    </span>
                    <Badge variant="secondary" className="font-normal">
                      {orderConfirmation.order.tableNumber}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    Tu factura POS (
                    <span className="font-mono tabular-nums font-medium text-zinc-800">
                      {orderConfirmation.invoice.invoiceNumber}
                    </span>
                    ) fue enviada automáticamente al correo con el que te
                    registraste (
                    <strong className="font-medium text-zinc-900">
                      {orderConfirmation.emailNotification.sentTo}
                    </strong>
                    ).
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 sm:pl-0">
                <Button
                  size="sm"
                  onClick={() => openInvoiceModal(orderConfirmation.invoice)}
                >
                  <Receipt className="h-3.5 w-3.5" />
                  Ver / Descargar PDF
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab("turns")}
                >
                  Ver Turno #{orderConfirmation.order.turnNumber}
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-zinc-400 hover:text-zinc-700"
                  aria-label="Ocultar aviso"
                  onClick={() => setOrderConfirmation(null)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Primary Feature Tabs */}
        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as ActiveTab)}
          className="w-full"
        >
          <TabsList className="w-full justify-start overflow-x-auto sm:w-auto">
            <TabsTrigger value="menu" className="gap-1.5">
              <UtensilsCrossed className="h-3.5 w-3.5" />
              <span>Carta Digital</span>
              {totalCartItems > 0 && (
                <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-zinc-900 px-1 font-mono text-[10px] font-medium tabular-nums text-white">
                  {totalCartItems}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="turns" className="gap-1.5">
              <Timer className="h-3.5 w-3.5" />
              <span>Turnos en Vivo</span>
              <span className="ml-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                {turns.length}
              </span>
            </TabsTrigger>
            <TabsTrigger value="inbox" className="gap-1.5">
              <Mail className="h-3.5 w-3.5" />
              <span>Mis Pedidos y Facturas (Correo)</span>
              {user && invoices.length > 0 && (
                <span className="ml-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                  {invoices.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          {/* ==================== TAB 1: CARTA DIGITAL ==================== */}
          <TabsContent value="menu" className="space-y-5 mt-5">
            {/* Mandatory Category Navigation Bar + Quick Search */}
            <div className="rounded-lg border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
              <div className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
                {/* Horizontal Scrollable Category Navbar: Todos + ALL 7 MENU_CATEGORIES */}
                <nav
                  aria-label="Categorías del menú"
                  className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedCategory("all")}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      selectedCategory === "all"
                        ? "bg-[#2563EB] text-white"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                    )}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>Todos</span>
                    <span
                      className={cn(
                        "font-mono text-[11px] tabular-nums",
                        selectedCategory === "all"
                          ? "text-blue-100"
                          : "text-zinc-400"
                      )}
                    >
                      {categoryCounts.all ?? 0}
                    </span>
                  </button>

                  {MENU_CATEGORIES.map((category) => {
                    const Icon = CATEGORY_ICONS[category.id];
                    const isActive = selectedCategory === category.id;
                    const count = categoryCounts[category.id] ?? 0;

                    return (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => setSelectedCategory(category.id)}
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                          isActive
                            ? "bg-[#2563EB] text-white"
                            : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{category.label}</span>
                        <span
                          className={cn(
                            "font-mono text-[11px] tabular-nums",
                            isActive ? "text-blue-100" : "text-zinc-400"
                          )}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </nav>

                {/* Compact Search Input */}
                <div className="relative w-full shrink-0 lg:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                  <Input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar plato, bebida o etiqueta..."
                    aria-label="Buscar productos en la carta"
                    className="h-8 pl-8 pr-8 text-xs border-zinc-200 bg-zinc-50/60 focus-visible:bg-white"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-zinc-100 px-3.5 py-2 text-xs text-zinc-500">
                <p className="truncate">
                  <span className="font-medium text-zinc-700">
                    {selectedCategoryMeta
                      ? selectedCategoryMeta.label
                      : "Categorías de la Carta"}
                  </span>
                  <span className="mx-1.5 text-zinc-300">·</span>
                  <span>
                    {selectedCategoryMeta
                      ? selectedCategoryMeta.description
                      : "Explora todas nuestras secciones organizadas y arma tu pedido."}
                  </span>
                </p>
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                  {filteredProducts.length}{" "}
                  {filteredProducts.length === 1 ? "opción" : "opciones"}
                </span>
              </div>
            </div>

            {/* Sponsor Alliances Banner (Alianzas y Patrocinio) */}
            {sponsors.length > 0 && (
              <SponsorStrip
                sponsors={sponsors}
                onSelectSponsor={setSelectedSponsor}
              />
            )}

            {/* Main Grid: Product Catalog + Sticky Shopping Cart */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              {/* Left: Product Grid */}
              <div className="lg:col-span-8 space-y-4">
                {loadError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>No pudimos cargar el menú</AlertTitle>
                    <AlertDescription>{loadError}</AlertDescription>
                  </Alert>
                )}

                {loadingMenu ? (
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-52 animate-pulse rounded-lg border border-zinc-200/80 bg-zinc-100/70"
                      />
                    ))}
                  </div>
                ) : filteredProducts.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-zinc-200 bg-white px-6 py-12 text-center space-y-3">
                    <UtensilsCrossed className="mx-auto h-8 w-8 text-zinc-300" />
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-zinc-900">
                        No encontramos productos con ese filtro
                      </p>
                      <p className="text-xs text-zinc-500">
                        Prueba cambiando de categoría o limpiando el texto de
                        búsqueda.
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedCategory("all");
                        setSearchQuery("");
                      }}
                    >
                      Ver toda la carta
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
                    {filteredProducts.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        quantityInCart={cart[product.id] ?? 0}
                        onAdd={() => updateCartQuantity(product, 1)}
                        onIncrement={() => updateCartQuantity(product, 1)}
                        onDecrement={() => updateCartQuantity(product, -1)}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Right: Sticky Shopping Cart & Cash-Only Checkout */}
              <div
                ref={checkoutSectionRef}
                className="lg:col-span-4 lg:sticky lg:top-20"
              >
                <CartCheckoutPanel
                  cartEntries={cartEntries}
                  totalItems={totalCartItems}
                  subtotal={cartSubtotal}
                  tax={cartTax}
                  taxPercent={taxPercent}
                  total={cartTotal}
                  tableNumber={tableNumber}
                  onTableNumberChange={setTableNumber}
                  orderNotes={orderNotes}
                  onOrderNotesChange={setOrderNotes}
                  onIncrement={(product) => updateCartQuantity(product, 1)}
                  onDecrement={(product) => updateCartQuantity(product, -1)}
                  onRemove={removeFromCart}
                  onClear={clearCart}
                  onSubmit={handlePlaceOrder}
                  submitting={submittingOrder}
                  error={checkoutError}
                  user={user}
                  authLoading={authLoading}
                />
              </div>
            </div>
          </TabsContent>

          {/* ==================== TAB 2: TURNOS EN VIVO ==================== */}
          <TabsContent value="turns" className="mt-5 space-y-5">
            <LiveTurnsBoard
              turns={turns}
              loading={loadingTurns}
              nextTurnEstimate={nextTurnEstimate}
              currentUserId={user?.id}
              currentUserEmail={user?.email}
              onRefresh={() => void fetchTurns()}
              refreshing={refreshing}
            />
          </TabsContent>

          {/* ==================== TAB 3: MIS PEDIDOS Y FACTURAS ==================== */}
          <TabsContent value="inbox" className="mt-5 space-y-5">
            <CustomerOrdersInvoicesTab
              user={user}
              authLoading={authLoading}
              loading={loadingInbox}
              orders={myOrders}
              invoices={invoices}
              sentEmails={sentEmails}
              invoicesById={invoicesById}
              onOpenInvoice={openInvoiceModal}
              onPreviewEmail={setPreviewEmail}
              onGoToMenu={() => setActiveTab("menu")}
              onRefresh={() => void fetchCustomerInbox()}
            />
          </TabsContent>
        </Tabs>
      </div>

      {/* Mobile Sticky Bottom Cart Summary Bar (only when on menu tab & cart has items) */}
      {activeTab === "menu" && totalCartItems > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-zinc-500">
                <span className="tabular-nums">{totalCartItems}</span>{" "}
                {totalCartItems === 1 ? "producto" : "productos"} · Solo efectivo
              </p>
              <p className="font-mono text-base font-semibold tabular-nums text-zinc-950">
                {formatCOP(cartTotal)}
              </p>
            </div>
            <Button onClick={scrollToCheckout} className="shrink-0">
              <ShoppingBag className="h-4 w-4" />
              Finalizar pedido
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Prominent On-Site Order Confirmation Modal */}
      <Dialog
        open={confirmationModalOpen}
        onOpenChange={setConfirmationModalOpen}
      >
        <DialogContent className="max-w-md">
          {orderConfirmation && (
            <>
              <DialogHeader>
                <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <DialogTitle className="text-center text-lg font-semibold tracking-[-0.02em] text-zinc-950">
                  ¡Pedido recibido en cocina!
                </DialogTitle>
                <DialogDescription className="text-center text-xs text-zinc-500">
                  Conserva tu número de turno para hacer seguimiento en pantalla.
                </DialogDescription>
              </DialogHeader>

              <div className="rounded-lg border border-zinc-200 bg-zinc-950 px-5 py-5 text-center text-white">
                <p className="text-[11px] font-medium uppercase tracking-widest text-zinc-400">
                  Tu Turno Asignado
                </p>
                <p className="mt-1 font-mono text-5xl font-bold tracking-tight tabular-nums text-white">
                  #{orderConfirmation.order.turnNumber}
                </p>
                <div className="mt-3.5 flex items-center justify-center gap-2 text-xs">
                  <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-zinc-200">
                    {orderConfirmation.order.tableNumber}
                  </span>
                  <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono font-medium tabular-nums text-emerald-300">
                    {formatCOP(orderConfirmation.order.total)}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-emerald-200/90 bg-emerald-50/50 px-3.5 py-3 flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-zinc-900">
                    Factura POS enviada a tu correo
                  </p>
                  <p className="text-xs leading-relaxed text-zinc-600">
                    Tu factura POS fue enviada automáticamente al correo con el
                    que te registraste (
                    <strong className="font-medium text-zinc-900">
                      {orderConfirmation.emailNotification.sentTo}
                    </strong>
                    ).
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-zinc-200/90 bg-zinc-50/70 px-3.5 py-2.5 flex items-start gap-2.5">
                <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                <p className="text-xs leading-relaxed text-zinc-600">
                  {CASH_ONLY_NOTICE}
                </p>
              </div>

              <DialogFooter className="flex-col gap-2 sm:flex-col">
                <Button
                  className="w-full"
                  onClick={() => {
                    setConfirmationModalOpen(false);
                    openInvoiceModal(orderConfirmation.invoice);
                  }}
                >
                  <Receipt className="h-4 w-4" />
                  Ver y Descargar Factura POS (PDF)
                </Button>
                <div className="grid grid-cols-2 gap-2 w-full">
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setConfirmationModalOpen(false);
                      setActiveTab("turns");
                    }}
                  >
                    <Timer className="h-4 w-4" />
                    Ver Turnos
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setConfirmationModalOpen(false);
                      setActiveTab("inbox");
                    }}
                  >
                    <Mail className="h-4 w-4" />
                    Mis Facturas
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* POS Invoice Preview / PDF Download / Share Dialog */}
      <POSInvoiceDialog
        invoice={activeInvoice}
        open={invoiceDialogOpen}
        onOpenChange={setInvoiceDialogOpen}
        restaurantName={restaurantName}
      />

      {/* Simulated Sent Email Preview Modal */}
      <Dialog
        open={previewEmail !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewEmail(null);
        }}
      >
        <DialogContent className="max-w-2xl">
          {previewEmail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-zinc-950">
                  <Mail className="h-4 w-4 text-zinc-500" />
                  Vista previa del correo enviado
                </DialogTitle>
                <DialogDescription className="space-y-0.5 text-xs text-zinc-500">
                  <span className="block">
                    <strong className="font-medium text-zinc-700">Para:</strong>{" "}
                    {previewEmail.to}
                  </span>
                  <span className="block">
                    <strong className="font-medium text-zinc-700">
                      Asunto:
                    </strong>{" "}
                    {previewEmail.subject}
                  </span>
                  <span className="block tabular-nums">
                    <strong className="font-medium text-zinc-700">
                      Enviado:
                    </strong>{" "}
                    {formatDateTimeCO(previewEmail.sentAt)}
                  </span>
                </DialogDescription>
              </DialogHeader>

              <div className="overflow-hidden rounded-lg border border-zinc-200 bg-zinc-50">
                <iframe
                  title={`Correo ${previewEmail.invoiceNumber}`}
                  srcDoc={previewEmail.htmlPreview}
                  sandbox=""
                  className="h-[440px] w-full bg-white"
                />
              </div>

              <DialogFooter>
                {invoicesById.get(previewEmail.invoiceId) && (
                  <Button
                    onClick={() => {
                      const inv = invoicesById.get(previewEmail.invoiceId);
                      setPreviewEmail(null);
                      if (inv) openInvoiceModal(inv);
                    }}
                  >
                    <Download className="h-4 w-4" />
                    Abrir Factura PDF / Compartir
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={() => setPreviewEmail(null)}
                >
                  Cerrar
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Sponsor Alliance Detail Modal */}
      <Dialog
        open={selectedSponsor !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedSponsor(null);
        }}
      >
        <DialogContent className="max-w-md">
          {selectedSponsor && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{selectedSponsor.promoBadge}</Badge>
                  <Badge variant="outline">{selectedSponsor.category}</Badge>
                </div>
                <DialogTitle className="pt-1 text-zinc-950">
                  {selectedSponsor.providerName}
                </DialogTitle>
                <DialogDescription className="text-zinc-500">
                  {selectedSponsor.tagline}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-4 text-sm text-zinc-900 space-y-1">
                <p className="text-xs font-semibold text-zinc-900">
                  Proveedor Aliado en ServiGastro · Aguachica
                </p>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Alianza gastronómica activa con {restaurantName} para
                  garantizar ingredientes frescos, bebidas oficiales y beneficios
                  para clientes y establecimientos locales.
                </p>
              </div>
              <DialogFooter>
                <Button onClick={() => setSelectedSponsor(null)}>
                  Entendido
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Subcomponents                                                              */
/* -------------------------------------------------------------------------- */

function SponsorStrip({
  sponsors,
  onSelectSponsor,
}: {
  sponsors: SponsorAlliance[];
  onSelectSponsor: (sponsor: SponsorAlliance) => void;
}) {
  return (
    <section
      aria-label="Alianzas y Patrocinio"
      className="rounded-lg border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-zinc-500">
            Patrocinado
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-zinc-700">
            <Sparkles className="h-3 w-3 text-zinc-400" />
            Alianzas y Patrocinio
          </span>
        </div>
        <span className="text-[11px] text-zinc-400">
          Proveedores destacados en la región
        </span>
      </div>

      <div className="flex overflow-x-auto divide-x divide-zinc-100">
        {sponsors.map((sponsor) => (
          <div
            key={sponsor.id}
            className="flex min-w-[270px] max-w-[340px] shrink-0 flex-1 items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-zinc-50/70"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-xs font-semibold text-zinc-900">
                  {sponsor.providerName}
                </span>
                <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600">
                  {sponsor.promoBadge}
                </span>
              </div>
              <p className="line-clamp-1 text-[11px] text-zinc-500">
                {sponsor.tagline}
              </p>
              <p className="text-[10px] font-medium text-zinc-400">
                {sponsor.category}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onSelectSponsor(sponsor)}
              className="h-7 shrink-0 px-2.5 text-[11px]"
            >
              {sponsor.ctaLabel}
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

function ProductCard({
  product,
  quantityInCart,
  onAdd,
  onIncrement,
  onDecrement,
}: {
  product: Product;
  quantityInCart: number;
  onAdd: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
}) {
  const stock = getStockInfo(product);
  const CategoryIcon = CATEGORY_ICONS[product.category];
  const categoryLabel = CATEGORY_LABEL_MAP[product.category] ?? product.category;
  const reachedMaxStock = quantityInCart >= Math.min(50, product.stockQuantity);

  const stockDotClass =
    stock.variant === "destructive"
      ? "bg-red-500"
      : stock.variant === "warning"
        ? "bg-amber-500"
        : "bg-emerald-500";

  return (
    <div
      className={cn(
        "flex h-full flex-col justify-between rounded-lg border bg-white p-4 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.025)]",
        quantityInCart > 0
          ? "border-zinc-900/40 ring-1 ring-zinc-900/10"
          : "border-zinc-200/90 hover:border-zinc-300",
        !stock.canOrder && "opacity-70"
      )}
    >
      <div className="space-y-2.5">
        {/* Top row: Title + Price cleanly aligned */}
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-semibold leading-snug tracking-[-0.01em] text-zinc-950">
            {product.name}
          </h3>
          <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-zinc-950">
            {formatCOP(product.price)}
          </span>
        </div>

        {/* Concise description */}
        <p className="line-clamp-2 text-xs leading-relaxed text-zinc-500">
          {product.description}
        </p>

        {/* Quiet metadata row: category, prep time, subtle stock dot */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1 text-zinc-600">
            <CategoryIcon className="h-3 w-3 text-zinc-400" />
            {categoryLabel}
          </span>
          <span className="text-zinc-300" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Clock className="h-3 w-3 text-zinc-400" />~{product.prepMinutes}{" "}
            min
          </span>
          <span className="text-zinc-300" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={cn("h-1.5 w-1.5 rounded-full shrink-0", stockDotClass)}
            />
            <span
              className={cn(
                stock.variant === "destructive"
                  ? "text-red-600 font-medium"
                  : stock.variant === "warning"
                    ? "text-amber-700 font-medium"
                    : "text-zinc-500"
              )}
            >
              {stock.label}
            </span>
          </span>
        </div>

        {/* Subtle product tags */}
        {(product.tags ?? []).length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            {(product.tags ?? []).slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded bg-zinc-100/80 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500"
              >
                <Tag className="h-2.5 w-2.5 text-zinc-400" />
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Bottom hairline action bar */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
        <span className="text-[11px] text-zinc-400">
          {quantityInCart > 0 ? (
            <span className="font-mono tabular-nums text-emerald-700 font-medium">
              {quantityInCart} en tu pedido
            </span>
          ) : (
            "Precio COP"
          )}
        </span>

        {!stock.canOrder ? (
          <Button size="sm" variant="outline" className="h-8" disabled>
            Sin stock
          </Button>
        ) : quantityInCart === 0 ? (
          <Button
            size="sm"
            variant="outline"
            className="h-8 text-zinc-900 hover:bg-zinc-900 hover:text-white hover:border-zinc-900"
            onClick={onAdd}
          >
            <Plus className="h-3.5 w-3.5" />
            Agregar
          </Button>
        ) : (
          <div className="inline-flex h-8 items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 p-0.5">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-zinc-700 hover:bg-white hover:text-zinc-950"
              onClick={onDecrement}
              aria-label={`Quitar una unidad de ${product.name}`}
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="min-w-6 text-center font-mono text-xs font-semibold tabular-nums text-zinc-950">
              {quantityInCart}
            </span>
            <Button
              type="button"
              size="icon"
              variant="default"
              className="h-7 w-7"
              onClick={onIncrement}
              disabled={reachedMaxStock}
              aria-label={`Agregar otra unidad de ${product.name}`}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function CartCheckoutPanel({
  cartEntries,
  totalItems,
  subtotal,
  tax,
  taxPercent,
  total,
  tableNumber,
  onTableNumberChange,
  orderNotes,
  onOrderNotesChange,
  onIncrement,
  onDecrement,
  onRemove,
  onClear,
  onSubmit,
  submitting,
  error,
  user,
  authLoading,
}: {
  cartEntries: CartEntry[];
  totalItems: number;
  subtotal: number;
  tax: number;
  taxPercent: number;
  total: number;
  tableNumber: string;
  onTableNumberChange: (val: string) => void;
  orderNotes: string;
  onOrderNotesChange: (val: string) => void;
  onIncrement: (product: Product) => void;
  onDecrement: (product: Product) => void;
  onRemove: (productId: string) => void;
  onClear: () => void;
  onSubmit: (e: React.FormEvent) => void;
  submitting: boolean;
  error: string | null;
  user: ReturnType<typeof useAuth>["user"];
  authLoading: boolean;
}) {
  return (
    <Card className="border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
      <CardHeader className="border-b border-zinc-100 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-zinc-900 text-white">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-sm font-semibold text-zinc-950">
                Tu Pedido
              </CardTitle>
              <CardDescription className="text-xs tabular-nums text-zinc-500">
                {totalItems === 0
                  ? "Aún no has agregado productos"
                  : `${totalItems} ${
                      totalItems === 1 ? "ítem seleccionado" : "ítems seleccionados"
                    }`}
              </CardDescription>
            </div>
          </div>

          {cartEntries.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClear}
              className="h-7 px-2 text-xs text-zinc-500 hover:text-red-600"
            >
              Vaciar
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-5 space-y-4">
        {/* Explicit Mandatory Cash-Only Notice — quiet hairline callout */}
        <div className="flex items-start gap-2.5 rounded-md border border-zinc-200/90 bg-zinc-50/70 px-3 py-2.5">
          <Banknote className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
          <div className="space-y-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-700">
              Política de Pago en Efectivo
            </p>
            <p className="text-xs leading-relaxed text-zinc-600">
              {CASH_ONLY_NOTICE}
            </p>
          </div>
        </div>

        {/* Cart Items */}
        {cartEntries.length === 0 ? (
          <div className="rounded-md border border-dashed border-zinc-200 bg-zinc-50/40 px-4 py-8 text-center">
            <ShoppingBag className="mx-auto mb-2 h-7 w-7 text-zinc-300" />
            <p className="text-xs font-semibold text-zinc-700">
              Tu carrito está vacío
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Selecciona tus platos y bebidas favoritos desde la carta para
              generar tu turno.
            </p>
          </div>
        ) : (
          <div className="max-h-64 divide-y divide-zinc-100 overflow-y-auto border-y border-zinc-100">
            {cartEntries.map(({ product, quantity }) => (
              <div
                key={product.id}
                className="flex items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-zinc-900">
                    {product.name}
                  </p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-zinc-500">
                    {formatCOP(product.price)} c/u ·{" "}
                    <span className="font-mono font-semibold text-zinc-900">
                      {formatCOP(product.price * quantity)}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-7 w-7"
                    onClick={() => onDecrement(product)}
                    aria-label={`Disminuir ${product.name}`}
                  >
                    <Minus className="h-3 w-3" />
                  </Button>
                  <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums text-zinc-900">
                    {quantity}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-7 w-7"
                    onClick={() => onIncrement(product)}
                    disabled={quantity >= Math.min(50, product.stockQuantity)}
                    aria-label={`Aumentar ${product.name}`}
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 text-zinc-400 hover:text-red-600"
                    onClick={() => onRemove(product.id)}
                    aria-label={`Eliminar ${product.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Table / Barra & Cooking Notes Form */}
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="tableNumber"
              className="block text-xs font-medium text-zinc-700"
            >
              Mesa o Barra
            </label>
            <Input
              id="tableNumber"
              value={tableNumber}
              onChange={(e) => onTableNumberChange(e.target.value)}
              placeholder="Ej. Mesa 1, Mesa 4, Barra 1"
              maxLength={40}
              required
              className="h-9 text-sm"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {TABLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onTableNumberChange(preset)}
                  className={cn(
                    "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                    tableNumber === preset
                      ? "border-[#2563EB] bg-[#2563EB] text-white"
                      : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="orderNotes"
              className="block text-xs font-medium text-zinc-700"
            >
              Notas para cocina (opcional)
            </label>
            <textarea
              id="orderNotes"
              rows={2}
              maxLength={300}
              value={orderNotes}
              onChange={(e) => onOrderNotesChange(e.target.value)}
              placeholder="Ej. Sin cebolla, carne término medio, salsa aparte..."
              className="w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-950 shadow-[0_1px_1px_rgba(0,0,0,0.02)] placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/15 focus-visible:border-zinc-400"
            />
          </div>

          {/* Totals Breakdown */}
          <div className="border-t border-zinc-100 pt-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-zinc-500">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums text-zinc-700">
                {formatCOP(subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-zinc-500">
              <span>Impoconsumo ({taxPercent}%)</span>
              <span className="font-mono tabular-nums text-zinc-700">
                {formatCOP(tax)}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-zinc-200/80 pt-2.5 text-sm font-semibold text-zinc-950">
              <span>Total a pagar (COP)</span>
              <span className="font-mono text-base font-semibold tabular-nums text-zinc-950">
                {formatCOP(total)}
              </span>
            </div>
          </div>

          {error && (
            <Alert variant="destructive" className="p-3">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription className="text-xs">{error}</AlertDescription>
            </Alert>
          )}

          {/* Auth-gated Submit */}
          {authLoading ? (
            <Button type="button" className="w-full" disabled>
              <Loader2 className="h-4 w-4 animate-spin" />
              Verificando sesión...
            </Button>
          ) : !user ? (
            <div className="space-y-2.5 rounded-md border border-zinc-200 bg-zinc-50/70 p-3.5">
              <p className="text-xs text-zinc-600 leading-relaxed">
                Inicia sesión o regístrate para confirmar tu pedido, obtener tu
                turno organizado y recibir automáticamente tu factura POS al
                correo.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button asChild size="sm" variant="default" className="w-full">
                  <Link to="/login">
                    <LogIn className="h-3.5 w-3.5" />
                    Ingresar
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline" className="w-full">
                  <Link to="/register">
                    <UserPlus className="h-3.5 w-3.5" />
                    Registrarme
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={submitting || cartEntries.length === 0}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Confirmando pedido...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span className="tabular-nums">
                      Confirmar Pedido · {formatCOP(total)}
                    </span>
                  </>
                )}
              </Button>
              <p className="text-center text-[11px] text-zinc-500">
                Factura POS automática al correo{" "}
                <strong className="font-medium text-zinc-700">
                  {user.email}
                </strong>
              </p>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
}

function LiveTurnsBoard({
  turns,
  loading,
  nextTurnEstimate,
  currentUserId,
  currentUserEmail,
  onRefresh,
  refreshing,
}: {
  turns: Order[];
  loading: boolean;
  nextTurnEstimate: number;
  currentUserId?: string;
  currentUserEmail?: string;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const isMyOrder = (order: Order) => {
    if (currentUserId && order.customerId === currentUserId) return true;
    if (
      currentUserEmail &&
      order.customerEmail.toLowerCase() === currentUserEmail.toLowerCase()
    ) {
      return true;
    }
    return false;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border border-zinc-200/90 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.025)] sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
            </span>
            <h2 className="text-sm font-semibold text-zinc-950">
              Tablero Organizado de Turnos en Vivo
            </h2>
          </div>
          <p className="text-xs text-zinc-500">
            Seguimiento en orden estricto de llegada (FIFO). Próximo turno
            disponible:{" "}
            <strong className="font-mono font-semibold tabular-nums text-zinc-900">
              #{nextTurnEstimate}
            </strong>
            .
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={refreshing}
        >
          <RefreshCw
            className={cn("h-3.5 w-3.5", refreshing && "animate-spin")}
          />
          Actualizar tablero
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-56 animate-pulse rounded-lg border border-zinc-200/80 bg-zinc-100/70"
            />
          ))}
        </div>
      ) : turns.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-200 bg-white py-12 text-center space-y-2">
          <Timer className="mx-auto h-8 w-8 text-zinc-300" />
          <p className="text-sm font-semibold text-zinc-900">
            No hay turnos activos en este momento
          </p>
          <p className="text-xs text-zinc-500">
            Cuando realices un pedido en la Carta Digital, aparecerá aquí con su
            número de turno asignado.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {TURN_STAGES.map((stage) => {
            const StageIcon = stage.icon;
            const stageOrders = turns.filter((o) => o.status === stage.status);

            return (
              <div
                key={stage.status}
                className="flex flex-col overflow-hidden rounded-lg border border-zinc-200/90 bg-zinc-50/50"
              >
                <div className="border-b border-zinc-200/80 bg-white px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900">
                      <span
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          stage.dotClass
                        )}
                      />
                      <StageIcon className="h-3.5 w-3.5 text-zinc-400" />
                      <span>{stage.label}</span>
                    </div>
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-600">
                      {stageOrders.length}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    {stage.description}
                  </p>
                </div>

                <div className="p-2.5 space-y-2">
                  {stageOrders.length === 0 ? (
                    <p className="py-8 text-center text-xs text-zinc-400">
                      Sin turnos en esta etapa
                    </p>
                  ) : (
                    stageOrders.map((order) => {
                      const mine = isMyOrder(order);
                      return (
                        <div
                          key={order.id}
                          className={cn(
                            "rounded-md border bg-white p-3 transition-colors shadow-[0_1px_1px_rgba(0,0,0,0.02)]",
                            mine
                              ? "border-zinc-200/90 border-l-2 border-l-emerald-600"
                              : "border-zinc-200/90 hover:border-zinc-300"
                          )}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-sm font-semibold tabular-nums text-zinc-950">
                              Turno #{order.turnNumber}
                            </span>
                            {mine ? (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200/80">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                                Tu turno
                              </span>
                            ) : (
                              <span className="text-[11px] text-zinc-500">
                                {TURN_STATUS_LABELS[order.status]}
                              </span>
                            )}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-600">
                            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-700">
                              {order.tableNumber}
                            </span>
                            <span className="text-zinc-300">·</span>
                            <span className="text-xs text-zinc-600">
                              {getFirstName(order.customerName)}
                            </span>
                            {mine && (
                              <>
                                <span className="text-zinc-300">·</span>
                                <span className="text-[11px] text-zinc-500">
                                  {TURN_STATUS_LABELS[order.status]}
                                </span>
                              </>
                            )}
                          </div>

                          <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
                            {order.items
                              .map((i) => `${i.quantity}x ${i.productName}`)
                              .join(" · ")}
                          </p>

                          <p className="mt-2 font-mono text-[10px] tabular-nums text-zinc-400">
                            {formatDateTimeCO(order.createdAt)}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CustomerOrdersInvoicesTab({
  user,
  authLoading,
  loading,
  orders,
  invoices,
  sentEmails,
  invoicesById,
  onOpenInvoice,
  onPreviewEmail,
  onGoToMenu,
  onRefresh,
}: {
  user: ReturnType<typeof useAuth>["user"];
  authLoading: boolean;
  loading: boolean;
  orders: Order[];
  invoices: Invoice[];
  sentEmails: SentEmailRecord[];
  invoicesById: Map<string, Invoice>;
  onOpenInvoice: (invoice: Invoice) => void;
  onPreviewEmail: (email: SentEmailRecord) => void;
  onGoToMenu: () => void;
  onRefresh: () => void;
}) {
  if (authLoading) {
    return (
      <div className="rounded-lg border border-zinc-200/90 bg-white flex items-center justify-center py-12 text-xs text-zinc-500 gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando tu historial...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-lg border border-zinc-200/90 bg-white flex flex-col items-center justify-center px-6 py-12 text-center space-y-4">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-600">
          <Mail className="h-5 w-5" />
        </div>
        <div className="max-w-md space-y-1">
          <h2 className="text-base font-semibold text-zinc-950">
            Consulta tus pedidos y facturas POS
          </h2>
          <p className="text-xs leading-relaxed text-zinc-500">
            Inicia sesión o crea una cuenta para ver el estado de tus pedidos,
            descargar tus facturas POS en PDF y revisar los correos enviados a
            tu dirección registrada.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button asChild size="sm">
            <Link to="/login">
              <LogIn className="h-3.5 w-3.5" />
              Iniciar sesión
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link to="/register">
              <UserPlus className="h-3.5 w-3.5" />
              Crear cuenta
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Registered Email Summary Header */}
      <div className="flex flex-col gap-3 rounded-lg border border-zinc-200/90 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.025)] sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <p className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
            <Mail className="h-4 w-4 text-emerald-600" />
            <span>Bandeja automática de facturas: {user.email}</span>
          </p>
          <p className="text-xs text-zinc-500">
            Cada vez que confirmas un pedido, emitimos tu factura POS en PDF y
            la enviamos automáticamente a este correo. También puedes
            descargarla o reenviarla a otra dirección.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={loading}
          className="shrink-0"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          Actualizar
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start">
        {/* Column 1: Customer Orders */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900">
              Mis Pedidos{" "}
              <span className="font-mono text-xs font-normal tabular-nums text-zinc-400">
                ({orders.length})
              </span>
            </h3>
            <Button variant="ghost" size="sm" onClick={onGoToMenu}>
              Hacer nuevo pedido
            </Button>
          </div>

          {loading && orders.length === 0 ? (
            <div className="h-40 animate-pulse rounded-lg border border-zinc-200/80 bg-zinc-100/70" />
          ) : orders.length === 0 ? (
            <div className="rounded-lg border border-dashed border-zinc-200 bg-white py-10 text-center space-y-2.5">
              <UtensilsCrossed className="mx-auto h-7 w-7 text-zinc-300" />
              <p className="text-xs font-semibold text-zinc-700">
                Aún no tienes pedidos registrados
              </p>
              <Button size="sm" onClick={onGoToMenu}>
                Ir a la Carta Digital
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
              {orders.map((order) => {
                const statusMeta = ORDER_STATUS_META[order.status];
                const linkedInvoice = order.invoiceId
                  ? invoicesById.get(order.invoiceId)
                  : undefined;

                return (
                  <div key={order.id} className="p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold tabular-nums text-zinc-950">
                            Turno #{order.turnNumber}
                          </span>
                          <Badge variant="outline" className="font-normal">
                            {order.tableNumber}
                          </Badge>
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                          {formatDateTimeCO(order.createdAt)}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium",
                          statusMeta.colorClass
                        )}
                      >
                        {TURN_STATUS_LABELS[order.status] ?? statusMeta.label}
                      </span>
                    </div>

                    <div className="border-y border-zinc-100 py-2 text-xs text-zinc-600 space-y-1">
                      {order.items.map((item, idx) => (
                        <div
                          key={`${item.productId}-${idx}`}
                          className="flex justify-between gap-3"
                        >
                          <span className="truncate">
                            <span className="font-mono tabular-nums text-zinc-400">
                              {item.quantity}x
                            </span>{" "}
                            {item.productName}
                          </span>
                          <span className="font-mono font-medium tabular-nums text-zinc-900 shrink-0">
                            {formatCOP(item.subtotal)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {order.notes && (
                      <p className="text-xs text-zinc-500 italic">
                        Nota: {order.notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold tabular-nums text-zinc-950">
                          {formatCOP(order.total)}
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          · Efectivo físico
                        </span>
                      </div>

                      {linkedInvoice && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onOpenInvoice(linkedInvoice)}
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span className="font-mono tabular-nums">
                            Factura {linkedInvoice.invoiceNumber}
                          </span>
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Column 2: POS Invoices & Simulated Email Inbox */}
        <div className="space-y-6">
          {/* POS Invoices */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900">
              Facturas POS Emitidas{" "}
              <span className="font-mono text-xs font-normal tabular-nums text-zinc-400">
                ({invoices.length})
              </span>
            </h3>

            {loading && invoices.length === 0 ? (
              <div className="h-40 animate-pulse rounded-lg border border-zinc-200/80 bg-zinc-100/70" />
            ) : invoices.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-200 bg-white py-8 text-center text-xs text-zinc-500">
                Tus facturas POS aparecerán aquí automáticamente al realizar un
                pedido.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
                {invoices.map((invoice) => (
                  <div key={invoice.id} className="p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-zinc-950">
                          <Receipt className="h-3.5 w-3.5 text-zinc-400" />
                          {invoice.invoiceNumber} · Turno #{invoice.turnNumber}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-400">
                          {formatDateTimeCO(invoice.createdAt)}
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-emerald-700">
                        {formatCOP(invoice.total)}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-500">
                      Enviada a:{" "}
                      <strong className="font-medium text-zinc-700">
                        {invoice.emailedTo.join(", ")}
                      </strong>
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <Button
                        size="sm"
                        onClick={() => onOpenInvoice(invoice)}
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Ver / Compartir
                      </Button>
                      <Button asChild size="sm" variant="outline">
                        <a
                          href={apiUrl(`/api/invoices/${invoice.id}/pdf`)}
                          download={`Factura-${invoice.invoiceNumber}.pdf`}
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </a>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Simulated Sent Email Outbox / Inbox */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900">
              Correos de Factura Enviados{" "}
              <span className="font-mono text-xs font-normal tabular-nums text-zinc-400">
                ({sentEmails.length})
              </span>
            </h3>

            {sentEmails.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-200 bg-white py-8 text-center text-xs text-zinc-500">
                Aún no hay registros de correos enviados para esta cuenta.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200/90 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.025)]">
                {sentEmails.map((email) => (
                  <div
                    key={email.id}
                    className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant={
                            email.deliveryMode === "smtp"
                              ? "success"
                              : "secondary"
                          }
                          className="text-[10px]"
                        >
                          {email.deliveryMode === "smtp"
                            ? "Enviado vía SMTP"
                            : "Bandeja de Correo Local"}
                        </Badge>
                        <span className="font-mono text-[11px] tabular-nums text-zinc-400">
                          {formatDateTimeCO(email.sentAt)}
                        </span>
                      </div>
                      <p className="truncate text-xs font-semibold text-zinc-900">
                        {email.subject}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500">
                        Para: {email.to}
                      </p>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => onPreviewEmail(email)}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Ver correo
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
