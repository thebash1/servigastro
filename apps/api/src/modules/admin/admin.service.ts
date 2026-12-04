import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EventEmitter2 } from "@nestjs/event-emitter";
import {
  ALLIANCE_SPONSORSHIP_INFO,
  COMMERCIAL_LICENSE,
  adminCreateUserSchema,
  createExpenseSchema,
  type Expense,
  type User,
  type UserRole,
} from "@servigastro/shared";
import { StoreService } from "../../core/db/store.service";
import { CacheService } from "../../core/cache/cache.service";
import {
  AuthCryptoService,
  type SessionPayload,
} from "../../core/security/auth-crypto.service";

@Injectable()
export class AdminService {
  constructor(
    private readonly store: StoreService,
    private readonly cache: CacheService,
    private readonly authCrypto: AuthCryptoService,
    private readonly eventEmitter: EventEmitter2
  ) {}

  // ---------------------------------------------------------------------------
  // Analytics
  // ---------------------------------------------------------------------------

  async getAnalytics(session: SessionPayload) {
    const tenantId = session.tenantId;
    const cacheKey = `analytics:${tenantId}:summary`;

    const cachedResult = await this.cache.remember(cacheKey, 30, async () => {
      const db = this.store.read();
      const tenant =
        db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0];

      const tenantOrders = db.orders.filter((o) => o.tenantId === tenantId);
      const paidOrders = tenantOrders.filter((o) => o.status === "paid");
      const activeOrders = tenantOrders.filter((o) =>
        ["pending", "preparing", "ready", "delivered"].includes(o.status)
      );
      const tenantExpenses = db.expenses.filter((e) => e.tenantId === tenantId);

      const totalSalesCount = paidOrders.length;
      const totalRevenue = paidOrders.reduce((acc, o) => acc + o.total, 0);
      const totalExpenses = tenantExpenses.reduce((acc, e) => acc + e.amount, 0);

      const revenueByMonthMap = new Map<
        string,
        { month: string; revenue: number; count: number }
      >();
      for (const order of paidOrders) {
        const m = order.createdAt.slice(0, 7);
        const current = revenueByMonthMap.get(m) ?? {
          month: m,
          revenue: 0,
          count: 0,
        };
        current.revenue += order.total;
        current.count += 1;
        revenueByMonthMap.set(m, current);
      }

      const expensesByMonthMap = new Map<
        string,
        { month: string; expenses: number }
      >();
      for (const exp of tenantExpenses) {
        const m = exp.date.slice(0, 7);
        const current = expensesByMonthMap.get(m) ?? { month: m, expenses: 0 };
        current.expenses += exp.amount;
        expensesByMonthMap.set(m, current);
      }

      const allMonths = Array.from(
        new Set([
          ...revenueByMonthMap.keys(),
          ...expensesByMonthMap.keys(),
          tenant.billingCycleMonth,
        ])
      ).sort();

      const monthlySeries = allMonths.map((month) => ({
        month,
        revenue: revenueByMonthMap.get(month)?.revenue ?? 0,
        salesCount: revenueByMonthMap.get(month)?.count ?? 0,
        expenses: expensesByMonthMap.get(month)?.expenses ?? 0,
      }));

      const salesMonthsCount = Math.max(1, revenueByMonthMap.size);
      const expenseMonthsCount = Math.max(1, expensesByMonthMap.size);

      const averageMonthlyRevenue = Math.round(totalRevenue / salesMonthsCount);
      const averageMonthlyExpenses = Math.round(
        totalExpenses / expenseMonthsCount
      );
      const netProfit = totalRevenue - totalExpenses;

      const categorySalesMap = new Map<
        string,
        { category: string; revenue: number; quantity: number }
      >();
      for (const order of paidOrders) {
        for (const item of order.items) {
          const current = categorySalesMap.get(item.category) ?? {
            category: item.category,
            revenue: 0,
            quantity: 0,
          };
          current.revenue += item.subtotal;
          current.quantity += item.quantity;
          categorySalesMap.set(item.category, current);
        }
      }

      const recentInvoices = db.invoices
        .filter((inv) => inv.tenantId === tenantId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      return {
        license: COMMERCIAL_LICENSE,
        kpis: {
          totalSalesCount,
          activeOrdersCount: activeOrders.length,
          totalRevenue,
          averageMonthlyRevenue,
          totalExpenses,
          averageMonthlyExpenses,
          netProfit,
          averageTicket:
            totalSalesCount > 0
              ? Math.round(totalRevenue / totalSalesCount)
              : 0,
        },
        monthlySeries,
        categoryBreakdown: Array.from(categorySalesMap.values()).sort(
          (a, b) => b.revenue - a.revenue
        ),
        invoices: recentInvoices,
        recentAuditLogs: db.auditLogs
          .filter((l) => l.tenantId === tenantId)
          .slice(0, 15),
      };
    });

    return {
      ...cachedResult.data,
      cacheMeta: { hit: cachedResult.hit, mode: cachedResult.mode },
    };
  }

