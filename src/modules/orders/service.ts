import { and, count, desc, eq, inArray, isNull, max, sql } from "drizzle-orm";

import { db, type Tx } from "@/lib/db";
import {
  deliverySettings,
  diningTables,
  establishments,
  orderItemPayments,
  orderItems,
  orders,
  products,
  type PaymentMethod,
} from "@/lib/db/schema";
import { activeOrderStatuses, type OrderStatus } from "@/lib/db/schema";
import { loadProductConfig, resolveItemSelection, type ItemSelection } from "@/modules/catalog/variations";
import { formatAddress, getAddress, type Customer } from "@/modules/customers/service";
import type { Actor } from "@/modules/tenancy/service";
import { assertCan } from "@/server/authorization";
import { AppError } from "@/server/errors";
import { fromCents, toCents } from "@/server/money";
import { transaction } from "@/server/transaction";

import { recordSale } from "@/modules/cash/service";
import { canCloseFrom } from "@/lib/order-closing";
import { isPaymentMethod } from "@/lib/payment-methods";
import { groupOrderItems, itemDetailWanted, itemTitle } from "@/lib/order-item-options";

const kitchenTransitions: Partial<Record<OrderStatus, OrderStatus>> = {
  pending: "preparing",
  preparing: "ready",
};

export type ItemInput = { productId: string; quantity: number } & ItemSelection;

/** Ordena por produto para que transações concorrentes travem os produtos sempre na mesma ordem. */
function byProduct<T extends { productId: string }>(items: readonly T[]) {
  return [...items].sort((a, b) => a.productId.localeCompare(b.productId));
}

const deliveryColumns = {
  customerPhone: orders.customerPhone,
  deliveryAddress: orders.deliveryAddress,
  deliveryFee: orders.deliveryFee,
  paymentMethod: orders.paymentMethod,
  changeFor: orders.changeFor,
};

/** Limite de pedidos de delivery aguardando aceite por cliente (protege contra abuso/spam). */
const MAX_PENDING_DELIVERY_ORDERS = 3;

export async function listOrders(establishmentId: string, statuses?: OrderStatus[]) {
  const rows = await db
    .select({
      id: orders.id,
      sequence: orders.sequence,
      status: orders.status,
      channel: orders.channel,
      totalAmount: orders.totalAmount,
      customerName: orders.customerName,
      notes: orders.notes,
      createdAt: orders.createdAt,
      closedAt: orders.closedAt,
      tableId: orders.tableId,
      tableName: diningTables.name,
      ...deliveryColumns,
    })
    .from(orders)
    .leftJoin(
      diningTables,
      and(eq(diningTables.id, orders.tableId), eq(diningTables.establishmentId, orders.establishmentId)),
    )
    .where(
      and(
        eq(orders.establishmentId, establishmentId),
        statuses ? inArray(orders.status, statuses) : undefined,
      ),
    )
    .orderBy(desc(orders.createdAt));

  return rows;
}

