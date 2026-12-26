"use server";

import { revalidatePath } from "next/cache";

import { isPaymentMethod } from "@/lib/payment-methods";
import { waiterOrderSchema } from "@/lib/validations/forms";
import { requireActor } from "@/server/context";
import { actionError, type ActionState } from "@/server/action";
import { formatMoney } from "@/server/money";

import {
  advanceOrder,
  cancelOrder,
  cancelOrderItem,
  closeOrder,
  closeTable,
  createCounterOrder,
  createWaiterOrder,
  dispatchOrder,
  payOrderItems,
  removeOrderItem,
  swapOrderItem,
  upsertOrderItem,
} from "./service";

export async function createWaiterOrderAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await requireActor();
    const productId = String(formData.get("productId") ?? "");
    const quantity = Number(formData.get("quantity") ?? 1);
    const order = await createWaiterOrder(actor, {
      tableId: String(formData.get("tableId") ?? ""),
      notes: String(formData.get("notes") ?? ""),
      items: productId ? [{ productId, quantity }] : [],
    });
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    return { success: `Pedido ${order.id.slice(0, 8)} criado.` };
  } catch (error) {
    return actionError(error);
  }
}

/**
 * Variação/opções escolhidas vêm como campos opcionais do formulário (preenchidos pela folha de
 * escolha quando o produto tem variação/adicionais); produto simples não manda nenhum dos dois.
 */
function readSelection(formData: FormData) {
  const variantId = String(formData.get("variantId") ?? "").trim();
  const optionIds = formData.getAll("optionIds").map(String);
  const notes = String(formData.get("notes") ?? "").trim();
  return {
    variantId: variantId || null,
    optionIds,
    notes: notes || null,
  };
}

export async function upsertItemAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor();
    await upsertOrderItem(actor, String(formData.get("orderId")), {
      productId: String(formData.get("productId") ?? ""),
      quantity: Number(formData.get("quantity") ?? 1),
      ...readSelection(formData),
    });
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    revalidatePath("/garcom");
    return { success: "Item atualizado." };
  } catch (error) {
    return actionError(error);
  }
}

export async function removeItemAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await requireActor();
    await removeOrderItem(actor, String(formData.get("orderId")), String(formData.get("itemId")));
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    return { success: "Item removido." };
  } catch (error) {
    return actionError(error);
  }
}

export async function cancelItemAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor();
    await cancelOrderItem(
      actor,
      String(formData.get("orderId")),
      String(formData.get("itemId")),
      String(formData.get("reason") ?? "") || undefined,
    );
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    revalidatePath("/garcom");
    return { success: "Item cancelado." };
  } catch (error) {
    return actionError(error);
  }
}

export async function swapItemAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor();
    const productId = String(formData.get("productId") ?? "");
    if (!productId) return { error: "Escolha o novo produto." };
    await swapOrderItem(actor, String(formData.get("orderId")), String(formData.get("itemId")), {
      productId,
      quantity: Number(formData.get("quantity") ?? 1),
      ...readSelection(formData),
    });
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    revalidatePath("/garcom");
    return { success: "Item trocado." };
  } catch (error) {
    return actionError(error);
  }
}

export async function createCounterOrderAction(input: {
  items: {
    productId: string;
    quantity: number;
    variantId?: string | null;
    optionIds?: string[];
    note?: string;
  }[];
  /** Opcional: a forma de pagamento normalmente só é escolhida no fechamento, não na criação. */
  paymentMethod?: string;
  customerName?: string;
}): Promise<{ error?: string; success?: string; orderId?: string }> {
  try {
    const actor = await requireActor();
    if (input.items.length === 0) {
      return { error: "Inclua ao menos um produto." };
    }
    const order = await createCounterOrder(actor, {
      // A observação de cada item fica no próprio item (aparece junto dele na cozinha).
      items: input.items.map(({ productId, quantity, variantId, optionIds, note }) => ({
        productId,
        quantity,
        variantId,
        optionIds,
        notes: note,
      })),
      paymentMethod: input.paymentMethod && isPaymentMethod(input.paymentMethod) ? input.paymentMethod : undefined,
      customerName: input.customerName,
    });
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/caixa");
    revalidatePath("/garcom");
    return { success: `Venda #${order.sequence} registrada, aguardando preparo/pagamento.`, orderId: order.id };
  } catch (error) {
    return actionError(error) ?? { error: "Não foi possível registrar a venda." };
  }
}