  // ---------------------------------------------------------------------------
  // Expenses
  // ---------------------------------------------------------------------------

  listExpenses(session: SessionPayload) {
    const db = this.store.read();
    const expenses = db.expenses
      .filter((e) => e.tenantId === session.tenantId)
      .sort((a, b) => b.date.localeCompare(a.date));
    return { expenses };
  }

  async createExpense(session: SessionPayload, body: unknown) {
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || "Datos de gasto inválidos"
      );
    }

    const expense: Expense = {
      id: this.store.generateId("exp"),
      tenantId: session.tenantId,
      branchId: session.branchId,
      concept: parsed.data.concept,
      category: parsed.data.category,
      amount: parsed.data.amount,
      date: parsed.data.date,
      recordedBy: session.name,
      notes: parsed.data.notes,
    };

    this.store.mutate((state) => {
      state.expenses.unshift(expense);
    });

    await this.eventEmitter.emitAsync("expense.recorded", {
      tenantId: session.tenantId,
      expenseId: expense.id,
      amount: expense.amount,
    });

    return { expense };
  }

  async deleteExpense(session: SessionPayload, id?: string) {
    if (!id) {
      throw new BadRequestException("ID requerido");
    }

    this.store.mutate((state) => {
      state.expenses = state.expenses.filter(
        (e) => !(e.id === id && e.tenantId === session.tenantId)
      );
    });

    await this.eventEmitter.emitAsync("expense.recorded", {
      tenantId: session.tenantId,
      deletedId: id,
    });

    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // Inventory (Fully unlocked — no subscription locks)
  // ---------------------------------------------------------------------------

  getInventory(session: SessionPayload) {
    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];
    const products = db.products.filter((p) => p.tenantId === tenant.id);
    const lowStock = products.filter((p) => p.stockQuantity <= p.minStock);
    const movements = db.inventoryMovements
      .filter((m) => m.tenantId === tenant.id)
      .slice(0, 50);

    return {
      products,
      lowStockCount: lowStock.length,
      movements,
    };
  }

  async recordInventoryMovement(
    session: SessionPayload,
    body: Record<string, unknown>
  ) {
    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];

    const productId = String(body.productId || "");
    const delta = Number(body.quantityDelta);
    const type =
      body.type === "out"
        ? "out"
        : body.type === "adjustment"
        ? "adjustment"
        : "in";
    const reason = String(body.reason || "Movimiento manual de inventario");

    if (!productId || !Number.isInteger(delta) || delta === 0) {
      throw new BadRequestException(
        "Indica un producto y una cantidad entera distinta de cero"
      );
    }

    const result = this.store.mutate((state) => {
      const product = state.products.find(
        (p) => p.id === productId && p.tenantId === tenant.id
      );
      if (!product) return null;

      const effectiveDelta = type === "out" ? -Math.abs(delta) : delta;
      product.stockQuantity = Math.max(
        0,
        product.stockQuantity + effectiveDelta
      );
      if (product.stockQuantity === 0) {
        product.available = false;
      }

      const mov = {
        id: this.store.generateId("inv-mov"),
        tenantId: tenant.id,
        branchId: product.branchId,
        productId: product.id,
        productName: product.name,
        type: type as "in" | "out" | "adjustment",
        quantityDelta: effectiveDelta,
        resultingStock: product.stockQuantity,
        reason,
        userId: session.userId,
        createdAt: new Date().toISOString(),
      };
      state.inventoryMovements.unshift(mov);
      return { product, movement: mov };
    });

    if (!result) {
      throw new NotFoundException("Producto no encontrado");
    }

    await this.eventEmitter.emitAsync("product.updated", {
      tenantId: tenant.id,
      productId,
    });

    return result;
  }

  // ---------------------------------------------------------------------------
  // Users & Super Admin Ownership Transfer (Unlimited staff — no plan caps)
  // ---------------------------------------------------------------------------

  listUsers(session: SessionPayload) {
    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];
    const users = db.users
      .filter((u) => u.tenantId === tenant.id)
      .map((u) => this.authCrypto.toPublicUser(u));
    const staffCount = users.filter(
      (u) => u.role !== "customer" && u.active
    ).length;

    return {
      users,
      staffCount,
      currentUserRole: session.role,
      currentUserId: session.userId,
    };
  }

  createUser(session: SessionPayload, body: unknown) {
    const parsed = adminCreateUserSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message || "Datos inválidos"
      );
    }

    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session.tenantId) ?? db.tenants[0];
    const data = parsed.data;

    if (db.users.some((u) => u.email.toLowerCase() === data.email)) {
      throw new ConflictException("Ese correo ya está registrado");
    }

    const newUser: User = {
      id: this.store.generateId("usr"),
      tenantId: tenant.id,
      branchId: data.branchId || session.branchId,
      name: data.name,
      email: data.email,
      passwordHash: this.authCrypto.hashPassword(data.password),
      role: data.role,
      phone: data.phone || "",
      active: true,
      termsAcceptedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    this.store.mutate((state) => {
      state.users.push(newUser);
    });

    this.store.appendAudit({
      tenantId: tenant.id,
      userId: session.userId,
      userName: session.name,
      action: "ADMIN_USER_CREATED",
      entity: "user",
      entityId: newUser.id,
      details: { email: newUser.email, role: newUser.role },
    });

    return { user: this.authCrypto.toPublicUser(newUser) };
  }

  async updateUser(
    session: SessionPayload,
    body: Record<string, unknown>
  ) {
    const db = this.store.read();
    const tenantId = session.tenantId;

    if (body.action === "transfer_super_admin") {
      const actingUser = db.users.find((u) => u.id === session.userId);
      if (!actingUser || actingUser.role !== "super_admin") {
        throw new ForbiddenException(
          "Solo el Super Admin propietario actual puede transferir la titularidad del negocio."
        );
      }

      const targetId = String(body.targetUserId || "");
      const targetUser = db.users.find(
        (u) => u.id === targetId && u.tenantId === tenantId && u.active
      );
      if (!targetUser) {
        throw new NotFoundException(
          "Usuario destino no encontrado o inactivo"
        );
      }
      if (targetUser.id === actingUser.id) {
        throw new BadRequestException("Ya eres el Super Admin actual");
      }

      const reason = String(
        body.reason || "Transferencia por venta del establecimiento"
      );

      this.store.mutate((state) => {
        const prevOwner = state.users.find((u) => u.id === actingUser.id);
        const nextOwner = state.users.find((u) => u.id === targetUser.id);
        if (prevOwner && nextOwner) {
          prevOwner.role = "admin";
          nextOwner.role = "super_admin";
        }
      });

      this.store.appendAudit({
        tenantId,
        userId: session.userId,
        userName: session.name,
        action: "SUPER_ADMIN_TRANSFERRED",
        entity: "tenant",
        entityId: tenantId,
        details: {
          fromUserId: actingUser.id,
          fromEmail: actingUser.email,
          toUserId: targetUser.id,
          toEmail: targetUser.email,
          reason,
        },
      });

      await this.eventEmitter.emitAsync("super_admin.transferred", {
        tenantId,
        fromUserId: actingUser.id,
        toUserId: targetUser.id,
        reason,
      });

      return {
        ok: true,
        message: `Titularidad de Super Admin transferida a ${targetUser.name} (${targetUser.email}). Tu cuenta pasó a rol Administrador.`,
      };
    }

    const userId = String(body.id || "");
    const target = db.users.find(
      (u) => u.id === userId && u.tenantId === tenantId
    );
    if (!target) {
      throw new NotFoundException("Usuario no encontrado");
    }
    if (target.role === "super_admin" && session.role !== "super_admin") {
      throw new ForbiddenException(
        "No puedes modificar al Super Admin propietario"
      );
    }

    const updated = this.store.mutate((state) => {
      const u = state.users.find((item) => item.id === userId);
      if (!u) return null;
      if (typeof body.name === "string" && body.name.trim().length >= 2) {
        u.name = body.name.trim();
      }
      if (typeof body.phone === "string") {
        u.phone = body.phone.trim();
      }
      if (typeof body.active === "boolean" && u.role !== "super_admin") {
        u.active = body.active;
      }
      if (
        typeof body.role === "string" &&
        ["admin", "cashier", "cook", "waiter", "customer"].includes(
          body.role
        ) &&
        u.role !== "super_admin"
      ) {
        u.role = body.role as UserRole;
      }
      if (typeof body.branchId === "string" && body.branchId.trim()) {
        u.branchId = body.branchId.trim();
      }
      if (typeof body.password === "string" && body.password.length >= 6) {
        u.passwordHash = this.authCrypto.hashPassword(body.password);
      }
      return this.authCrypto.toPublicUser(u);
    });

    this.store.appendAudit({
      tenantId,
      userId: session.userId,
      userName: session.name,
      action: "ADMIN_USER_UPDATED",
      entity: "user",
      entityId: userId,
    });

    return { user: updated };
  }

  deleteUser(session: SessionPayload, userId?: string) {
    if (!userId) {
      throw new BadRequestException("ID de usuario requerido");
    }

    const db = this.store.read();
    const target = db.users.find(
      (u) => u.id === userId && u.tenantId === session.tenantId
    );
    if (!target) {
      throw new NotFoundException("Usuario no encontrado");
    }
    if (target.role === "super_admin") {
      throw new BadRequestException(
        "No puedes eliminar al Super Admin. Transfiere primero la titularidad del negocio."
      );
    }
    if (target.id === session.userId) {
      throw new BadRequestException("No puedes eliminar tu propia cuenta activa");
    }

    this.store.mutate((state) => {
      state.users = state.users.filter((u) => u.id !== userId);
    });

    this.store.appendAudit({
      tenantId: session.tenantId,
      userId: session.userId,
      userName: session.name,
      action: "ADMIN_USER_DELETED",
      entity: "user",
      entityId: userId,
      details: { email: target.email },
    });

    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // Commercial License ($1,000 USD One-Time), Multi-Branch & Provider Alliances
  // ---------------------------------------------------------------------------

  getLicenseAndOrganization(session: SessionPayload | null) {
    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === session?.tenantId) ?? db.tenants[0];

    const currentCycleOrders = db.orders.filter(
      (o) =>
        o.tenantId === tenant.id &&
        o.billingCycleMonth === tenant.billingCycleMonth &&
        o.status !== "cancelled"
    ).length;

    const activeStaff = db.users.filter(
      (u) => u.tenantId === tenant.id && u.role !== "customer" && u.active
    ).length;

    const branches = db.branches.filter((b) => b.tenantId === tenant.id);

    return {
      tenant,
      license: COMMERCIAL_LICENSE,
      allianceInfo: ALLIANCE_SPONSORSHIP_INFO,
      sponsors: db.sponsors,
      branches,
      usage: {
        ordersThisCycle: currentCycleOrders,
        activeStaff,
        branchesCount: branches.length,
      },
    };
  }

  handleOrganizationAction(
    session: SessionPayload,
    body: Record<string, unknown>
  ): { statusCode: number; data: unknown } {
    const tenantId = session.tenantId;
    const db = this.store.read();
    const tenant =
      db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0];

    if (body.action === "add_branch") {
      const name = String(body.name || "").trim();
      const address = String(body.address || "").trim();
      const phone = String(body.phone || "").trim();
      if (!name || !address) {
        throw new BadRequestException(
          "Nombre y dirección de sucursal son obligatorios"
        );
      }

      const branch = this.store.mutate((state) => {
        const b = {
          id: this.store.generateId("branch"),
          tenantId,
          name,
          address,
          phone: phone || tenant.phone,
          active: true,
          isMain: false,
        };
        state.branches.push(b);
        return b;
      });

      return { statusCode: 201, data: { branch } };
    }

    if (body.action === "toggle_sponsor") {
      const sponsorId = String(body.sponsorId || "");
      const updated = this.store.mutate((state) => {
        const sp = state.sponsors.find((s) => s.id === sponsorId);
        if (!sp) return null;
        sp.active = !sp.active;
        return sp;
      });
      if (!updated) {
        throw new NotFoundException("Alianza no encontrada");
      }
      return { statusCode: 200, data: { sponsor: updated } };
    }

    if (body.action === "add_sponsor") {
      const providerName = String(body.providerName || "").trim();
      const tagline = String(body.tagline || "").trim();
      const category = String(body.category || "Proveedores").trim();
      if (!providerName || !tagline) {
        throw new BadRequestException("Proveedor y descripción requeridos");
      }
      const sponsor = this.store.mutate((state) => {
        const sp = {
          id: this.store.generateId("sp"),
          providerName,
          tagline,
          category,
          promoBadge: "Alianza Patrocinada · ServiGastro",
          annualFeeCop: 2400000,
          active: true,
          ctaLabel: "Contactar proveedor",
        };
        state.sponsors.unshift(sp);
        return sp;
      });
      return { statusCode: 201, data: { sponsor } };
    }

    throw new BadRequestException("Acción no reconocida");
  }
}