export async function getOrder(establishmentId: string, orderId: string) {
  const [match] = await db
    .select({
      id: orders.id,
      sequence: orders.sequence,
      status: orders.status,
      channel: orders.channel,
      totalAmount: orders.totalAmount,
      customerName: orders.customerName,
      notes: orders.notes,
      createdAt: orders.createdAt,
      closedAt: orders.closedAt,
      tableId: orders.tableId,
      tableName: diningTables.name,
      ...deliveryColumns,
    })
    .from(orders)
    .leftJoin(
      diningTables,
      and(
        eq(diningTables.id, orders.tableId),
        eq(diningTables.establishmentId, orders.establishmentId),
      ),
    )
    .where(and(eq(orders.establishmentId, establishmentId), eq(orders.id, orderId)))
    .limit(1);

  if (!match) {
    throw new AppError("not_found", "Pedido não encontrado.");
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(and(eq(orderItems.establishmentId, establishmentId), eq(orderItems.orderId, orderId)));

  return { ...match, items };
}

export async function createWaiterOrder(
  actor: Actor,
  input: { tableId: string; notes?: string; items?: ItemInput[] },
) {
  assertCan(actor.role, "orders.create");

  return transaction(async (tx) => {
    const [table] = await tx
      .select({ id: diningTables.id })
      .from(diningTables)
      .where(
        and(
          eq(diningTables.id, input.tableId),
          eq(diningTables.establishmentId, actor.establishmentId),
          isNull(diningTables.deletedAt),
        ),
      )
      .limit(1);

    if (!table) {
      throw new AppError("not_found", "Mesa não encontrada.");
    }

    const [order] = await tx
      .insert(orders)
      .values({
        establishmentId: actor.establishmentId,
        tableId: table.id,
        channel: "waiter",
        createdByUserId: actor.userId,
        notes: input.notes?.trim() || null,
      })
      .returning();

    for (const item of byProduct(input.items ?? [])) {
      await addItem(tx, actor.establishmentId, order.id, item, "add");
    }

    const totalAmount = await recomputeTotal(tx, actor.establishmentId, order.id);
    return { ...order, totalAmount };
  });
}

export async function createCatalogOrder(
  slug: string,
  input: { customerName?: string; notes?: string; items: ItemInput[] },
) {
  if (input.items.length === 0) {
    throw new AppError("empty_order", "Inclua ao menos um produto.");
  }

  const { getPublicEstablishment } = await import("@/modules/tenancy/service");
  const establishment = await getPublicEstablishment(slug);

  return transaction(async (tx) => {
    const [order] = await tx
      .insert(orders)
      .values({
        establishmentId: establishment.id,
        channel: "catalog",
        customerName: input.customerName?.trim() || null,
        notes: input.notes?.trim() || null,
      })
      .returning();

    for (const item of byProduct(input.items)) {
      await addItem(tx, establishment.id, order.id, item, "add");
    }

    const totalAmount = await recomputeTotal(tx, establishment.id, order.id);
    return { id: order.id, totalAmount, createdAt: order.createdAt };
  });
}

/**
 * Venda avulsa lançada pelo caixa, sem mesa (ex.: balcão, cliente que pede e leva, retirada). Fica
 * pendente como qualquer pedido — aparece em Pedidos para a cozinha preparar e em Caixa para fechar
 * quando o cliente pagar. Pode haver várias ao mesmo tempo.
 */
export async function createCounterOrder(
  actor: Actor,
  input: { items: ItemInput[]; paymentMethod?: PaymentMethod; customerName?: string; notes?: string },
) {
  // Só cria o pedido (fica pendente); a forma de pagamento é escolhida no fechamento, não aqui.
  assertCan(actor.role, "orders.create");
  if (input.items.length === 0) {
    throw new AppError("empty_order", "Inclua ao menos um produto.");
  }

  return transaction(async (tx) => {
    const [order] = await tx
      .insert(orders)
      .values({
        establishmentId: actor.establishmentId,
        channel: "counter",
        createdByUserId: actor.userId,
        paymentMethod: input.paymentMethod ?? null,
        customerName: input.customerName?.trim() || null,
        notes: input.notes?.trim() || null,
      })
      .returning();

    for (const item of byProduct(input.items)) {
      await addItem(tx, actor.establishmentId, order.id, item, "add");
    }

    const totalAmount = await recomputeTotal(tx, actor.establishmentId, order.id);
    return { ...order, totalAmount };
  });
}

/** Pedido de delivery feito pelo cliente logado no cardápio digital. */
export async function createDeliveryOrder(
  customer: Customer,
  input: {
    addressId: string;
    paymentMethod: PaymentMethod;
    changeFor?: string;
    notes?: string;
    items: ItemInput[];
  },
) {
  if (input.items.length === 0) {
    throw new AppError("empty_order", "Seu carrinho está vazio.");
  }

  const address = await getAddress(customer, input.addressId);

  return transaction(async (tx) => {
    const [store] = await tx
      .select({
        status: establishments.status,
        isOpen: establishments.isOpen,
        deletedAt: establishments.deletedAt,
        deliveryEnabled: deliverySettings.enabled,
        fee: deliverySettings.fee,
        freeDeliveryFrom: deliverySettings.freeDeliveryFrom,
        paymentMethods: deliverySettings.paymentMethods,
      })
      .from(establishments)
      .leftJoin(deliverySettings, eq(deliverySettings.establishmentId, establishments.id))
      .where(eq(establishments.id, customer.establishmentId))
      .limit(1);

    if (!store || store.deletedAt || store.status !== "active" || !store.isOpen) {
      throw new AppError("store_closed", "A loja está fechada no momento. Tente novamente mais tarde.");
    }
    if (!store.deliveryEnabled) {
      throw new AppError("delivery_disabled", "Esta loja não está aceitando pedidos de delivery.");
    }
    if (!store.paymentMethods?.includes(input.paymentMethod)) {
      throw new AppError("invalid_payment_method", "Forma de pagamento não aceita por esta loja.");
    }

    const [pending] = await tx
      .select({ total: count() })
      .from(orders)
      .where(
        and(
          eq(orders.establishmentId, customer.establishmentId),
          eq(orders.customerId, customer.id),
          eq(orders.status, "pending"),
        ),
      );
    if ((pending?.total ?? 0) >= MAX_PENDING_DELIVERY_ORDERS) {
      throw new AppError(
        "too_many_pending",
        "Você já tem pedidos aguardando a loja. Aguarde a confirmação antes de enviar outro.",
      );
    }

    const [order] = await tx
      .insert(orders)
      .values({
        establishmentId: customer.establishmentId,
        channel: "delivery",
        customerId: customer.id,
        customerName: customer.name,
        customerPhone: customer.phone,
        deliveryAddress: formatAddress(address),
        deliveryFee: store.fee ?? "0",
        paymentMethod: input.paymentMethod,
        notes: input.notes?.trim() || null,
      })
      .returning();

    for (const item of byProduct(input.items)) {
      // Itens iguais (mesma variação/opções) são somados na mesma linha.
      const quantity = await addItem(tx, customer.establishmentId, order.id, item, "add");
      if (quantity > 99) {
        throw new AppError("invalid_quantity", "Quantidade máxima por item: 99.");
      }
    }

    if (store.freeDeliveryFrom !== null && toCents(store.fee ?? "0") > 0) {
      // Entrega grátis a partir de um subtotal: zera a taxa antes de calcular o total.
      const items = await tx
        .select({ quantity: orderItems.quantity, unitPrice: orderItems.unitPrice })
        .from(orderItems)
        .where(and(eq(orderItems.establishmentId, customer.establishmentId), eq(orderItems.orderId, order.id)));
      const subtotal = items.reduce((sum, item) => sum + item.quantity * toCents(item.unitPrice), 0);
      if (subtotal >= toCents(store.freeDeliveryFrom)) {
        await tx.update(orders).set({ deliveryFee: "0" }).where(eq(orders.id, order.id));
      }
    }

    const totalAmount = await recomputeTotal(tx, customer.establishmentId, order.id);

    if (input.paymentMethod === "cash" && input.changeFor?.trim()) {
      let changeCents: number;
      try {
        changeCents = toCents(input.changeFor.trim().replace(",", "."));
      } catch {
        changeCents = Number.NaN;
      }
      if (!Number.isFinite(changeCents) || changeCents < toCents(totalAmount)) {
        throw new AppError("invalid_change", "O troco precisa ser para um valor igual ou maior que o total do pedido.");
      }
      await tx.update(orders).set({ changeFor: fromCents(changeCents) }).where(eq(orders.id, order.id));
    }

    return { id: order.id, totalAmount };
  });
}

/** Pedidos do cliente (mais recentes primeiro), com itens. */
export async function listCustomerOrders(customer: Customer, limit = 20) {
  const rows = await db
    .select({
      id: orders.id,
      status: orders.status,
      totalAmount: orders.totalAmount,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
      notes: orders.notes,
      ...deliveryColumns,
    })
    .from(orders)
    .where(and(eq(orders.establishmentId, customer.establishmentId), eq(orders.customerId, customer.id)))
    .orderBy(desc(orders.createdAt))
    .limit(limit);

  return withItems(customer.establishmentId, rows);
}

export async function getCustomerOrdersVersion(customer: Customer) {
  const [row] = await db
    .select({ lastUpdate: max(orders.updatedAt), total: count() })
    .from(orders)
    .where(and(eq(orders.establishmentId, customer.establishmentId), eq(orders.customerId, customer.id)));

  return `${row?.lastUpdate?.getTime() ?? 0}:${row?.total ?? 0}`;
}

export async function upsertOrderItem(actor: Actor, orderId: string, item: ItemInput) {
  assertCan(actor.role, "orders.updateItems");

  return transaction(async (tx) => {
    const order = await lockPendingOrder(tx, actor.establishmentId, orderId);
    await addItem(tx, actor.establishmentId, order.id, item, "set");
    const totalAmount = await recomputeTotal(tx, actor.establishmentId, order.id);
    return { orderId: order.id, totalAmount };
  });
}

export async function removeOrderItem(actor: Actor, orderId: string, itemId: string) {
  assertCan(actor.role, "orders.updateItems");

  return transaction(async (tx) => {
    const order = await lockPendingOrder(tx, actor.establishmentId, orderId);
    await assertItemNotPaid(tx, actor.establishmentId, itemId);
    const removed = await tx
      .delete(orderItems)
      .where(
        and(
          eq(orderItems.id, itemId),
          eq(orderItems.orderId, order.id),
          eq(orderItems.establishmentId, actor.establishmentId),
        ),
      )
      .returning();

    if (removed.length === 0) {
      throw new AppError("not_found", "Item não encontrado.");
    }
    await restoreStock(tx, actor.establishmentId, removed);

    const totalAmount = await recomputeTotal(tx, actor.establishmentId, order.id);
    return { orderId: order.id, totalAmount };
  });
}

/**
 * Cancela um item já enviado à cozinha (cliente desistiu): diferente de `removeOrderItem`, funciona em
 * qualquer status em andamento (não só pendente) e não apaga o registro — marca como cancelado, para
 * ficar no histórico (relatório de desperdício/erros). Sai do total e devolve ao estoque.
 */
export async function cancelOrderItem(actor: Actor, orderId: string, itemId: string, reason?: string) {
  assertCan(actor.role, "orders.cancel");

  return transaction(async (tx) => {
    const order = await lockOrder(tx, actor.establishmentId, orderId);
    if (order.status === "closed" || order.status === "cancelled") {
      throw new AppError("final_order", "Pedidos fechados ou cancelados não podem ser alterados.");
    }

    await assertItemNotPaid(tx, actor.establishmentId, itemId);

    const [cancelled] = await tx
      .update(orderItems)
      .set({ cancelledAt: new Date(), cancelReason: reason?.trim() || null, updatedAt: new Date() })
      .where(
        and(
          eq(orderItems.id, itemId),
          eq(orderItems.orderId, order.id),
          eq(orderItems.establishmentId, actor.establishmentId),
          isNull(orderItems.cancelledAt),
        ),
      )
      .returning();

    if (!cancelled) {
      throw new AppError("not_found", "Item não encontrado (ou já cancelado).");
    }

    await restoreStock(tx, actor.establishmentId, [cancelled]);
    const totalAmount = await recomputeTotal(tx, actor.establishmentId, order.id);
    return { orderId: order.id, totalAmount };
  });
}

/**
 * Troca um item por outro produto: cancela o item atual (mesma regra de `cancelOrderItem`) e inclui o
 * novo item na mesma transação. Ex.: cliente pediu H2O, decidiu por uma Coca.
 */
export async function swapOrderItem(actor: Actor, orderId: string, itemId: string, newItem: ItemInput) {
  assertCan(actor.role, "orders.cancel");

  return transaction(async (tx) => {
    const order = await lockOrder(tx, actor.establishmentId, orderId);
    if (order.status === "closed" || order.status === "cancelled") {
      throw new AppError("final_order", "Pedidos fechados ou cancelados não podem ser alterados.");
    }

    await assertItemNotPaid(tx, actor.establishmentId, itemId);

    const [newProduct] = await tx
      .select({ name: products.name })
      .from(products)
      .where(and(eq(products.id, newItem.productId), eq(products.establishmentId, actor.establishmentId)))
      .limit(1);

    const [cancelled] = await tx
      .update(orderItems)
      .set({
        cancelledAt: new Date(),
        cancelReason: newProduct ? `Trocado por ${newProduct.name}` : "Troca de produto",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(orderItems.id, itemId),
          eq(orderItems.orderId, order.id),
          eq(orderItems.establishmentId, actor.establishmentId),
          isNull(orderItems.cancelledAt),
        ),
      )
      .returning();

    if (!cancelled) {
      throw new AppError("not_found", "Item não encontrado (ou já cancelado).");
    }

    await restoreStock(tx, actor.establishmentId, [cancelled]);
    await addItem(tx, actor.establishmentId, order.id, newItem, "add");
    const totalAmount = await recomputeTotal(tx, actor.establishmentId, order.id);
    return { orderId: order.id, totalAmount };
  });
}

export async function advanceOrder(actor: Actor, orderId: string) {
  assertCan(actor.role, "orders.kitchen");

  return transaction(async (tx) => {
    const order = await lockOrder(tx, actor.establishmentId, orderId);
    const next = kitchenTransitions[order.status as OrderStatus];

    if (!next) {
      throw new AppError("invalid_transition", "Este pedido não pode avançar na cozinha.");
    }

    const [updated] = await tx
      .update(orders)
      .set({ status: next })
      .where(eq(orders.id, order.id))
      .returning();

    return updated;
  });
}

/** Delivery: marca um pedido pronto como "saiu para entrega". */
export async function dispatchOrder(actor: Actor, orderId: string) {
  assertCan(actor.role, "orders.close");

  return transaction(async (tx) => {
    const order = await lockOrder(tx, actor.establishmentId, orderId);

    if (order.channel !== "delivery") {
      throw new AppError("invalid_transition", "Somente pedidos de delivery saem para entrega.");
    }
    if (order.status !== "ready") {
      throw new AppError("invalid_transition", "O pedido precisa estar pronto para sair para entrega.");
    }

    const [updated] = await tx
      .update(orders)
      .set({ status: "out_for_delivery" })
      .where(eq(orders.id, order.id))
      .returning();

    return updated;
  });
}

export async function cancelOrder(actor: Actor, orderId: string) {
  assertCan(actor.role, "orders.cancel");

  return transaction(async (tx) => {
    const order = await lockOrder(tx, actor.establishmentId, orderId);

    if (order.status === "closed" || order.status === "cancelled") {
      throw new AppError("final_order", "Pedidos fechados ou cancelados não podem ser alterados.");
    }

    const [updated] = await tx
      .update(orders)
      .set({ status: "cancelled", closedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning();

    // Cancelou: o que tinha saído do estoque volta.
    const items = await tx
      .select({ productId: orderItems.productId, quantity: orderItems.quantity })
      .from(orderItems)
      .where(and(eq(orderItems.establishmentId, actor.establishmentId), eq(orderItems.orderId, order.id)));
    await restoreStock(tx, actor.establishmentId, items);

    return updated;
  });
}

/**
 * Fecha a conta: grava o pedido como fechado e lança o valor como entrada no caixa, na mesma transação.
 * Salão e catálogo fecham em qualquer status em andamento (o cliente pode pagar antes de a cozinha marcar
 * pronto); delivery fecha depois de sair para entrega. Sem forma de pagamento informada, usa a do pedido.
 */
export async function closeOrder(actor: Actor, orderId: string, paymentMethod?: PaymentMethod) {
  assertCan(actor.role, "orders.close");

  return transaction(async (tx) => {
    const order = await lockOrder(tx, actor.establishmentId, orderId);

    if (!canCloseFrom(order)) {
      throw new AppError(
        "invalid_transition",
        order.channel === "delivery"
          ? "Pedidos de delivery só podem ser fechados depois de saírem para entrega."
          : "Este pedido já foi fechado ou cancelado.",
      );
    }

    const method =
      paymentMethod ?? (order.paymentMethod && isPaymentMethod(order.paymentMethod) ? order.paymentMethod : null);
    if (!method) {
      throw new AppError("payment_method_required", "Escolha a forma de pagamento.");
    }

    const totalAmount = await recomputeTotal(tx, actor.establishmentId, order.id);
    const totalCents = toCents(totalAmount);
    if (totalCents <= 0) {
      throw new AppError("empty_order", "O pedido não tem valor para lançar no caixa.");
    }

    // Desconta o que já foi recebido em pagamentos parciais por item, pra não lançar duas vezes o
    // mesmo dinheiro no caixa.
    const alreadyPaidCents = await paidAmountCentsForOrder(tx, actor.establishmentId, order.id);
    const toRecordCents = Math.max(0, totalCents - alreadyPaidCents);

    const [updated] = await tx
      .update(orders)
      .set({ status: "closed", totalAmount, paymentMethod: method, closedAt: new Date() })
      .where(eq(orders.id, order.id))
      .returning();

    if (toRecordCents > 0) {
      await recordSale(tx, {
        establishmentId: actor.establishmentId,
        orderId: order.id,
        amount: fromCents(toRecordCents),
        userId: actor.userId,
        paymentMethod: method,
      });
    }

    return updated;
  });
}

/**
 * Fecha a mesa inteira: fecha de uma vez todas as comandas em andamento da mesa, com a mesma forma
 * de pagamento, lançando cada uma no caixa. Usado no botão "Fechar mesa" (garçom e painel).
 */
export async function closeTable(actor: Actor, tableId: string, paymentMethod: PaymentMethod) {
  assertCan(actor.role, "orders.close");

  return transaction(async (tx) => {
    const tableOrders = await tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.establishmentId, actor.establishmentId),
          eq(orders.tableId, tableId),
          inArray(orders.status, activeOrderStatuses),
        ),
      )
      .for("update");

    // Trava as comandas sempre na mesma ordem (evita deadlock com outra transação concorrente).
    const closable = [...tableOrders].filter(canCloseFrom).sort((a, b) => a.id.localeCompare(b.id));
    if (closable.length === 0) {
      throw new AppError("empty_order", "Não há conta aberta nesta mesa.");
    }

    let recordedCents = 0;
    let closedCount = 0;
    for (const order of closable) {
      const totalAmount = await recomputeTotal(tx, actor.establishmentId, order.id);
      const totalCents = toCents(totalAmount);
      if (totalCents <= 0) continue;

      // Desconta o que já foi recebido em pagamentos parciais por item, pra não lançar duas vezes
      // o mesmo dinheiro no caixa.
      const alreadyPaidCents = await paidAmountCentsForOrder(tx, actor.establishmentId, order.id);
      const toRecordCents = Math.max(0, totalCents - alreadyPaidCents);

      await tx
        .update(orders)
        .set({ status: "closed", totalAmount, paymentMethod, closedAt: new Date() })
        .where(eq(orders.id, order.id));

      if (toRecordCents > 0) {
        await recordSale(tx, {
          establishmentId: actor.establishmentId,
          orderId: order.id,
          amount: fromCents(toRecordCents),
          userId: actor.userId,
          paymentMethod,
        });
      }

      recordedCents += toRecordCents;
      closedCount += 1;
    }

    if (closedCount === 0) {
      throw new AppError("empty_order", "O pedido não tem valor para lançar no caixa.");
    }

    return { closedOrders: closedCount, totalAmount: fromCents(recordedCents) };
  });
}

