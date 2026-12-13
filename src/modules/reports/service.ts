import { and, desc, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  cashMovements,
  categories,
  diningTables,
  orderItems,
  orders,
  products,
  users,
} from "@/lib/db/schema";
import { getEstablishmentForActor, type Actor } from "@/modules/tenancy/service";
import { assertCan } from "@/server/authorization";
import { fromCents, toCents } from "@/server/money";
import { zonedEnd, zonedStart } from "@/server/time";

export async function getReport(actor: Actor, from: string, to: string) {
  assertCan(actor.role, "reports.view");
  const establishment = await getEstablishmentForActor(actor);
  const start = zonedStart(from, establishment.timezone);
  const end = zonedEnd(to, establishment.timezone);

  const [sales] = await db
    .select({
      revenue: sql<string>`coalesce(sum(${orders.totalAmount}), 0)::text`,
      orders: sql<number>`count(*)::int`,
    })
    .from(orders)
    .where(
      and(
        eq(orders.establishmentId, actor.establishmentId),
        eq(orders.status, "closed"),
        // Pagamento parcial de mesa é um lançamento de caixa, não uma venda — já entra no "inflow"
        // abaixo (via cash_movements); contar aqui também duplicaria a receita.
        eq(orders.isTablePayment, false),
        gte(orders.closedAt, start),
        lte(orders.closedAt, end),
      ),
    );

  const [quantities] = await db
    .select({
      quantity: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::int`,
    })
    .from(orderItems)
    .innerJoin(
      orders,
      and(eq(orders.id, orderItems.orderId), eq(orders.establishmentId, orderItems.establishmentId)),
    )
    .where(
      and(
        eq(orderItems.establishmentId, actor.establishmentId),
        // Item cancelado/trocado fica no histórico, mas não foi vendido.
        isNull(orderItems.cancelledAt),
        eq(orders.status, "closed"),
        gte(orders.closedAt, start),
        lte(orders.closedAt, end),
      ),
    );

  const topProducts = await db
    .select({
      productId: orderItems.productId,
      productName: orderItems.productName,
      quantity: sql<number>`sum(${orderItems.quantity})::int`,
    })
    .from(orderItems)
    .innerJoin(
      orders,
      and(eq(orders.id, orderItems.orderId), eq(orders.establishmentId, orderItems.establishmentId)),
    )
    .where(
      and(
        eq(orderItems.establishmentId, actor.establishmentId),
        // Item cancelado/trocado fica no histórico, mas não foi vendido.
        isNull(orderItems.cancelledAt),
        eq(orders.status, "closed"),
        gte(orders.closedAt, start),
        lte(orders.closedAt, end),
      ),
    )
    .groupBy(orderItems.productId, orderItems.productName)
    .orderBy(sql`sum(${orderItems.quantity}) desc`)
    .limit(10);

  const movements = await db
    .select({
      type: cashMovements.type,
      total: sql<string>`coalesce(sum(${cashMovements.amount}), 0)::text`,
    })
    .from(cashMovements)
    .where(
      and(
        eq(cashMovements.establishmentId, actor.establishmentId),
        gte(cashMovements.occurredAt, start),
        lte(cashMovements.occurredAt, end),
      ),
    )
    .groupBy(cashMovements.type);

  const inflow = movements.find((movement) => movement.type === "in")?.total ?? "0";
  const outflow = movements.find((movement) => movement.type === "out")?.total ?? "0";

  return {
    revenue: sales?.revenue ?? "0.00",
    orderCount: sales?.orders ?? 0,
    productQuantity: quantities?.quantity ?? 0,
    topProducts,
    inflow,
    outflow,
    balance: fromCents(toCents(inflow) - toCents(outflow)),
  };
}

export async function getSalesByChannel(actor: Actor, from: string, to: string) {
  assertCan(actor.role, "reports.view");
  const establishment = await getEstablishmentForActor(actor);
  const start = zonedStart(from, establishment.timezone);
  const end = zonedEnd(to, establishment.timezone);

  return db
    .select({
      channel: orders.channel,
      total: sql<string>`coalesce(sum(${orders.totalAmount}), 0)::text`,
      count: sql<number>`count(*)::int`,
    })
    .from(orders)
    .where(
      and(
        eq(orders.establishmentId, actor.establishmentId),
        eq(orders.status, "closed"),
        // Pagamento parcial de mesa não é uma venda por canal — já está contado no total do pedido.
        eq(orders.isTablePayment, false),
        gte(orders.closedAt, start),
        lte(orders.closedAt, end),
      ),
    )
    .groupBy(orders.channel);
}

type Period = { start: Date; end: Date; timezone: string };

async function resolvePeriod(actor: Actor, from: string, to: string): Promise<Period> {
  assertCan(actor.role, "reports.view");
  const establishment = await getEstablishmentForActor(actor);
  return {
    start: zonedStart(from, establishment.timezone),
    end: zonedEnd(to, establishment.timezone),
    timezone: establishment.timezone,
  };
}

function soldItemsInPeriod(actor: Actor, period: Period) {
  return and(
    eq(orderItems.establishmentId, actor.establishmentId),
    // Item cancelado/trocado fica no histórico, mas não foi vendido.
    isNull(orderItems.cancelledAt),
    eq(orders.status, "closed"),
    gte(orders.closedAt, period.start),
    lte(orders.closedAt, period.end),
  );
}

/**
 * Itens vendidos (pedidos fechados) no período, agrupados por produto.
 * Inclui custo: usa o custo gravado no item no momento da venda; se não houver, o custo atual do produto.
 * `productIds`, se informado, restringe aos produtos escolhidos.
 */
async function soldProducts(actor: Actor, period: Period, productIds?: string[], categoryIds?: string[]) {
  const unitCost = sql`coalesce(${orderItems.unitCost}, ${products.costPrice})`;

  const rows = await db
    .select({
      productId: orderItems.productId,
      productName: sql<string>`max(${products.name})`,
      categoryId: sql<string | null>`max(${products.categoryId}::text)`,
      categoryName: sql<string | null>`max(${categories.name})`,
      quantity: sql<number>`sum(${orderItems.quantity})::int`,
      orderCount: sql<number>`count(distinct ${orderItems.orderId})::int`,
      revenue: sql<string>`sum(${orderItems.quantity} * ${orderItems.unitPrice})::text`,
      costedQuantity: sql<number>`coalesce(sum(${orderItems.quantity}) filter (where ${unitCost} is not null), 0)::int`,
      totalCost: sql<string>`coalesce(sum(${orderItems.quantity} * ${unitCost}), 0)::text`,
      currentCost: sql<string | null>`max(${products.costPrice})::text`,
    })
    .from(orderItems)
    .innerJoin(
      orders,
      and(eq(orders.id, orderItems.orderId), eq(orders.establishmentId, orderItems.establishmentId)),
    )
    .innerJoin(
      products,
      and(eq(products.id, orderItems.productId), eq(products.establishmentId, orderItems.establishmentId)),
    )
    .leftJoin(
      categories,
      and(eq(categories.id, products.categoryId), eq(categories.establishmentId, products.establishmentId)),
    )
    .where(
      and(
        soldItemsInPeriod(actor, period),
        productIds && productIds.length > 0 ? inArray(orderItems.productId, productIds) : undefined,
        categoryIds && categoryIds.length > 0 ? inArray(products.categoryId, categoryIds) : undefined,
      ),
    )
    .groupBy(orderItems.productId)
    .orderBy(sql`sum(${orderItems.quantity}) desc`, sql`max(${products.name})`);

  return rows.map((row) => {
    const revenue = toCents(row.revenue);
    const totalCost = toCents(row.totalCost);
    const costed = row.costedQuantity;
    return {
      ...row,
      revenueCents: revenue,
      totalCostCents: totalCost,
      // Custo médio por unidade entre as unidades que têm custo.
      unitCostCents: costed > 0 ? Math.round(totalCost / costed) : null,
      missingCost: row.quantity - costed,
      unitPriceCents: row.quantity > 0 ? Math.round(revenue / row.quantity) : 0,
    };
  });
}

export type ProductSalesRow = Awaited<ReturnType<typeof soldProducts>>[number];

export async function getProductSalesReport(actor: Actor, from: string, to: string) {
  const period = await resolvePeriod(actor, from, to);
  const rows = await soldProducts(actor, period);

  const quantity = rows.reduce((sum, row) => sum + row.quantity, 0);
  const revenue = rows.reduce((sum, row) => sum + row.revenueCents, 0);

  return {
    rows: rows.map((row) => ({
      ...row,
      share: quantity === 0 ? 0 : row.quantity / quantity,
    })),
    totals: { quantity, revenueCents: revenue, productCount: rows.length },
  };
}

/**
 * Relatório por produto: quantidade vendida, preço/custo unitário (médio) e totais de venda e custo.
 * `productIds`, se informado, restringe aos produtos escolhidos; sem filtro, traz todos os vendidos.
 */
export async function getProductDetailReport(actor: Actor, from: string, to: string, productIds?: string[]) {
  const period = await resolvePeriod(actor, from, to);
  const rows = await soldProducts(actor, period, productIds);

  const totals = rows.reduce(
    (acc, row) => ({
      quantity: acc.quantity + row.quantity,
      revenueCents: acc.revenueCents + row.revenueCents,
      costCents: acc.costCents + row.totalCostCents,
    }),
    { quantity: 0, revenueCents: 0, costCents: 0 },
  );

  return {
    rows: rows.map((row) => ({
      ...row,
      unitPriceCents: row.quantity > 0 ? Math.round(row.revenueCents / row.quantity) : 0,
    })),
    totals,
  };
}

/**
 * Itens vendidos (pedidos fechados) no período, agrupados por categoria (soma de todos os produtos
 * dela). `categoryIds`, se informado, restringe às categorias escolhidas.
 */
async function soldCategories(actor: Actor, period: Period, categoryIds?: string[]) {
  const unitCost = sql`coalesce(${orderItems.unitCost}, ${products.costPrice})`;

  const rows = await db
    .select({
      categoryId: products.categoryId,
      categoryName: sql<string>`max(${categories.name})`,
      productCount: sql<number>`count(distinct ${orderItems.productId})::int`,
      quantity: sql<number>`sum(${orderItems.quantity})::int`,
      orderCount: sql<number>`count(distinct ${orderItems.orderId})::int`,
      revenue: sql<string>`sum(${orderItems.quantity} * ${orderItems.unitPrice})::text`,
      costedQuantity: sql<number>`coalesce(sum(${orderItems.quantity}) filter (where ${unitCost} is not null), 0)::int`,
      totalCost: sql<string>`coalesce(sum(${orderItems.quantity} * ${unitCost}), 0)::text`,
    })
    .from(orderItems)
    .innerJoin(
      orders,
      and(eq(orders.id, orderItems.orderId), eq(orders.establishmentId, orderItems.establishmentId)),
    )
    .innerJoin(
      products,
      and(eq(products.id, orderItems.productId), eq(products.establishmentId, orderItems.establishmentId)),
    )
    .innerJoin(
      categories,
      and(eq(categories.id, products.categoryId), eq(categories.establishmentId, products.establishmentId)),
    )
    .where(
      and(
        soldItemsInPeriod(actor, period),
        categoryIds && categoryIds.length > 0 ? inArray(products.categoryId, categoryIds) : undefined,
      ),
    )
    .groupBy(products.categoryId)
    .orderBy(sql`sum(${orderItems.quantity}) desc`);

  return rows.map((row) => {
    const revenue = toCents(row.revenue);
    const totalCost = toCents(row.totalCost);
    const costed = row.costedQuantity;
    return {
      ...row,
      revenueCents: revenue,
      totalCostCents: totalCost,
      // Custo médio por unidade entre as unidades que têm custo (misturando todos os produtos da categoria).
      unitCostCents: costed > 0 ? Math.round(totalCost / costed) : null,
      missingCost: row.quantity - costed,
      unitPriceCents: row.quantity > 0 ? Math.round(revenue / row.quantity) : 0,
    };
  });
}

export type CategorySalesRow = Awaited<ReturnType<typeof soldCategories>>[number];

/**
 * Relatório por categoria: soma de todos os produtos de cada categoria (quantidade, preço/custo
 * unitário médio, totais de venda e custo). `categoryIds`, se informado, restringe às escolhidas.
 */
export async function getCategoryDetailReport(actor: Actor, from: string, to: string, categoryIds?: string[]) {
  const period = await resolvePeriod(actor, from, to);
  const [categoryRows, productRows] = await Promise.all([
    soldCategories(actor, period, categoryIds),
    // Produtos de cada categoria (mesmo filtro), para listar abaixo do total da categoria.
    soldProducts(actor, period, undefined, categoryIds),
  ]);

  const productsByCategory = new Map<string, typeof productRows>();
  for (const product of productRows) {
    if (!product.categoryId) continue;
    const current = productsByCategory.get(product.categoryId) ?? [];
    current.push(product);
    productsByCategory.set(product.categoryId, current);
  }

  const rows = categoryRows.map((row) => ({
    ...row,
    products: productsByCategory.get(row.categoryId) ?? [],
  }));

  const totals = rows.reduce(
    (acc, row) => ({
      quantity: acc.quantity + row.quantity,
      revenueCents: acc.revenueCents + row.revenueCents,
      costCents: acc.costCents + row.totalCostCents,
    }),
    { quantity: 0, revenueCents: 0, costCents: 0 },
  );

  return { rows, totals };
}

export async function getCostReport(actor: Actor, from: string, to: string) {
  const period = await resolvePeriod(actor, from, to);
  const rows = await soldProducts(actor, period);

  let revenue = 0;
  let costedRevenue = 0;
  let cost = 0;
  let quantity = 0;
  let missing = 0;
  for (const row of rows) {
    revenue += row.revenueCents;
    cost += row.totalCostCents;
    quantity += row.quantity;
    missing += row.missingCost;
    // Receita só das unidades com custo, para a margem não ficar inflada por produtos sem custo.
    if (row.quantity > 0) {
      costedRevenue += Math.round((row.revenueCents * (row.quantity - row.missingCost)) / row.quantity);
    }
  }

  return {
    rows: [...rows].sort((a, b) => b.totalCostCents - a.totalCostCents || b.quantity - a.quantity),
    totals: {
      quantity,
      revenueCents: revenue,
      costCents: cost,
      grossProfitCents: costedRevenue - cost,
      marginRate: costedRevenue === 0 ? null : (costedRevenue - cost) / costedRevenue,
      missingCostQuantity: missing,
      missingCostProducts: rows.filter((row) => row.missingCost > 0).length,
    },
  };
}

export async function getCashFlowReport(actor: Actor, from: string, to: string) {
  const period = await resolvePeriod(actor, from, to);

  const movements = await db
    .select({
      id: cashMovements.id,
      type: cashMovements.type,
      amount: cashMovements.amount,
      description: cashMovements.description,
      paymentMethod: cashMovements.paymentMethod,
      occurredAt: cashMovements.occurredAt,
      orderId: cashMovements.orderId,
      channel: orders.channel,
      customerName: orders.customerName,
      tableName: diningTables.name,
      createdBy: users.name,
    })
    .from(cashMovements)
    .leftJoin(
      orders,
      and(eq(orders.id, cashMovements.orderId), eq(orders.establishmentId, cashMovements.establishmentId)),
    )
    .leftJoin(
      diningTables,
      and(eq(diningTables.id, orders.tableId), eq(diningTables.establishmentId, orders.establishmentId)),
    )
    .leftJoin(users, eq(users.id, cashMovements.createdByUserId))
    .where(
      and(
        eq(cashMovements.establishmentId, actor.establishmentId),
        gte(cashMovements.occurredAt, period.start),
        lte(cashMovements.occurredAt, period.end),
      ),
    )
    .orderBy(desc(cashMovements.occurredAt));

  const dayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: period.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  let sales = 0;
  let salesCount = 0;
  let otherIn = 0;
  let otherInCount = 0;
  let outflow = 0;
  let outflowCount = 0;
  const days = new Map<string, { date: string; inflowCents: number; outflowCents: number }>();

  for (const movement of movements) {
    const cents = toCents(movement.amount);
    const date = dayKey.format(movement.occurredAt);
    const day = days.get(date) ?? { date, inflowCents: 0, outflowCents: 0 };
    if (movement.type === "in") {
      day.inflowCents += cents;
      if (movement.orderId) {
        sales += cents;
        salesCount += 1;
      } else {
        otherIn += cents;
        otherInCount += 1;
      }
    } else {
      day.outflowCents += cents;
      outflow += cents;
      outflowCount += 1;
    }
    days.set(date, day);
  }

  return {
    movements,
    days: [...days.values()].sort((a, b) => b.date.localeCompare(a.date)),
    totals: {
      inflowCents: sales + otherIn,
      salesCents: sales,
      salesCount,
      otherInCents: otherIn,
      otherInCount,
      outflowCents: outflow,
      outflowCount,
      balanceCents: sales + otherIn - outflow,
    },
  };
}
