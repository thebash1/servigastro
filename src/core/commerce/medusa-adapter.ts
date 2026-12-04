import Medusa from "@medusajs/js-sdk";
import { env, hasMedusaConfig } from "@/core/config/env";
import type { MenuCategory, Order, Product } from "@/core/db/types";
import { getSingleton } from "@/core/patterns/singleton";

export interface MedusaAdapterStatus {
  connected: boolean;
  mode: "medusa_remote" | "medusa_compatible_local";
  backendUrl: string | null;
}

export interface MedusaDraftOrderLineItem {
  title: string;
  quantity: number;
  unit_price: number;
  metadata: {
    servigastro_product_id: string;
    category: MenuCategory;
    notes?: string;
  };
}

export interface MedusaDraftOrderPayload {
  currency_code: "cop";
  email: string;
  region_id: string;
  items: MedusaDraftOrderLineItem[];
  metadata: {
    servigastro_order_id: string;
    tenant_id: string;
    branch_id: string;
    turn_number: number;
    table_number: string;
    billing_cycle_month: string;
    payment_method: "cash";
    subtotal: number;
    tax: number;
    discount: number;
    total: number;
    customer_name: string;
  };
}

const VALID_CATEGORIES: ReadonlySet<MenuCategory> = new Set<MenuCategory>([
  "entradas",
  "menu_infantil",
  "desayunos",
  "almuerzos",
  "comida",
  "bebidas",
  "licores",
]);