/** Contas que o caixa pode fechar: comandas em andamento (salão/catálogo) e delivery que já saiu. */
export async function listClosableOrders(establishmentId: string) {
  const rows = await listOrders(establishmentId, [...activeOrderStatuses]);
  return rows.filter(canCloseFrom);
}

export async function listActiveOrders(establishmentId: string) {
  return withItems(establishmentId, await listOrders(establishmentId, [...activeOrderStatuses]));
}

/** Lista pedidos com seus itens em duas consultas (sem uma consulta por pedido). */
export async function listOrdersWithItems(establishmentId: string, statuses: OrderStatus[], limit?: number) {
  const rows = await listOrders(establishmentId, statuses);
  return withItems(establishmentId, limit === undefined ? rows : rows.slice(0, limit));
}

/**
 * Assinatura barata do estado dos pedidos do estabelecimento.
 * Muda sempre que um pedido é criado ou alterado (status, itens, total), pois `updated_at` é
 * atualizado em toda escrita. As telas em tempo real comparam esse valor para saber se recarregam.
 */
export async function getOrdersVersion(establishmentId: string) {
  const [row] = await db
    .select({ lastUpdate: max(orders.updatedAt), total: count() })
    .from(orders)
    .where(eq(orders.establishmentId, establishmentId));

  return `${row?.lastUpdate?.getTime() ?? 0}:${row?.total ?? 0}`;
}