export async function advanceOrderAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await requireActor();
    await advanceOrder(actor, String(formData.get("orderId")));
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    return { success: "Status atualizado." };
  } catch (error) {
    return actionError(error);
  }
}

export async function dispatchOrderAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await requireActor();
    await dispatchOrder(actor, String(formData.get("orderId")));
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/caixa");
    return { success: "Pedido saiu para entrega." };
  } catch (error) {
    return actionError(error);
  }
}

export async function cancelOrderAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await requireActor();
    await cancelOrder(actor, String(formData.get("orderId")));
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    revalidatePath("/painel/caixa");
    return { success: "Pedido cancelado." };
  } catch (error) {
    return actionError(error);
  }
}

export async function closeOrderAction(
  _state: ActionState,
  formData: FormData,
): Promise<ActionState> {
  try {
    const actor = await requireActor();
    const method = String(formData.get("paymentMethod") ?? "");
    await closeOrder(actor, String(formData.get("orderId")), isPaymentMethod(method) ? method : undefined);
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    revalidatePath("/painel/caixa");
    revalidatePath("/painel/relatorios");
    revalidatePath("/garcom");
    return { success: "Conta fechada e lançada no caixa." };
  } catch (error) {
    return actionError(error);
  }
}

export async function closeTableAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor();
    const method = String(formData.get("paymentMethod") ?? "");
    if (!isPaymentMethod(method)) {
      return { error: "Escolha a forma de pagamento." };
    }
    const result = await closeTable(actor, String(formData.get("tableId") ?? ""), method);
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    revalidatePath("/painel/caixa");
    revalidatePath("/painel/relatorios");
    revalidatePath("/garcom");
    return {
      success: `Mesa fechada: ${formatMoney(result.totalAmount)} lançado no caixa (${result.closedOrders} comanda${
        result.closedOrders > 1 ? "s" : ""
      }).`,
    };
  } catch (error) {
    return actionError(error);
  }
}

/**
 * Recebe o pagamento de itens selecionados da mesa (parcial, por pessoa). `selections` chega como
 * JSON: lista de { key, quantity } — key é o identificador do grupo de itens (mesmo produto/
 * variação/opções), igual ao que a tela recebeu de `getTablePaymentInfo`.
 */
export async function payTableItemsAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor();
    const method = String(formData.get("paymentMethod") ?? "");
    if (!isPaymentMethod(method)) {
      return { error: "Escolha a forma de pagamento." };
    }

    let selections: { key: string; quantity: number }[];
    try {
      const parsed = JSON.parse(String(formData.get("selections") ?? "[]"));
      if (!Array.isArray(parsed)) throw new Error("invalid");
      selections = parsed
        .filter(
          (entry): entry is { key: string; quantity: number } =>
            entry && typeof entry.key === "string" && Number.isFinite(entry.quantity),
        )
        .map((entry) => ({ key: entry.key, quantity: Math.trunc(entry.quantity) }));
    } catch {
      return { error: "Seleção inválida." };
    }

    const result = await payOrderItems(actor, String(formData.get("tableId") ?? ""), selections, method);
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    revalidatePath("/painel/caixa");
    revalidatePath("/painel/relatorios");
    revalidatePath("/garcom");
    return { success: `${formatMoney(result.amount)} recebido e lançado no caixa.` };
  } catch (error) {
    return actionError(error);
  }
}

export async function sendWaiterOrderAction(input: {
  tableId: string;
  notes?: string;
  items: {
    productId: string;
    productName?: string;
    quantity: number;
    note?: string;
    variantId?: string | null;
    optionIds?: string[];
  }[];
}): Promise<{ error?: string; success?: string; orderId?: string }> {
  const parsed = waiterOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  try {
    const actor = await requireActor();
    const order = await createWaiterOrder(actor, {
      tableId: parsed.data.tableId,
      notes: parsed.data.notes,
      // A observação de cada item fica no próprio item (aparece junto dele na cozinha).
      items: parsed.data.items.map(({ productId, quantity, variantId, optionIds, note }) => ({
        productId,
        quantity,
        variantId,
        optionIds,
        notes: note,
      })),
    });
    revalidatePath("/painel");
    revalidatePath("/painel/pedidos");
    revalidatePath("/painel/mesas");
    revalidatePath("/garcom");
    return { success: "Pedido enviado para a cozinha.", orderId: order.id };
  } catch (error) {
    return actionError(error) ?? { error: "Não foi possível enviar o pedido." };
  }
}