function normalizeCategory(raw: unknown, fallback: MenuCategory = "comida"): MenuCategory {
  if (typeof raw === "string") {
    const normalized = raw.trim().toLowerCase().replace(/\s+/g, "_") as MenuCategory;
    if (VALID_CATEGORIES.has(normalized)) {
      return normalized;
    }
  }
  return fallback;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function extractMedusaPrice(variants: unknown, fallbackPrice: number): number {
  if (!Array.isArray(variants) || variants.length === 0) {
    return fallbackPrice;
  }

  const firstVariant = asRecord(variants[0]);
  if (!firstVariant) {
    return fallbackPrice;
  }

  const calculatedPrice = asRecord(firstVariant.calculated_price);
  if (calculatedPrice && typeof calculatedPrice.calculated_amount === "number") {
    return Math.round(calculatedPrice.calculated_amount);
  }

  if (Array.isArray(firstVariant.prices) && firstVariant.prices.length > 0) {
    const firstPrice = asRecord(firstVariant.prices[0]);
    if (firstPrice && typeof firstPrice.amount === "number") {
      return Math.round(firstPrice.amount);
    }
  }

  return fallbackPrice;
}

function extractMedusaStock(variants: unknown, fallbackStock: number): number {
  if (!Array.isArray(variants) || variants.length === 0) {
    return fallbackStock;
  }

  const firstVariant = asRecord(variants[0]);
  if (firstVariant && typeof firstVariant.inventory_quantity === "number") {
    return Math.max(0, Math.round(firstVariant.inventory_quantity));
  }

  return fallbackStock;
}

function extractMedusaTags(tags: unknown): string[] | undefined {
  if (!Array.isArray(tags)) {
    return undefined;
  }

  const values = tags
    .map((tag) => {
      const rec = asRecord(tag);
      return rec && typeof rec.value === "string" ? rec.value : null;
    })
    .filter((v): v is string => Boolean(v));

  return values.length > 0 ? values : undefined;
}

/**
 * Adapter Pattern around `@medusajs/js-sdk`.
 * Bridges ServiGastro's local restaurant catalog & cash-only orders with a remote
 * Medusa v2 headless commerce backend when `MEDUSA_BACKEND_URL` is configured,
 * and falls back seamlessly to Medusa-compatible local mode otherwise.
 */
export class MedusaCommerceAdapter {
  private readonly client: Medusa | null;
  private connected = false;

  constructor() {
    if (hasMedusaConfig()) {
      this.client = new Medusa({
        baseUrl: env.medusaBackendUrl,
        publishableKey: env.medusaPublishableKey || undefined,
      });
    } else {
      this.client = null;
    }
  }

  getStatus(): MedusaAdapterStatus {
    const configured = hasMedusaConfig() && this.client !== null;
    return {
      connected: configured && this.connected,
      mode: configured ? "medusa_remote" : "medusa_compatible_local",
      backendUrl: configured ? env.medusaBackendUrl : null,
    };
  }

  async syncCatalogToLocal(localProducts: Product[]): Promise<Product[]> {
    const withLocalMedusaIds = localProducts.map((product) => ({
      ...product,
      medusaProductId: product.medusaProductId ?? `medusa_local_${product.id}`,
    }));

    if (!hasMedusaConfig() || !this.client) {
      this.connected = false;
      return withLocalMedusaIds;
    }

    try {
      const response = await this.client.store.product.list();
      this.connected = true;

      const remoteList = Array.isArray(response.products) ? response.products : [];
      if (remoteList.length === 0) {
        return withLocalMedusaIds;
      }

      const defaultTenantId = localProducts[0]?.tenantId ?? "tenant_default";
      const defaultBranchId = localProducts[0]?.branchId ?? "branch_main";
      const byMedusaId = new Map(
        localProducts
          .filter((p) => Boolean(p.medusaProductId))
          .map((p) => [p.medusaProductId as string, p])
      );
      const byName = new Map(
        localProducts.map((p) => [p.name.trim().toLowerCase(), p])
      );

      return remoteList.map((rawRemote: unknown, index: number) => {
        const remote = rawRemote as unknown as Record<string, unknown>;
        const medusaId =
          typeof remote.id === "string" ? remote.id : `medusa_remote_${index}`;
        const title =
          typeof remote.title === "string" && remote.title.trim().length > 0
            ? remote.title.trim()
            : `Producto ${index + 1}`;

        const matchedLocal =
          byMedusaId.get(medusaId) ?? byName.get(title.toLowerCase());
        const metadata = asRecord(remote.metadata) ?? undefined;

        const categories = Array.isArray(remote.categories) ? remote.categories : [];
        const firstCategory = asRecord(categories[0]);
        const categorySource =
          metadata?.category ?? firstCategory?.handle ?? firstCategory?.name;

        const prepMinutes =
          typeof metadata?.prepMinutes === "number"
            ? metadata.prepMinutes
            : (matchedLocal?.prepMinutes ?? 12);

        const minStock =
          typeof metadata?.minStock === "number"
            ? metadata.minStock
            : (matchedLocal?.minStock ?? 5);

        const stockQuantity = extractMedusaStock(
          remote.variants,
          matchedLocal?.stockQuantity ?? 20
        );

        return {
          id: matchedLocal?.id ?? `prod_${medusaId}`,
          tenantId: matchedLocal?.tenantId ?? defaultTenantId,
          branchId: matchedLocal?.branchId ?? defaultBranchId,
          medusaProductId: medusaId,
          name: title,
          description:
            typeof remote.description === "string" && remote.description.trim().length > 0
              ? remote.description
              : (matchedLocal?.description ?? ""),
          category: normalizeCategory(
            categorySource,
            matchedLocal?.category ?? "comida"
          ),
          price: extractMedusaPrice(remote.variants, matchedLocal?.price ?? 0),
          imageUrl:
            typeof remote.thumbnail === "string" && remote.thumbnail.length > 0
              ? remote.thumbnail
              : matchedLocal?.imageUrl,
          prepMinutes,
          available: matchedLocal ? matchedLocal.available && stockQuantity > 0 : stockQuantity > 0,
          stockQuantity,
          minStock,
          tags: extractMedusaTags(remote.tags) ?? matchedLocal?.tags,
          metadata: {
            ...(matchedLocal?.metadata ?? {}),
            ...(metadata ?? {}),
            syncedFromMedusa: true,
          },
        };
      });
    } catch {
      this.connected = false;
      return withLocalMedusaIds;
    }
  }

  mapOrderToMedusaDraft(order: Order): MedusaDraftOrderPayload {
    return {
      currency_code: "cop",
      email: order.customerEmail,
      region_id: `reg_co_${order.tenantId}`,
      items: order.items.map((item) => ({
        title: item.productName,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        metadata: {
          servigastro_product_id: item.productId,
          category: item.category,
          ...(item.notes ? { notes: item.notes } : {}),
        },
      })),
      metadata: {
        servigastro_order_id: order.id,
        tenant_id: order.tenantId,
        branch_id: order.branchId,
        turn_number: order.turnNumber,
        table_number: order.tableNumber,
        billing_cycle_month: order.billingCycleMonth,
        payment_method: order.paymentMethod,
        subtotal: order.subtotal,
        tax: order.tax,
        discount: order.discount,
        total: order.total,
        customer_name: order.customerName,
      },
    };
  }
}

export const medusaAdapter = getSingleton(
  "medusaCommerceAdapter",
  () => new MedusaCommerceAdapter()
);