async function withItems<T extends { id: string }>(establishmentId: string, rows: T[]) {
  if (rows.length === 0) {
    return [];
  }

  const items = await db
    .select()
    .from(orderItems)
    .where(
      and(
        eq(orderItems.establishmentId, establishmentId),
        inArray(
          orderItems.orderId,
          rows.map((row) => row.id),
        ),
      ),
    )
    .orderBy(orderItems.createdAt);

  const byOrder = new Map<string, (typeof items)[number][]>();
  for (const item of items) {
    const current = byOrder.get(item.orderId) ?? [];
    current.push(item);
    byOrder.set(item.orderId, current);
  }

  return rows.map((row) => ({ ...row, items: byOrder.get(row.id) ?? [] }));
}

async function lockOrder(
  tx: Tx,
  establishmentId: string,
  orderId: string,
) {
  const [order] = await tx
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.establishmentId, establishmentId)))
    .for("update");

  if (!order) {
    throw new AppError("not_found", "Pedido não encontrado.");
  }

  return order;
}

async function lockPendingOrder(
  tx: Tx,
  establishmentId: string,
  orderId: string,
) {
  const order = await lockOrder(tx, establishmentId, orderId);

  if (order.status !== "pending") {
    throw new AppError("final_order", "Somente pedidos pendentes podem ter itens alterados.");
  }

  return order;
}

