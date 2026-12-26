"use client";

import { useMemo, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";

import { BoundForm, SubmitButton, fieldClassName } from "@/components/shared/form";
import { CounterSaleModal, type CounterSaleProduct } from "@/components/orders/counter-sale-modal";
import { ItemPickerSheet, type ItemPick } from "@/components/orders/item-picker-sheet";
import { Icon } from "@/components/ui/icon";
import {
  advanceOrderAction,
  cancelItemAction,
  createWaiterOrderAction,
  dispatchOrderAction,
  removeItemAction,
  swapItemAction,
  upsertItemAction,
} from "@/modules/orders/actions";
import { isPaymentMethod, paymentMethodIcons, paymentMethodLabels } from "@/lib/payment-methods";
import { formatMoney } from "@/server/money";
import { canCloseFrom } from "@/lib/order-closing";
import { CancelOrderForm } from "@/components/orders/cancel-order-form";
import { CloseOrderForm } from "@/components/orders/close-order-form";

export type BoardItem = {
  id: string;
  productId: string;
  /** Produto já com a variação (ex.: "Espetinho Completo"). */
  productName: string;
  /** Opções fora do padrão e observação do item. */
  detail: string;
  quantity: number;
  unitPrice: string;
  /** Preenchido se o item foi cancelado/trocado depois de enviado (fica no histórico). */
  cancelledAt: string | null;
  cancelReason: string | null;
};

export type BoardOrder = {
  id: string;
  /** Número sequencial do pedido (ordem de chegada; menor = mais antigo = prepara primeiro). */
  sequence: number;
  status: "pending" | "preparing" | "ready" | "out_for_delivery" | "closed" | "cancelled";
  channel: "waiter" | "catalog" | "delivery" | "counter";
  tableName: string | null;
  customerName: string | null;
  notes: string | null;
  totalAmount: string;
  createdAt: string;
  /** Forma de pagamento já escolhida na criação (balcão/delivery), usada como padrão ao fechar. */
  paymentMethod: string | null;
  delivery: BoardDelivery | null;
  items: BoardItem[];
};

export type BoardDelivery = {
  phone: string | null;
  address: string | null;
  fee: string;
  paymentMethod: string | null;
  changeFor: string | null;
};

type Option = { id: string; name: string };

const baseColumns = [
  { status: "pending", title: "Novos" },
  { status: "preparing", title: "Em preparo" },
  { status: "ready", title: "Pronto" },
  { status: "closed", title: "Fechados" },
] as const;

const deliveryColumn = { status: "out_for_delivery", title: "Saiu para entrega" } as const;

const statusLabels: Record<BoardOrder["status"], string> = {
  pending: "Novo",
  preparing: "Em preparo",
  ready: "Pronto",
  out_for_delivery: "Saiu para entrega",
  closed: "Fechado",
  cancelled: "Cancelado",
};

export function OrdersBoard({
  orders,
  tables,
  products,
  counterSaleProducts,
  categories,
  now,
  timeZone,
  canCreate,
  canUpdateItems,
  canKitchen,
  canClose,
  canCancel,
  canCounterSale,
  deliveryEnabled = false,
}: {
  orders: BoardOrder[];
  tables: Option[];
  products: Option[];
  /** Produtos com variações/opções, para a venda avulsa (balcão). */
  counterSaleProducts: CounterSaleProduct[];
  categories: Option[];
  now: string;
  timeZone: string;
  canCreate: boolean;
  canUpdateItems: boolean;
  canKitchen: boolean;
  canClose: boolean;
  canCancel: boolean;
  /** Quem pode registrar venda avulsa (balcão), igual ao Caixa. */
  canCounterSale: boolean;
  deliveryEnabled?: boolean;
}) {
  const [view, setView] = useState<"kanban" | "list">("kanban");
  // A coluna de entrega só aparece para lojas com delivery (ou se ainda houver pedido nela).
  const showDelivery = deliveryEnabled || orders.some((order) => order.status === "out_for_delivery");
  const columns = showDelivery
    ? [baseColumns[0], baseColumns[1], baseColumns[2], deliveryColumn, baseColumns[3]]
    : [...baseColumns];
  const [channel, setChannel] = useState<"all" | BoardOrder["channel"]>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [swappingItemId, setSwappingItemId] = useState<string | null>(null);
  const [addingItem, setAddingItem] = useState(false);
  const [itemError, setItemError] = useState<string | null>(null);
  const [itemSending, startItemSending] = useTransition();

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (channel !== "all" && order.channel !== channel) return false;
      if (!term) return true;
      const haystack = [
        order.id,
        order.tableName,
        order.customerName,
        order.notes,
        ...order.items.map((item) => `${item.productName} ${item.detail}`),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [channel, orders, query]);

  const selected = orders.find((order) => order.id === selectedId) ?? null;

  function submitItemPick(pick: ItemPick, itemId?: string) {
    if (!selected) return;
    setItemError(null);
    startItemSending(async () => {
      const formData = new FormData();
      formData.set("orderId", selected.id);
      if (itemId) formData.set("itemId", itemId);
      formData.set("productId", pick.productId);
      formData.set("quantity", String(pick.quantity));
      if (pick.variantId) formData.set("variantId", pick.variantId);
      for (const optionId of pick.optionIds) formData.append("optionIds", optionId);
      if (pick.note) formData.set("notes", pick.note);
      const result = await (itemId ? swapItemAction : upsertItemAction)(null, formData);
      if (result?.error) {
        setItemError(result.error);
        return;
      }
      setAddingItem(false);
      setSwappingItemId(null);
    });
  }

  const activeCount = orders.filter((order) => order.status !== "closed" && order.status !== "cancelled").length;
  const counts = {
    all: orders.length,
    waiter: orders.filter((order) => order.channel === "waiter").length,
    catalog: orders.filter((order) => order.channel === "catalog").length,
    delivery: orders.filter((order) => order.channel === "delivery").length,
    counter: orders.filter((order) => order.channel === "counter").length,
  };

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="flex flex-col justify-between gap-4 border-b border-outline-variant/20 pb-2 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <h1 className="text-headline-md font-semibold tracking-tight text-on-surface">Pedidos</h1>
          <span className="text-body-compact font-medium text-outline">{activeCount} ativos</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg border border-outline-variant/20 bg-surface-container-low p-1 text-body-compact font-medium">
            <button
              type="button"
              className={viewButton(view === "kanban")}
              onClick={() => setView("kanban")}
            >
              Kanban
            </button>
            <button type="button" className={viewButton(view === "list")} onClick={() => setView("list")}>
              Lista
            </button>
          </div>
          {canCounterSale ? <CounterSaleModal products={counterSaleProducts} categories={categories} /> : null}
          {canCreate ? (
            <button
              type="button"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-body-compact font-medium text-on-primary shadow-sm hover:bg-primary-container"
              onClick={() => {
                setSelectedId(null);
                setCreating(true);
              }}
            >
              <Icon name="add" />
              Novo pedido
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-1 overflow-x-auto text-body-compact">
          <FilterButton active={channel === "all"} onClick={() => setChannel("all")}>
            Todos ({counts.all})
          </FilterButton>
          <FilterButton active={channel === "waiter"} onClick={() => setChannel("waiter")}>
            Salão ({counts.waiter})
          </FilterButton>
          <FilterButton active={channel === "catalog"} onClick={() => setChannel("catalog")}>
            Catálogo ({counts.catalog})
          </FilterButton>
          {showDelivery || counts.delivery > 0 ? (
            <FilterButton active={channel === "delivery"} onClick={() => setChannel("delivery")}>
              Delivery ({counts.delivery})
            </FilterButton>
          ) : null}
          {counts.counter > 0 ? (
            <FilterButton active={channel === "counter"} onClick={() => setChannel("counter")}>
              Balcão ({counts.counter})
            </FilterButton>
          ) : null}
        </div>
        <div className="relative w-full sm:w-64">
          <Icon name="search" className="absolute top-2 left-2.5 text-[16px] text-outline" />
          <input
            className="h-8 w-full rounded-lg border border-outline-variant/30 bg-surface-container-lowest pr-3 pl-8 text-body-compact text-on-surface outline-none placeholder:text-outline focus:border-primary"
            placeholder="Buscar pedidos..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      {view === "kanban" ? (
        <div
          className={`grid grid-cols-1 items-start gap-5 md:grid-cols-2 ${
            showDelivery ? "xl:grid-cols-3 2xl:grid-cols-5" : "xl:grid-cols-4"
          }`}
        >
          {columns.map((column) => {
            // Nas colunas em andamento, o mais antigo (menor número) fica no topo: é o próximo a preparar,
            // e ninguém "pula a vez". Em "Fechados" o mais recente aparece primeiro, como histórico.
            const columnOrders = filtered
              .filter((order) => order.status === column.status)
              .sort((a, b) => (column.status === "closed" ? b.sequence - a.sequence : a.sequence - b.sequence));
            return (
              <section key={column.status} className="flex flex-col gap-3 rounded-xl bg-surface-container-low/50 p-3">
                <div className="flex items-center justify-between px-1">
                  <span className="text-body-medium font-semibold text-on-surface">{column.title}</span>
                  <span className="text-label-micro font-medium text-outline">{columnOrders.length}</span>
                </div>
                {columnOrders.length === 0 ? (
                  <p className="px-1 py-4 text-body-compact text-outline">Nenhum pedido</p>
                ) : (
                  columnOrders.map((order) => (
                    <article
                      key={order.id}
                      className="flex cursor-pointer flex-col gap-2.5 rounded-lg border border-outline-variant/30 bg-surface-container-lowest p-3.5 shadow-sm"
                      onClick={() => {
                        setCreating(false);
                        setSelectedId(order.id);
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-body-medium font-semibold text-on-surface">
                          #{order.sequence} · {placeLabel(order)}
                        </span>
                        <span className="font-mono text-label-micro text-outline">
                          {ageLabel(order, now, timeZone)}
                        </span>
                      </div>
                      <OrderChecklist order={order} />
                      {order.delivery ? <DeliveryChips delivery={order.delivery} total={order.totalAmount} /> : null}
                      <div
                        className="flex items-center justify-between border-t border-outline-variant/20 pt-1"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <span className="text-body-compact font-semibold text-on-surface">
                          {formatMoney(order.totalAmount)}
                        </span>
                        <CardAction
                          order={order}
                          canKitchen={canKitchen}
                          canClose={canClose}
                          onOpen={() => {
                            setCreating(false);
                            setSelectedId(order.id);
                          }}
                        />
                      </div>
                    </article>
                  ))
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <section className="overflow-hidden rounded-xl bg-surface-container-lowest shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-body-compact">
              <thead className="bg-surface-container-low text-label-micro tracking-wider text-outline uppercase">
                <tr>
                  <th className="px-3 py-2.5">Pedido</th>
                  <th className="px-3 py-2.5">Canal</th>
                  <th className="px-3 py-2.5">Mesa / cliente</th>
                  <th className="px-3 py-2.5">Itens</th>
                  <th className="px-3 py-2.5">Tempo</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container-low text-on-surface">
                {filtered.length === 0 ? (
                  <tr>
                    <td className="px-3 py-6 text-outline" colSpan={7}>
                      Nenhum pedido encontrado.
                    </td>
                  </tr>
                ) : (
                  filtered.map((order) => (
                    <tr
                      key={order.id}
                      className="cursor-pointer hover:bg-surface-container-low/50"
                      onClick={() => {
                        setCreating(false);
                        setSelectedId(order.id);
                      }}
                    >
                      <td className="px-3 py-3 font-mono font-semibold text-primary">#{order.sequence}</td>
                      <td className="px-3 py-3">{channelLabel(order.channel)}</td>
                      <td className="px-3 py-3 font-medium">{placeLabel(order)}</td>
                      <td className="max-w-xs truncate px-3 py-3 text-on-surface-variant">{summary(order)}</td>
                      <td className="px-3 py-3 font-mono">{ageLabel(order, now, timeZone)}</td>
                      <td className="px-3 py-3">{statusLabels[order.status]}</td>
                      <td className="px-3 py-3 text-right font-semibold">{formatMoney(order.totalAmount)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {creating ? (
        <Drawer title="Novo pedido" subtitle="Pedido de salão" onClose={() => setCreating(false)}>
          <BoundForm action={createWaiterOrderAction}>
            <label className="grid gap-1 text-label-regular text-outline">
              Mesa
              <select className={fieldClassName} name="tableId" required>
                <option value="">Escolha a mesa</option>
                {tables.map((table) => (
                  <option key={table.id} value={table.id}>
                    {table.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-label-regular text-outline">
              Produto
              <select className={fieldClassName} name="productId" required>
                <option value="">Escolha o produto</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-label-regular text-outline">
              Quantidade
              <input className={fieldClassName} name="quantity" type="number" min={1} defaultValue={1} />
            </label>
            <label className="grid gap-1 text-label-regular text-outline">
              Observações
              <input className={fieldClassName} name="notes" placeholder="Opcional" />
            </label>
            <SubmitButton pendingLabel="Criando pedido…">Criar pedido</SubmitButton>
          </BoundForm>
        </Drawer>
      ) : null}

      {selected ? (
        <Drawer
          title={`Pedido #${selected.sequence}`}
          subtitle={`${placeLabel(selected)} · ${statusLabels[selected.status]}`}
          onClose={() => setSelectedId(null)}
        >
          <div className="flex flex-col gap-3">
            {selected.delivery ? (
              <DeliveryDetails
                customerName={selected.customerName}
                delivery={selected.delivery}
                total={selected.totalAmount}
              />
            ) : null}
            {selected.notes ? (
              <p className="text-body-compact whitespace-pre-line text-on-surface-variant">Obs.: {selected.notes}</p>
            ) : null}
            <ul className="divide-y divide-surface-container-low rounded-lg border border-surface-container-low">
              {selected.items.length === 0 ? (
                <li className="px-3 py-3 text-body-compact text-outline">Sem itens</li>
              ) : (
                selected.items.map((item) => {
                  const cancelled = Boolean(item.cancelledAt);
                  const orderFinal = selected.status === "closed" || selected.status === "cancelled";
                  return (
                    <li key={item.id} className="flex flex-col gap-2 px-3 py-2">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p
                            className={`text-body-compact font-semibold ${
                              cancelled ? "text-outline line-through" : "text-on-surface"
                            }`}
                          >
                            {item.quantity}× {item.productName}
                          </p>
                          {item.detail ? <p className="text-label-regular text-primary">{item.detail}</p> : null}
                          <p className="text-label-micro text-outline">{formatMoney(item.unitPrice)}</p>
                          {cancelled ? (
                            <p className="text-label-micro text-error">
                              Cancelado{item.cancelReason ? ` · ${item.cancelReason}` : ""}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-body-compact font-semibold ${cancelled ? "text-outline line-through" : ""}`}
                          >
                            {formatMoney(Number(item.unitPrice) * item.quantity)}
                          </span>
                          {!cancelled && selected.status === "pending" && canUpdateItems ? (
                            <BoundForm action={removeItemAction}>
                              <input type="hidden" name="orderId" value={selected.id} />
                              <input type="hidden" name="itemId" value={item.id} />
                              <button type="submit" className="text-label-micro text-error">
                                Remover
                              </button>
                            </BoundForm>
                          ) : null}
                        </div>
                      </div>
                      {!cancelled && !orderFinal && canCancel ? (
                        <div className="flex items-center gap-3 pl-0.5">
                          <button
                            type="button"
                            onClick={() => setSwappingItemId(swappingItemId === item.id ? null : item.id)}
                            className="text-label-micro font-medium text-primary"
                          >
                            Trocar produto
                          </button>
                          <BoundForm action={cancelItemAction} className="contents">
                            <input type="hidden" name="orderId" value={selected.id} />
                            <input type="hidden" name="itemId" value={item.id} />
                            <button type="submit" className="text-label-micro font-medium text-error">
                              Cancelar item
                            </button>
                          </BoundForm>
                        </div>
                      ) : null}
                    </li>
                  );
                })
              )}
            </ul>
            {selected.delivery && Number(selected.delivery.fee) > 0 ? (
              <div className="flex items-center justify-between text-body-compact text-on-surface-variant">
                <span>Taxa de entrega</span>
                <span>{formatMoney(selected.delivery.fee)}</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between text-headline-sm font-semibold">
              <span>Total</span>
              <span className="text-primary">{formatMoney(selected.totalAmount)}</span>
            </div>
            {selected.status === "pending" && canUpdateItems ? (
              <button
                type="button"
                onClick={() => setAddingItem(true)}
                disabled={itemSending}
                className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg bg-surface-container-low px-3 text-body-compact font-medium text-primary disabled:opacity-60"
              >
                <Icon name="add" className="text-[16px]" />
                Incluir item
              </button>
            ) : null}
            {itemError ? (
              <p className="text-body-compact text-error" role="alert">
                {itemError}
              </p>
            ) : null}
          </div>
          <div className="mt-4 grid gap-2">
            <CardAction order={selected} canKitchen={canKitchen} canClose={canClose} wide />
            {canClose && canCloseFrom(selected) && selected.channel !== "waiter" ? (
              <div className="rounded-lg border border-outline-variant/30 p-3">
                <CloseOrderForm
                  key={selected.id}
                  orderId={selected.id}
                  total={selected.totalAmount}
                  place={placeLabel(selected)}
                  defaultMethod={selected.paymentMethod}
                  onSuccess={() => setSelectedId(null)}
                />
              </div>
            ) : null}
            {canClose && canCloseFrom(selected) && selected.channel === "waiter" ? (
              <p className="rounded-lg bg-surface-container-low p-3 text-label-regular text-on-surface-variant">
                Pedido de mesa: feche a conta pela mesa (garçom ou tela Mesas) para fechar todas as comandas juntas.
              </p>
            ) : null}
            {canCancel && selected.status !== "closed" && selected.status !== "cancelled" ? (
              <CancelOrderForm
                orderId={selected.id}
                total={selected.totalAmount}
                place={placeLabel(selected)}
                label="Cancelar pedido"
                icon="cancel"
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded bg-surface-container-lowest text-body-compact font-semibold text-error"
                onSuccess={() => setSelectedId(null)}
              />
            ) : null}
          </div>
        </Drawer>
      ) : null}

      {selected && addingItem ? (
        <ItemPickerSheet
          title="Incluir item"
          products={counterSaleProducts}
          confirmLabel="Incluir"
          onClose={() => setAddingItem(false)}
          onPick={(pick) => submitItemPick(pick)}
        />
      ) : null}
      {selected && swappingItemId ? (
        <ItemPickerSheet
          title="Trocar produto"
          products={counterSaleProducts}
          confirmLabel="Confirmar troca"
          onClose={() => setSwappingItemId(null)}
          onPick={(pick) => submitItemPick(pick, swappingItemId)}
        />
      ) : null}
    </div>
  );
}

function CardAction({
  order,
  canKitchen,
  canClose,
  wide = false,
  onOpen,
}: {
  order: BoardOrder;
  canKitchen: boolean;
  canClose: boolean;
  wide?: boolean;
  /** No cartão, "Fechar" abre o detalhe, onde se escolhe a forma de pagamento. */
  onOpen?: () => void;
}) {
  const delivery = order.channel === "delivery";
  // Pedido de mesa fecha pela mesa (garçom/Mesas), nunca por aqui — então não mostra "Fechar" no cartão.
  const waiterOrder = order.channel === "waiter";
  const label =
    order.status === "pending" && canKitchen
      ? "Aceitar"
      : order.status === "preparing" && canKitchen
        ? "Pronto"
        : order.status === "ready" && canClose
          ? delivery
            ? "Saiu para entrega"
            : waiterOrder
              ? null
              : "Fechar"
          : order.status === "out_for_delivery" && canClose
            ? "Fechar"
            : null;

  if (!label) return null;

  if (label === "Fechar") {
    // No detalhe o formulário de fechamento já aparece abaixo; no cartão, abre o detalhe.
    if (wide || !onOpen) return null;
    return (
      <button
        type="button"
        onClick={onOpen}
        className="h-7 rounded-lg bg-primary px-3 text-label-micro font-medium text-on-primary hover:bg-primary-container"
      >
        Fechar
      </button>
    );
  }

  const action = label === "Saiu para entrega" ? dispatchOrderAction : advanceOrderAction;
  const primary = label !== "Pronto";
  const pendingLabel =
    label === "Aceitar" ? "Aceitando…" : label === "Pronto" ? "Marcando…" : "Enviando…";

  return (
    <BoundForm action={action}>
      <input type="hidden" name="orderId" value={order.id} />
      <AdvanceButton label={label} pendingLabel={pendingLabel} primary={primary} wide={wide} />
    </BoundForm>
  );
}

/**
 * Some feedback visual (desabilita e troca o texto) enquanto o avanço de status está em andamento,
 * para um clique duplo em "Aceitar" não disparar duas transições e pular direto para "Pronto".
 */
function AdvanceButton({
  label,
  pendingLabel,
  primary,
  wide,
}: {
  label: string;
  pendingLabel: string;
  primary: boolean;
  wide: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-lg px-3 font-medium disabled:opacity-60 ${
        wide ? "h-10 w-full text-body-medium" : "h-7 text-label-micro"
      } ${primary ? "bg-primary text-on-primary hover:bg-primary-container" : "bg-surface-container-high text-on-surface"}`}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

function Drawer({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50">
      <button type="button" className="absolute inset-0 bg-inverse-surface/40" aria-label="Fechar" onClick={onClose} />
      <aside className="absolute top-0 right-0 flex h-full w-full max-w-md flex-col bg-surface-container-lowest shadow-2xl">
        <div className="flex items-center justify-between border-b border-surface-container-low bg-surface-container-low p-space-md">
          <div>
            <h2 className="text-headline-sm font-semibold text-on-surface">{title}</h2>
            <p className="text-label-micro text-outline">{subtitle}</p>
          </div>
          <button type="button" className="text-outline" onClick={onClose} aria-label="Fechar">
            <Icon name="close" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-space-md">{children}</div>
      </aside>
    </div>
  );
}

function FilterButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 font-medium ${
        active
          ? "border border-outline-variant/30 bg-surface-container-lowest font-semibold text-on-surface shadow-sm"
          : "text-outline hover:bg-surface-container-low hover:text-on-surface"
      }`}
    >
      {children}
    </button>
  );
}

function viewButton(active: boolean) {
  return active
    ? "rounded bg-surface-container-lowest px-3 py-1 font-medium text-on-surface shadow-sm"
    : "rounded px-3 py-1 text-outline hover:text-on-surface";
}

function placeLabel(order: BoardOrder) {
  if (order.tableName) return order.tableName;
  if (order.customerName) return order.customerName;
  return channelLabel(order.channel);
}

function channelLabel(channel: BoardOrder["channel"]) {
  switch (channel) {
    case "catalog":
      return "Catálogo";
    case "delivery":
      return "Delivery";
    case "counter":
      return "Balcão";
    default:
      return "Salão";
  }
}

/**
 * Lista de itens do card (quadro Kanban), maior e um por linha, com um checkbox só visual pra
 * marcar "já fiz" durante o preparo — não altera o pedido, fica salvo no navegador (sobrevive a
 * um F5, mas não sincroniza com outro aparelho/pessoa olhando o mesmo pedido).
 */
function OrderChecklist({ order }: { order: BoardOrder }) {
  const items = order.items.filter((item) => !item.cancelledAt);
  const storageKey = `pedidos:checklist:${order.id}`;
  // Lazy init: cada card é uma instância nova (key={order.id} na lista), então ler 1x no mount
  // já basta — sem precisar de efeito.
  const [checked, setChecked] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch {
      return new Set();
    }
  });

  function toggle(itemId: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify([...next]));
      } catch {
        // Conveniência visual só — se não der pra salvar, segue sem persistir.
      }
      return next;
    });
  }

  if (items.length === 0) {
    return <p className="text-body-compact text-outline">Sem itens</p>;
  }

  return (
    <ul className="flex flex-col gap-1.5" onClick={(event) => event.stopPropagation()}>
      {items.map((item) => {
        const done = checked.has(item.id);
        return (
          <li key={item.id}>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={done}
                onChange={() => toggle(item.id)}
                className="mt-1 size-4 shrink-0 accent-primary"
              />
              <span
                className={`text-body-medium ${done ? "text-outline line-through" : "font-medium text-on-surface"}`}
              >
                {item.quantity}× {item.productName}
                {item.detail ? (
                  <span className={`block text-body-compact ${done ? "text-outline" : "text-primary"}`}>
                    {item.detail}
                  </span>
                ) : null}
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function summary(order: BoardOrder) {
  return order.items
    .filter((item) => !item.cancelledAt)
    .map((item) => `${item.quantity}x ${item.productName}${item.detail ? ` (${item.detail})` : ""}`)
    .join(", ");
}

function ageLabel(order: BoardOrder, now: string, timeZone: string) {
  if (order.status === "closed" || order.status === "cancelled") {
    return new Date(order.createdAt).toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone,
    });
  }

  const minutes = Math.max(0, Math.floor((new Date(now).getTime() - new Date(order.createdAt).getTime()) / 60000));
  return minutes < 1 ? "agora" : `${minutes} min`;
}

function paymentLabel(method: string | null) {
  return method && isPaymentMethod(method) ? paymentMethodLabels[method] : "Pagamento não informado";
}

/** Troco que o entregador precisa levar (valor informado pelo cliente menos o total). */
function changeToBring(delivery: BoardDelivery, total: string) {
  if (delivery.paymentMethod !== "cash" || !delivery.changeFor) return null;
  const change = Number(delivery.changeFor) - Number(total);
  return change > 0 ? change : null;
}

function neighborhood(address: string | null) {
  return address?.split("\n")[1]?.split(" - ")[0] ?? null;
}

function DeliveryChips({ delivery, total }: { delivery: BoardDelivery; total: string }) {
  const change = changeToBring(delivery, total);
  const area = neighborhood(delivery.address);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 rounded bg-primary-fixed px-1.5 py-0.5 text-label-micro text-on-primary-fixed">
        <Icon name="two_wheeler" className="text-[13px]" />
        {area ?? "Delivery"}
      </span>
      <span className="inline-flex items-center gap-1 rounded bg-surface-container px-1.5 py-0.5 text-label-micro text-on-surface-variant">
        {delivery.paymentMethod && isPaymentMethod(delivery.paymentMethod) ? (
          <Icon name={paymentMethodIcons[delivery.paymentMethod]} className="text-[13px]" />
        ) : null}
        {paymentLabel(delivery.paymentMethod)}
        {change ? ` · troco ${formatMoney(change)}` : ""}
      </span>
    </div>
  );
}

function DeliveryDetails({
  customerName,
  delivery,
  total,
}: {
  customerName: string | null;
  delivery: BoardDelivery;
  total: string;
}) {
  const change = changeToBring(delivery, total);
  const phone = delivery.phone ?? "";
  const formattedPhone = phone.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
  const mapsUrl = delivery.address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(delivery.address.split("\n").slice(0, 2).join(", "))}`
    : null;

  return (
    <section className="flex flex-col gap-2.5 rounded-lg border border-primary/20 bg-primary-fixed/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-body-medium font-semibold text-on-surface">
          <Icon name="two_wheeler" className="text-primary" />
          Delivery
        </span>
        {customerName ? <span className="truncate text-body-compact text-on-surface">{customerName}</span> : null}
      </div>

      {phone ? (
        <div className="flex flex-wrap items-center gap-2 text-body-compact">
          <Icon name="call" className="text-outline" />
          <a href={`tel:+55${phone}`} className="font-medium text-on-surface underline-offset-2 hover:underline">
            {formattedPhone}
          </a>
          <a
            href={`https://wa.me/55${phone}`}
            target="_blank"
            rel="noreferrer"
            className="rounded bg-emerald-50 px-1.5 py-0.5 text-label-micro font-medium text-emerald-800 hover:bg-emerald-100"
          >
            WhatsApp
          </a>
        </div>
      ) : null}

      {delivery.address ? (
        <div className="flex items-start gap-2 text-body-compact">
          <Icon name="location_on" className="mt-0.5 text-outline" />
          <div className="min-w-0">
            <p className="whitespace-pre-line text-on-surface">{delivery.address}</p>
            {mapsUrl ? (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="text-label-regular font-medium text-tertiary hover:underline"
              >
                Abrir no mapa
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex items-start gap-2 text-body-compact">
        <Icon name="payments" className="mt-0.5 text-outline" />
        <div>
          <p className="font-medium text-on-surface">Recebe na entrega: {paymentLabel(delivery.paymentMethod)}</p>
          {delivery.paymentMethod === "cash" ? (
            <p className="text-on-surface-variant">
              {change
                ? `Troco para ${formatMoney(delivery.changeFor ?? "0")} — levar ${formatMoney(change)}`
                : "Sem troco"}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
