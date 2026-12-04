import type { LicenseModelId } from "./types";

export interface CommercialLicenseOffer {
  id: LicenseModelId;
  companyName: string;
  name: string;
  billingType: "Pago Único";
  oneTimePriceUsd: number;
  currency: "USD";
  unlimitedOrders: true;
  unlimitedStaffUsers: true;
  unlimitedBranches: true;
  features: {
    digitalMenu: true;
    kitchenAndWaiterFlow: true;
    cashierPos: true;
    inventoryControl: true;
    salesReports: true;
    multiBranch: true;
    realtimeWebSockets: true;
  };
  includedHighlights: string[];
  maintenancePolicy: {
    title: string;
    description: string;
    pricingModel: string;
  };
  customFeaturesPolicy: {
    title: string;
    description: string;
    pricingModel: string;
  };
}

/**
 * Commercial Licensing Model — KoreLabs S.A.S.
 * One-time software license ($1,000 USD) with all modules unlocked and no subscription limits.
 * Ongoing maintenance and custom features (before or after go-live) are estimated separately.
 */
export const COMMERCIAL_LICENSE: CommercialLicenseOffer = {
  id: "one_time_license",
  companyName: "KoreLabs S.A.S.",
  name: "Licencia Completa ServiGastro",
  billingType: "Pago Único",
  oneTimePriceUsd: 1000,
  currency: "USD",
  unlimitedOrders: true,
  unlimitedStaffUsers: true,
  unlimitedBranches: true,
  features: {
    digitalMenu: true,
    kitchenAndWaiterFlow: true,
    cashierPos: true,
    inventoryControl: true,
    salesReports: true,
    multiBranch: true,
    realtimeWebSockets: true,
  },
  includedHighlights: [
    "Pago único de $1,000 USD — sin cuotas mensuales ni suscripciones",
    "Todos los módulos desbloqueados: Carta Digital (7 categorías), KDS Cocina, Meseros, Caja POS en efectivo, Facturación PDF, Inventario y Analítica",
    "Pedidos, usuarios internos y múltiples sucursales sin bloqueos ni topes artificiales",
    "Operación en tiempo real vía WebSockets y transferencia formal de Super Admin",
  ],
  maintenancePolicy: {
    title: "Mantenimiento del Software",
    description:
      "Soporte técnico continuo, actualizaciones preventivas y correctivas, monitoreo, respaldos y acompañamiento operativo.",
    pricingModel: "Costo adicional estimado y cotizado por KoreLabs S.A.S.",
  },
  customFeaturesPolicy: {
    title: "Nuevas Funcionalidades a Medida",
    description:
      "Diseño, desarrollo e incorporación de módulos adicionales, integraciones o personalizaciones propuestas por el cliente antes o después de estar operando el producto.",
    pricingModel: "Cotización independiente según alcance técnico con KoreLabs S.A.S.",
  },
};

export const ALLIANCE_SPONSORSHIP_INFO = {
  model: "Alianzas y Patrocinio de Proveedores",
  annualPriceCop: 2400000,
  payer: "Proveedores de insumos, alimentos y bebidas",
  benefit:
    "Visibilidad destacada dentro de la carta digital y panel operativo del establecimiento en ServiGastro.",
};