/**
 * Inclui (ou atualiza) um item no pedido: valida variação/opções, calcula o preço no servidor e
 * baixa o estoque do produto na mesma transação. `add` soma à linha igual existente; `set` define a
 * quantidade (devolvendo ao estoque se diminuir). Devolve a quantidade final da linha.
 */
async function addItem(tx: Tx, establishmentId: string, orderId: string, item: ItemInput, mode: "add" | "set") {
  if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
    throw new AppError("invalid_quantity", "A quantidade precisa ser um inteiro maior que zero.");
  }

  // Trava a linha do produto: dois pedidos simultâneos não vendem a mesma unidade.
  const [product] = await tx
    .select()
    .from(products)
    .where(
      and(
        eq(products.id, item.productId),
        eq(products.establishmentId, establishmentId),
        isNull(products.deletedAt),
        eq(products.isAvailable, true),
      ),
    )
    .limit(1)
    .for("update");

  if (!product) {
    throw new AppError("not_found", "Produto não encontrado neste estabelecimento.");
  }

  const resolved = resolveItemSelection(product, await loadProductConfig(tx, product.id), item);

  const [existing] = await tx
    .select({ id: orderItems.id, quantity: orderItems.quantity })
    .from(orderItems)
    .where(
      and(
        eq(orderItems.orderId, orderId),
        eq(orderItems.productId, product.id),
        eq(orderItems.configKey, resolved.configKey),
        // Item cancelado não conta: lançar o mesmo produto de novo cria uma linha nova.
        isNull(orderItems.cancelledAt),
      ),
    )
    .limit(1)
    .for("update");

  const previous = existing?.quantity ?? 0;
  const quantity = mode === "add" ? previous + item.quantity : item.quantity;
  const delta = quantity - previous;

  if (existing && mode === "set") {
    const paidQuantity = (await paidQuantitiesByItem(tx, establishmentId, [existing.id])).get(existing.id) ?? 0;
    if (quantity < paidQuantity) {
      throw new AppError(
        "item_partially_paid",
        `Este item já teve ${paidQuantity} unidade(s) paga(s) em parcial — não é possível reduzir abaixo disso.`,
      );
    }
  }

  if (delta > product.stockQuantity) {
    throw new AppError("out_of_stock", stockMessage(product.name, product.stockQuantity));
  }

  if (delta !== 0) {
    await tx
      .update(products)
      .set({ stockQuantity: sql`${products.stockQuantity} - ${delta}` })
      .where(eq(products.id, product.id));
  }

  const values = {
    quantity,
    unitPrice: resolved.unitPrice,
    unitCost: product.costPrice,
    productName: product.name,
    variantId: resolved.variantId,
    variantName: resolved.variantName,
    options: resolved.options,
    notes: resolved.notes,
    updatedAt: new Date(),
  };

  if (existing) {
    await tx.update(orderItems).set(values).where(eq(orderItems.id, existing.id));
  } else {
    await tx.insert(orderItems).values({
      ...values,
      establishmentId,
      orderId,
      productId: product.id,
      configKey: resolved.configKey,
    });
  }

  return quantity;
}

