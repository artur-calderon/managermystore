import { and, desc, eq, gte, lte } from "drizzle-orm";

import { db, type Tx } from "@/lib/db";
import { cashMovements, diningTables, orders } from "@/lib/db/schema";
import type { PaymentMethod } from "@/lib/payment-methods";
import type { Actor } from "@/modules/tenancy/service";
import { assertCan } from "@/server/authorization";
import { AppError } from "@/server/errors";
import { fromCents, toCents } from "@/server/money";

/** Lançamentos do caixa; com `period`, só os desse intervalo. */
export async function listCashMovements(actor: Actor, period?: { start: Date; end: Date }) {
  assertCan(actor.role, "cash.manage");

  return db
    .select({
      id: cashMovements.id,
      type: cashMovements.type,
      amount: cashMovements.amount,
      description: cashMovements.description,
      paymentMethod: cashMovements.paymentMethod,
      occurredAt: cashMovements.occurredAt,
      orderId: cashMovements.orderId,
      tableName: diningTables.name,
      customerName: orders.customerName,
      channel: orders.channel,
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
    .where(
      and(
        eq(cashMovements.establishmentId, actor.establishmentId),
        period ? gte(cashMovements.occurredAt, period.start) : undefined,
        period ? lte(cashMovements.occurredAt, period.end) : undefined,
      ),
    )
    .orderBy(desc(cashMovements.occurredAt));
}

export async function addCashMovement(
  actor: Actor,
  input: { type: "in" | "out"; amount: string; description?: string },
) {
  assertCan(actor.role, "cash.manage");
  const amount = normalizeAmount(input.amount);

  if (input.type === "out" && !input.description?.trim()) {
    throw new AppError("description_required", "Informe o motivo da saída.");
  }

  const [movement] = await db
    .insert(cashMovements)
    .values({
      establishmentId: actor.establishmentId,
      type: input.type,
      amount,
      description: input.description?.trim() || null,
      createdByUserId: actor.userId,
    })
    .returning();

  return movement;
}

export async function recordSale(
  tx: Tx,
  input: {
    establishmentId: string;
    // Nulo para um pagamento parcial de itens que não fecha um pedido específico (pode cobrir
    // itens de mais de uma rodada da mesma mesa) — a constraint do caixa só permite uma entrada
    // "in" por pedido (a do fechamento em si).
    orderId: string | null;
    amount: string;
    userId: string;
    paymentMethod: PaymentMethod;
    description?: string;
  },
) {
  const [movement] = await tx
    .insert(cashMovements)
    .values({
      establishmentId: input.establishmentId,
      orderId: input.orderId,
      type: "in",
      amount: input.amount,
      description: input.description ?? "Fechamento de pedido",
      paymentMethod: input.paymentMethod,
      createdByUserId: input.userId,
    })
    .returning();

  return movement;
}

function normalizeAmount(value: string) {
  const cents = toCents(value.replace(",", "."));
  if (cents <= 0) {
    throw new AppError("invalid_amount", "O valor precisa ser maior que zero.");
  }
  return fromCents(cents);
}
