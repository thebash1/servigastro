import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import { createProductSchema, type Product } from "@servigastro/shared";
import { StoreService } from "../../core/db/store.service";
import { CacheService } from "../../core/cache/cache.service";
import type { SessionPayload } from "../../core/security/auth-crypto.service";

@Injectable()
export class MenuService {
  constructor(
    private readonly store: StoreService,
    private readonly cache: CacheService,
    private readonly eventEmitter: EventEmitter2
  ) {}

  async listMenu(
    session: SessionPayload | null,
    category = "all",
    includeUnavailable = false
  ) {
    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session?.tenantId) ?? db.tenants[0];

    const cacheKey = `menu:${tenant.id}:${category}:${includeUnavailable}`;
    const cached = await this.cache.remember(cacheKey, 45, async () => {
      const filtered = db.products.filter((p) => {
        if (p.tenantId !== tenant.id) return false;
        if (!includeUnavailable && !p.available) return false;
        if (category !== "all" && p.category !== category) return false;
        return true;
      });
      const sponsors = db.sponsors.filter((s) => s.active);
      return {
        products: filtered,
        sponsors,
        tenant: {
          id: tenant.id,
          name: tenant.name,
          city: tenant.city,
          address: tenant.address,
          licenseModel: tenant.licenseModel,
          taxRate: tenant.settings.taxRate,
          cashOnly: tenant.settings.cashOnly,
        },
      };
    });

    return {
      ...cached.data,
      cacheMeta: { hit: cached.hit, mode: cached.mode },
    };
  }

  async createProduct(session: SessionPayload, body: unknown) {
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || "Datos de producto inválidos"
      );
    }

    const product: Product = {
      id: this.store.generateId("prod"),
      tenantId: session.tenantId,
      branchId: parsed.data.branchId || session.branchId,
      name: parsed.data.name,
      description: parsed.data.description,
      category: parsed.data.category,
      price: parsed.data.price,
      prepMinutes: parsed.data.prepMinutes,
      available: parsed.data.available,
      stockQuantity: parsed.data.stockQuantity,
      minStock: parsed.data.minStock,
    };

    this.store.mutate((state) => {
      state.products.unshift(product);
    });

    await this.eventEmitter.emitAsync("product.updated", {
      tenantId: session.tenantId,
      productId: product.id,
    });

    return { product };
  }

  async updateProduct(
    session: SessionPayload,
    body: Record<string, unknown>
  ) {
    const productId = String(body.id || "");
    if (!productId) {
      throw new BadRequestException("ID de producto requerido");
    }

    const updated = this.store.mutate((state) => {
      const prod = state.products.find(
        (p) => p.id === productId && p.tenantId === session.tenantId
      );
      if (!prod) return null;
      if (typeof body.name === "string" && body.name.trim()) {
        prod.name = body.name.trim();
      }
      if (typeof body.description === "string") {
        prod.description = body.description.trim();
      }
      if (typeof body.price === "number" && body.price >= 500) {
        prod.price = Math.round(body.price);
      }
      if (typeof body.available === "boolean") {
        prod.available = body.available;
      }
      if (typeof body.stockQuantity === "number" && body.stockQuantity >= 0) {
        prod.stockQuantity = Math.round(body.stockQuantity);
      }
      if (typeof body.category === "string") {
        prod.category = body.category as Product["category"];
      }
      return prod;
    });

    if (!updated) {
      throw new NotFoundException("Producto no encontrado");
    }

    await this.eventEmitter.emitAsync("product.updated", {
      tenantId: session.tenantId,
      productId,
    });

    return { product: updated };
  }

  async deleteProduct(session: SessionPayload, id?: string) {
    if (!id) {
      throw new BadRequestException("ID requerido");
    }

    this.store.mutate((state) => {
      state.products = state.products.filter(
        (p) => !(p.id === id && p.tenantId === session.tenantId)
      );
    });

    await this.eventEmitter.emitAsync("product.updated", {
      tenantId: session.tenantId,
      productId: id,
    });

    return { ok: true };
  }
}