function stockMessage(name: string, stock: number) {
  if (stock <= 0) {
    return `${name} está esgotado.`;
  }
  return `Estoque insuficiente de ${name}: ${stock === 1 ? "resta 1 unidade" : `restam ${stock} unidades`}.`;
}

/** Devolve ao estoque as quantidades de itens retirados/cancelados. */
async function restoreStock(tx: Tx, establishmentId: string, items: { productId: string; quantity: number }[]) {
  const totals = new Map<string, number>();
  for (const item of items) {
    totals.set(item.productId, (totals.get(item.productId) ?? 0) + item.quantity);
  }

  for (const [productId, quantity] of [...totals].sort(([a], [b]) => a.localeCompare(b))) {
    await tx
      .update(products)
      .set({ stockQuantity: sql`${products.stockQuantity} + ${quantity}` })
      .where(and(eq(products.id, productId), eq(products.establishmentId, establishmentId)));
  }
}

async function recomputeTotal(
  tx: Tx,
  establishmentId: string,
  orderId: string,
) {
  const items = await tx
    .select({ quantity: orderItems.quantity, unitPrice: orderItems.unitPrice })
    .from(orderItems)
    .where(
      and(
        eq(orderItems.establishmentId, establishmentId),
        eq(orderItems.orderId, orderId),
        isNull(orderItems.cancelledAt),
      ),
    );

  const [order] = await tx
    .select({ deliveryFee: orders.deliveryFee })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.establishmentId, establishmentId)));

  // Total = itens + taxa de entrega (zero fora do delivery).
  const total = fromCents(
    items.reduce((sum, item) => sum + item.quantity * toCents(item.unitPrice), 0) +
      toCents(order?.deliveryFee ?? "0"),
  );

  await tx
    .update(orders)
    .set({ totalAmount: total })
    .where(and(eq(orders.id, orderId), eq(orders.establishmentId, establishmentId)));

  return total;
}

