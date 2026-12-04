import type { MenuCategory, OrderStatus, UserRole } from "./types";

export interface MenuCategoryMeta {
  id: MenuCategory;
  label: string;
  shortLabel: string;
  description: string;
}

export interface OrderStatusMeta {
  label: string;
  colorClass: string;
}

const copNumberFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const usdNumberFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const bogotaDateTimeFormatter = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

/**
 * Formats an integer/decimal COP value consistently as `$ 24.500` (es-CO).
 */
export function formatCOP(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  const absFormatted = copNumberFormatter.format(Math.abs(safeAmount));
  return safeAmount < 0 ? `-$ ${absFormatted}` : `$ ${absFormatted}`;
}

/**
 * Formats a USD license value consistently as `$1,000 USD`.
 */
export function formatUSD(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  const absFormatted = usdNumberFormatter.format(Math.abs(safeAmount));
  return safeAmount < 0 ? `-$${absFormatted} USD` : `$${absFormatted} USD`;
}

/**
 * Formats an ISO timestamp into Colombia local date/time (`America/Bogota`).
 */
export function formatDateTimeCO(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return bogotaDateTimeFormatter.format(date).replace(/\u00A0/g, " ");
}

export const MENU_CATEGORIES: MenuCategoryMeta[] = [
  {
    id: "entradas",
    label: "Entradas",
    shortLabel: "Entradas",
    description: "Acompañamientos, pasabocas y porciones para compartir.",
  },
  {
    id: "menu_infantil",
    label: "Menú Infantil",
    shortLabel: "Infantil",
    description: "Platos pensados para los más pequeños de la mesa.",
  },
  {
    id: "desayunos",
    label: "Desayunos",
    shortLabel: "Desayunos",
    description: "Opciones tradicionales de la mañana y café recién hecho.",
  },
  {
    id: "almuerzos",
    label: "Almuerzos",
    shortLabel: "Almuerzos",
    description: "Corrientes, ejecutivos y especiales del mediodía.",
  },
  {
    id: "comida",
    label: "Comida",
    shortLabel: "Comida",
    description: "Platos fuertes, parrilla, cenas y comidas rápidas.",
  },
  {
    id: "bebidas",
    label: "Bebidas",
    shortLabel: "Bebidas",
    description: "Jugos naturales, gaseosas, limonadas y bebidas frías o calientes.",
  },
  {
    id: "licores",
    label: "Licores",
    shortLabel: "Licores",
    description: "Cervezas, cócteles y licores para mayores de edad.",
  },
];

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super Admin",
  admin: "Administrador",
  cashier: "Caja",
  cook: "Cocinero",
  waiter: "Mesero",
  customer: "Cliente",
};

export const ORDER_STATUS_META: Record<OrderStatus, OrderStatusMeta> = {
  pending: {
    label: "Pendiente",
    colorClass: "bg-amber-50 text-amber-800 border-amber-200/80",
  },
  preparing: {
    label: "En preparación",
    colorClass: "bg-zinc-100 text-zinc-800 border-zinc-300/80",
  },
  ready: {
    label: "Listo para entregar",
    colorClass: "bg-emerald-50 text-emerald-800 border-emerald-200/80",
  },
  delivered: {
    label: "Entregado",
    colorClass: "bg-blue-50 text-blue-800 border-blue-200/80",
  },
  paid: {
    label: "Pagado",
    colorClass: "bg-emerald-50 text-emerald-900 border-emerald-200",
  },
  cancelled: {
    label: "Cancelado",
    colorClass: "bg-red-50 text-red-700 border-red-200/80",
  },
};
