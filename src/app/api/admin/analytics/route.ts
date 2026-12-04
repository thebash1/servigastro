import { NextResponse } from "next/server";
import { dbStore } from "@/core/db/store";
import { cacheService } from "@/core/cache/redis-cache";
import { getSessionFromCookies, hasRequiredRole } from "@/core/security/auth";
import { getPlanStrategy } from "@/features/subscriptions/plans";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session || !hasRequiredRole(session.role, ["admin", "super_admin"])) {
    return NextResponse.json({ error: "Acceso restringido a administradores" }, { status: 403 });
  }

  const tenantId = session.tenantId;
  const cacheKey = `analytics:${tenantId}:summary`;

  const cachedResult = await cacheService.remember(cacheKey, 30, async () => {
    const db = dbStore.read();
    const tenant = db.tenants.find((t) => t.id === tenantId) ?? db.tenants[0];
    const plan = getPlanStrategy(tenant.planId);

    const tenantOrders = db.orders.filter((o) => o.tenantId === tenantId);
    const paidOrders = tenantOrders.filter((o) => o.status === "paid");
    const activeOrders = tenantOrders.filter((o) =>
      ["pending", "preparing", "ready", "delivered"].includes(o.status)
    );
    const tenantExpenses = db.expenses.filter((e) => e.tenantId === tenantId);

    const totalSalesCount = paidOrders.length;
    const totalRevenue = paidOrders.reduce((acc, o) => acc + o.total, 0);
    const totalExpenses = tenantExpenses.reduce((acc, e) => acc + e.amount, 0);

    // Group revenue by YYYY-MM
    const revenueByMonthMap = new Map<string, { month: string; revenue: number; count: number }>();
    for (const order of paidOrders) {
      const m = order.createdAt.slice(0, 7);
      const current = revenueByMonthMap.get(m) ?? { month: m, revenue: 0, count: 0 };
      current.revenue += order.total;
      current.count += 1;
      revenueByMonthMap.set(m, current);
    }

    // Group expenses by YYYY-MM
    const expensesByMonthMap = new Map<string, { month: string; expenses: number }>();
    for (const exp of tenantExpenses) {
      const m = exp.date.slice(0, 7);
      const current = expensesByMonthMap.get(m) ?? { month: m, expenses: 0 };
      current.expenses += exp.amount;
      expensesByMonthMap.set(m, current);
    }

    const allMonths = Array.from(
      new Set([...revenueByMonthMap.keys(), ...expensesByMonthMap.keys(), tenant.billingCycleMonth])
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
    const averageMonthlyExpenses = Math.round(totalExpenses / expenseMonthsCount);
    const netProfit = totalRevenue - totalExpenses;

    // Revenue by category
    const categorySalesMap = new Map<string, { category: string; revenue: number; quantity: number }>();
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
      plan,
      reportsEnabledByPlan: plan.features.salesReports,
      kpis: {
        totalSalesCount,
        activeOrdersCount: activeOrders.length,
        totalRevenue,
        averageMonthlyRevenue,
        totalExpenses,
        averageMonthlyExpenses,
        netProfit,
        averageTicket: totalSalesCount > 0 ? Math.round(totalRevenue / totalSalesCount) : 0,
      },
      monthlySeries,
      categoryBreakdown: Array.from(categorySalesMap.values()).sort(
        (a, b) => b.revenue - a.revenue
      ),
      invoices: recentInvoices,
      recentAuditLogs: db.auditLogs.filter((l) => l.tenantId === tenantId).slice(0, 15),
    };
  });

  return NextResponse.json({
    ...cachedResult.data,
    cacheMeta: { hit: cachedResult.hit, mode: cachedResult.mode },
  });
}