/** Quantas unidades de cada item (dos ids informados) já foram pagas em pagamentos parciais. */
async function paidQuantitiesByItem(tx: Tx | typeof db, establishmentId: string, itemIds: string[]) {
  if (itemIds.length === 0) return new Map<string, number>();

  const rows = await tx
    .select({
      orderItemId: orderItemPayments.orderItemId,
      quantity: sql<number>`sum(${orderItemPayments.quantity})::int`,
    })
    .from(orderItemPayments)
    .where(
      and(eq(orderItemPayments.establishmentId, establishmentId), inArray(orderItemPayments.orderItemId, itemIds)),
    )
    .groupBy(orderItemPayments.orderItemId);

  return new Map(rows.map((row) => [row.orderItemId, row.quantity]));
}

/** Quanto já foi recebido (em dinheiro) via pagamentos parciais dos itens de um pedido. */
async function paidAmountCentsForOrder(tx: Tx | typeof db, establishmentId: string, orderId: string) {
  const [row] = await tx
    .select({ total: sql<string>`coalesce(sum(${orderItemPayments.amount}), 0)::text` })
    .from(orderItemPayments)
    .innerJoin(
      orderItems,
      and(eq(orderItems.id, orderItemPayments.orderItemId), eq(orderItems.establishmentId, orderItemPayments.establishmentId)),
    )
    .where(and(eq(orderItemPayments.establishmentId, establishmentId), eq(orderItems.orderId, orderId)));

  return toCents(row?.total ?? "0");
}

/** Bloqueia cancelar/trocar um item que já teve alguma unidade paga em pagamento parcial. */
async function assertItemNotPaid(tx: Tx, establishmentId: string, itemId: string) {
  const paidQuantity = (await paidQuantitiesByItem(tx, establishmentId, [itemId])).get(itemId) ?? 0;
  if (paidQuantity > 0) {
    throw new AppError(
      "item_partially_paid",
      `Este item já teve ${paidQuantity} unidade(s) paga(s) em parcial — não é possível cancelar.`,
    );
  }
}

export type TablePaymentGroup = {
  key: string;
  title: string;
  detail: string;
  remainingQuantity: number;
  remainingAmount: string;
};

/**
 * Estado de pagamento da mesa: total da conta, quanto já foi recebido (em pagamentos parciais por
 * item) e quanto ainda falta — além dos grupos de itens ainda em aberto, prontos pro modal de
 * pagamento parcial (mesmo agrupamento usado na comanda: mesmo produto + variação/opções/observação).
 */
export async function getTablePaymentInfo(establishmentId: string, tableId: string) {
  const tableOrders = await db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.establishmentId, establishmentId),
        eq(orders.tableId, tableId),
        inArray(orders.status, activeOrderStatuses),
      ),
    );

  const closable = tableOrders.filter(canCloseFrom);
  if (closable.length === 0) {
    return { totalAmount: "0.00", paidAmount: "0.00", remainingAmount: "0.00", groups: [] as TablePaymentGroup[] };
  }

  const ordersById = new Map(closable.map((order) => [order.id, order]));
  const orderIds = closable.map((order) => order.id);
  const totalCents = closable.reduce((sum, order) => sum + toCents(order.totalAmount), 0);

  const items = await db
    .select()
    .from(orderItems)
    .where(
      and(
        eq(orderItems.establishmentId, establishmentId),
        inArray(orderItems.orderId, orderIds),
        isNull(orderItems.cancelledAt),
      ),
    )
    .orderBy(orderItems.createdAt);

  if (items.length === 0) {
    return {
      totalAmount: fromCents(totalCents),
      paidAmount: "0.00",
      remainingAmount: fromCents(totalCents),
      groups: [] as TablePaymentGroup[],
    };
  }

  const paidMap = await paidQuantitiesByItem(
    db,
    establishmentId,
    items.map((item) => item.id),
  );

  let paidCents = 0;
  const withRemaining = items.map((item) => {
    const paidQuantity = paidMap.get(item.id) ?? 0;
    paidCents += paidQuantity * toCents(item.unitPrice);
    return {
      ...item,
      remainingQuantity: item.quantity - paidQuantity,
      orderStatus: ordersById.get(item.orderId)?.status ?? "",
    };
  });

  const byId = new Map(withRemaining.map((item) => [item.id, item]));
  const groups = groupOrderItems(
    withRemaining
      .filter((item) => item.remainingQuantity > 0)
      .map((item) => ({
        id: item.id,
        productId: item.productId,
        title: itemTitle(item),
        detail: itemDetailWanted(item),
        quantity: item.remainingQuantity,
        status: item.orderStatus,
        cancelledAt: null,
      })),
  );

  const paymentGroups: TablePaymentGroup[] = groups.map((group) => ({
    key: group.key,
    title: group.items[0].title,
    detail: group.items[0].detail,
    remainingQuantity: group.quantity,
    remainingAmount: fromCents(
      group.items.reduce((sum, grouped) => {
        const original = byId.get(grouped.id)!;
        return sum + toCents(original.unitPrice) * original.remainingQuantity;
      }, 0),
    ),
  }));

  return {
    totalAmount: fromCents(totalCents),
    paidAmount: fromCents(paidCents),
    remainingAmount: fromCents(Math.max(0, totalCents - paidCents)),
    groups: paymentGroups,
  };
}

