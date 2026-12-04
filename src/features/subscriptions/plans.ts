import type { SubscriptionPlanId } from "@/core/db/types";

export interface SubscriptionPlanStrategy {
  id: SubscriptionPlanId;
  name: string;
  model: "Freemium" | "Suscripción B2B";
  monthlyPriceCop: number;
  launchPriceCop: number;
  implementationFeeCop: number;
  maxMonthlyOrders: number | null; // null = unlimited
  maxStaffUsers: number | null; // null = unlimited
  maxBranches: number | null; // null = unlimited
  features: {
    digitalMenu: boolean;
    kitchenAndWaiterFlow: boolean;
    cashierPos: boolean;
    inventoryControl: boolean;
    salesReports: boolean;
    multiBranch: boolean;
    prioritySupport: boolean;
  };
  highlights: string[];
  badge?: string;
}

/**
 * Strategy Pattern for SaaS Subscription Tiers.
 * Aligns with the user's explicit limits + ServiGastro commercial pricing (COP).
 */
export const SUBSCRIPTION_PLANS: Record<SubscriptionPlanId, SubscriptionPlanStrategy> = {
  freemium: {
    id: "freemium",
    name: "Plan Gratis (Freemium)",
    model: "Freemium",
    monthlyPriceCop: 0,
    launchPriceCop: 0,
    implementationFeeCop: 0,
    maxMonthlyOrders: 100,
    maxStaffUsers: 2,
    maxBranches: 1,
    features: {
      digitalMenu: true,
      kitchenAndWaiterFlow: true,
      cashierPos: false,
      inventoryControl: false,
      salesReports: false,
      multiBranch: false,
      prioritySupport: false,
    },
    highlights: [
      "Carta digital QR con 7 categorías",
      "Hasta 100 ventas / pedidos al mes",
      "Creación de hasta 2 usuarios operativos",
      "1 sucursal activa",
    ],
  },
  basico: {
    id: "basico",
    name: "Plan Básico",
    model: "Suscripción B2B",
    monthlyPriceCop: 119000,
    launchPriceCop: 79000,
    implementationFeeCop: 150000,
    maxMonthlyOrders: 1000,
    maxStaffUsers: 5,
    maxBranches: 1,
    features: {
      digitalMenu: true,
      kitchenAndWaiterFlow: true,
      cashierPos: true,
      inventoryControl: false,
      salesReports: false,
      multiBranch: false,
      prioritySupport: false,
    },
    highlights: [
      "Carta digital y gestión completa de pedidos",
      "Hasta 1.000 pedidos por ciclo mensual",
      "Hasta 5 usuarios (Admin, Caja, Cocina, Meseros)",
      "Facturación POS en efectivo y envío por correo",
    ],
  },
  pro: {
    id: "pro",
    name: "Plan Pro",
    model: "Suscripción B2B",
    monthlyPriceCop: 219000,
    launchPriceCop: 149000,
    implementationFeeCop: 150000,
    maxMonthlyOrders: 2500,
    maxStaffUsers: 50,
    maxBranches: 1,
    badge: "Más popular",
    features: {
      digitalMenu: true,
      kitchenAndWaiterFlow: true,
      cashierPos: true,
      inventoryControl: true,
      salesReports: true,
      multiBranch: false,
      prioritySupport: false,
    },
    highlights: [
      "Hasta 2.500 pedidos por ciclo mensual",
      "Caja + Inventario con descuento automático + Reportes de ventas",
      "Creación de hasta 50 usuarios",
      "Exportación de facturas POS PDF y analítica de gastos",
    ],
  },
  premium: {
    id: "premium",
    name: "Plan Premium",
    model: "Suscripción B2B",
    monthlyPriceCop: 349000,
    launchPriceCop: 249000,
    implementationFeeCop: 150000,
    maxMonthlyOrders: null,
    maxStaffUsers: null,
    maxBranches: null,
    badge: "Sin límites",
    features: {
      digitalMenu: true,
      kitchenAndWaiterFlow: true,
      cashierPos: true,
      inventoryControl: true,
      salesReports: true,
      multiBranch: true,
      prioritySupport: true,
    },
    highlights: [
      "Pedidos, ventas y usuarios ilimitados",
      "Varias sucursales aisladas en un solo panel",
      "Todas las funciones desbloqueadas sin restricciones",
      "Soporte prioritario dedicado JKA Devs S.A.S.",
    ],
  },
};

export function getPlanStrategy(planId: SubscriptionPlanId): SubscriptionPlanStrategy {
  return SUBSCRIPTION_PLANS[planId] ?? SUBSCRIPTION_PLANS.freemium;
}

export function canCreateOrder(planId: SubscriptionPlanId, currentMonthCount: number): {
  allowed: boolean;
  limit: number | null;
  remaining: number | null;
  message?: string;
} {
  const plan = getPlanStrategy(planId);
  if (plan.maxMonthlyOrders === null) {
    return { allowed: true, limit: null, remaining: null };
  }
  const remaining = Math.max(0, plan.maxMonthlyOrders - currentMonthCount);
  if (currentMonthCount >= plan.maxMonthlyOrders) {
    return {
      allowed: false,
      limit: plan.maxMonthlyOrders,
      remaining: 0,
      message: `Has alcanzado el cupo mensual de ${plan.maxMonthlyOrders} pedidos de tu ${plan.name}. Actualiza tu plan para continuar.`,
    };
  }
  return { allowed: true, limit: plan.maxMonthlyOrders, remaining };
}

export function canCreateStaffUser(planId: SubscriptionPlanId, currentStaffCount: number): {
  allowed: boolean;
  limit: number | null;
  message?: string;
} {
  const plan = getPlanStrategy(planId);
  if (plan.maxStaffUsers === null) {
    return { allowed: true, limit: null };
  }
  if (currentStaffCount >= plan.maxStaffUsers) {
    return {
      allowed: false,
      limit: plan.maxStaffUsers,
      message: `Tu ${plan.name} permite máximo ${plan.maxStaffUsers} usuarios internos. Mejora tu plan para agregar más personal.`,
    };
  }
  return { allowed: true, limit: plan.maxStaffUsers };
}

export const ALLIANCE_SPONSORSHIP_INFO = {
  model: "Alianzas y Patrocinio",
  annualPriceCop: 2400000,
  payer: "Proveedores de insumos, alimentos y bebidas",
  benefit: "Visibilidad destacada dentro de la carta digital y panel de restaurantes en ServiGastro.",
};
