import type { OrderStatus, UserRole } from "@/core/db/types";

interface StatusTransitionRule {
  next: OrderStatus[];
  allowedRoles: Record<OrderStatus, UserRole[]>;
  label: string;
  description: string;
}

/**
 * State Pattern for the ServiGastro Order Lifecycle:
 * pending (Turno asignado) -> preparing (Cocinero) -> ready (Terminado en cocina)
 * -> delivered (Entregado en mesa por Mesero) -> paid (Cobrado en efectivo en Caja)
 */
export const ORDER_STATE_MACHINE: Record<OrderStatus, StatusTransitionRule> = {
  pending: {
    next: ["preparing", "cancelled"],
    allowedRoles: {
      pending: [],
      preparing: ["cook", "admin", "super_admin"],
      ready: [],
      delivered: [],
      paid: [],
      cancelled: ["admin", "super_admin", "cashier", "cook"],
    },
    label: "En cola de cocina",
    description: "Pedido registrado con turno asignado, esperando preparación.",
  },
  preparing: {
    next: ["ready", "cancelled"],
    allowedRoles: {
      pending: [],
      preparing: [],
      ready: ["cook", "admin", "super_admin"],
      delivered: [],
      paid: [],
      cancelled: ["admin", "super_admin", "cook"],
    },
    label: "En preparación",
    description: "El cocinero está preparando esta orden.",
  },
  ready: {
    next: ["delivered"],
    allowedRoles: {
      pending: [],
      preparing: [],
      ready: [],
      delivered: ["waiter", "admin", "super_admin"],
      paid: [],
      cancelled: [],
    },
    label: "Lista para recoger",
    description: "Terminada en cocina. El mesero debe recogerla y llevarla a la mesa.",
  },
  delivered: {
    next: ["paid"],
    allowedRoles: {
      pending: [],
      preparing: [],
      ready: [],
      delivered: [],
      paid: ["cashier", "admin", "super_admin"],
      cancelled: [],
    },
    label: "Entregada en mesa",
    description: "El mesero entregó el pedido. Pendiente de cobro en efectivo en caja.",
  },
  paid: {
    next: [],
    allowedRoles: {
      pending: [],
      preparing: [],
      ready: [],
      delivered: [],
      paid: [],
      cancelled: [],
    },
    label: "Pagada (Efectivo)",
    description: "Venta cerrada en efectivo con factura POS emitida.",
  },
  cancelled: {
    next: [],
    allowedRoles: {
      pending: [],
      preparing: [],
      ready: [],
      delivered: [],
      paid: [],
      cancelled: [],
    },
    label: "Anulada",
    description: "Orden cancelada con registro de auditoría.",
  },
};

export function validateOrderTransition(
  current: OrderStatus,
  target: OrderStatus,
  role: UserRole
): { ok: true } | { ok: false; error: string } {
  const rule = ORDER_STATE_MACHINE[current];
  if (!rule.next.includes(target)) {
    return {
      ok: false,
      error: `Transición inválida de "${rule.label}" a "${ORDER_STATE_MACHINE[target].label}".`,
    };
  }
  const permittedRoles = rule.allowedRoles[target] || [];
  if (!permittedRoles.includes(role)) {
    return {
      ok: false,
      error: `El rol "${role}" no tiene permisos para cambiar la orden a "${ORDER_STATE_MACHINE[target].label}".`,
    };
  }
  return { ok: true };
}