/**
 * Recebe o pagamento de itens específicos da mesa (parcial): o garçom seleciona, por grupo de item
 * (mesmo produto/variação/opções), quantas unidades a pessoa está pagando agora. Lança um único
 * valor no caixa (sem vincular a um pedido específico — pode cobrir itens de rodadas diferentes) e
 * marca essas unidades como pagas, pra não serem cobradas de novo nem no próximo pagamento parcial
 * nem no fechamento final da mesa/pedido.
 */
export async function payOrderItems(
  actor: Actor,
  tableId: string,
  selections: { key: string; quantity: number }[],
  paymentMethod: PaymentMethod,
) {
  assertCan(actor.role, "orders.close");

  const cleaned = selections.filter((selection) => Number.isInteger(selection.quantity) && selection.quantity > 0);
  if (cleaned.length === 0) {
    throw new AppError("empty_selection", "Selecione ao menos um item para receber.");
  }

  return transaction(async (tx) => {
    const tableOrders = await tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.establishmentId, actor.establishmentId),
          eq(orders.tableId, tableId),
          inArray(orders.status, activeOrderStatuses),
        ),
      )
      .for("update");

    const closable = tableOrders.filter(canCloseFrom);
    if (closable.length === 0) {
      throw new AppError("empty_order", "Não há conta aberta nesta mesa.");
    }

    const ordersById = new Map(closable.map((order) => [order.id, order]));
    const orderIds = closable.map((order) => order.id);

    const items = await tx
      .select()
      .from(orderItems)
      .where(
        and(
          eq(orderItems.establishmentId, actor.establishmentId),
          inArray(orderItems.orderId, orderIds),
          isNull(orderItems.cancelledAt),
        ),
      )
      .orderBy(orderItems.createdAt)
      .for("update");

    if (items.length === 0) {
      throw new AppError("empty_order", "Não há itens em aberto nesta mesa.");
    }

    const paidMap = await paidQuantitiesByItem(
      tx,
      actor.establishmentId,
      items.map((item) => item.id),
    );

    const withRemaining = items.map((item) => ({
      ...item,
      remainingQuantity: item.quantity - (paidMap.get(item.id) ?? 0),
      orderStatus: ordersById.get(item.orderId)?.status ?? "",
    }));

    const groups = groupOrderItems(
      withRemaining
        .filter((item) => item.remainingQuantity > 0)
        .map((item) => ({
          id: item.id,
          productId: item.productId,
          title: itemTitle(item),
          detail: itemDetailWanted(item),
          quantity: item.remainingQuantity,
          status: item.orderStatus,
          cancelledAt: null,
        })),
    );

    const groupsByKey = new Map(groups.map((group) => [group.key, group]));
    const itemsById = new Map(withRemaining.map((item) => [item.id, item]));

    const paymentRows: (typeof orderItemPayments.$inferInsert)[] = [];
    let totalCents = 0;

    for (const selection of cleaned) {
      const group = groupsByKey.get(selection.key);
      if (!group || group.quantity < selection.quantity) {
        throw new AppError(
          "amount_exceeds_balance",
          "A quantidade selecionada não confere mais com o que está em aberto — atualize a tela e tente de novo.",
        );
      }

      // Abate das unidades mais antigas primeiro (determinístico; é o mesmo produto, não importa
      // qual unidade física foi pra qual pessoa).
      let toAllocate = selection.quantity;
      for (const grouped of group.items) {
        if (toAllocate <= 0) break;
        const item = itemsById.get(grouped.id)!;
        const take = Math.min(toAllocate, item.remainingQuantity);
        if (take <= 0) continue;

        const amountCents = toCents(item.unitPrice) * take;
        totalCents += amountCents;
        paymentRows.push({
          establishmentId: actor.establishmentId,
          orderItemId: item.id,
          quantity: take,
          amount: fromCents(amountCents),
          paymentMethod,
          createdByUserId: actor.userId,
        });

        item.remainingQuantity -= take;
        toAllocate -= take;
      }
    }

    if (paymentRows.length === 0 || totalCents <= 0) {
      throw new AppError("empty_selection", "Selecione ao menos um item para receber.");
    }

    await tx.insert(orderItemPayments).values(paymentRows);

    const [table] = await tx
      .select({ name: diningTables.name })
      .from(diningTables)
      .where(and(eq(diningTables.id, tableId), eq(diningTables.establishmentId, actor.establishmentId)))
      .limit(1);

    // Lançamento único no caixa: sem vincular a um pedido específico (pode cobrir itens de mais de
    // uma rodada/pedido da mesma mesa); a constraint do caixa só permite uma entrada "in" por pedido
    // (a do fechamento), então o pagamento parcial fica à parte, rastreável por order_item_payments.
    await recordSale(tx, {
      establishmentId: actor.establishmentId,
      orderId: null,
      amount: fromCents(totalCents),
      userId: actor.userId,
      paymentMethod,
      description: `Pagamento parcial de itens${table ? ` — ${table.name}` : ""}`,
    });

    return { amount: fromCents(totalCents) };
  });
}
