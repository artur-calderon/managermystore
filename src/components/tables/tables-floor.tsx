"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { BoundForm, SubmitButton, fieldClassName } from "@/components/shared/form";
import { Icon } from "@/components/ui/icon";
import {
  cancelItemAction,
  createWaiterOrderAction,
  removeItemAction,
  swapItemAction,
  upsertItemAction,
} from "@/modules/orders/actions";
import { deactivateTableAction, updateTableAction } from "@/modules/tables/actions";
import { groupOrderItems } from "@/lib/order-item-options";
import { CancelOrderForm } from "@/components/orders/cancel-order-form";
import { CloseTableForm } from "@/components/orders/close-table-form";
import { PartialItemPaymentForm, type PaymentGroup } from "@/components/orders/partial-item-payment-form";
import { SplitBillCalculator } from "@/components/orders/split-bill-calculator";
import { formatMoney } from "@/server/money";

export type FloorItem = {
  id: string;
  productId: string;
  productName: string;
  detail: string;
  quantity: number;
  unitPrice: string;
  createdAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
};

export type FloorOrder = {
  id: string;
  /** Número sequencial do pedido (ordem de chegada; menor = mais antigo = prepara primeiro). */
  sequence: number;
  status: "pending" | "preparing" | "ready";
  totalAmount: string;
  notes: string | null;
  items: FloorItem[];
};

export type FloorTable = {
  id: string;
  name: string;
  orders: FloorOrder[];
  /** Quanto ainda falta pagar (já descontando pagamentos parciais por item) e os grupos de itens em aberto. */
  paymentInfo: { remainingAmount: string; groups: PaymentGroup[] };
};

type ProductOption = { id: string; name: string };

const orderStatusLabels: Record<FloorOrder["status"], string> = {
  pending: "Nova",
  preparing: "Em preparo",
  ready: "Pronta",
};

export function TablesFloor({
  tables,
  products,
  open,
  canManage,
  canCreate,
  canUpdateItems,
  canClose,
  canCancel,
  now,
  timeZone,
}: {
  tables: FloorTable[];
  products: ProductOption[];
  open: boolean;
  canManage: boolean;
  canCreate: boolean;
  canUpdateItems: boolean;
  canClose: boolean;
  canCancel: boolean;
  now: string;
  timeZone: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "occupied" | "free">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return tables.filter((table) => {
      const occupied = table.orders.length > 0;
      if (filter === "occupied" && !occupied) return false;
      if (filter === "free" && occupied) return false;
      return !term || table.name.toLowerCase().includes(term);
    });
  }, [filter, query, tables]);

  const occupiedCount = tables.filter((table) => table.orders.length > 0).length;
  const freeCount = tables.length - occupiedCount;
  const openAmount = tables.reduce(
    (sum, table) => sum + table.orders.reduce((orderSum, order) => orderSum + Number(order.totalAmount), 0),
    0,
  );
  const occupancy = tables.length === 0 ? 0 : Math.round((occupiedCount / tables.length) * 100);
  const selected = tables.find((table) => table.id === selectedId) ?? null;

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-headline-md font-semibold tracking-tight text-on-surface">Mesas</h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-label-micro font-medium ${
                open ? "bg-emerald-50 text-emerald-800" : "bg-surface-container text-outline"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${open ? "bg-emerald-600" : "bg-outline"}`} />
              {open ? "Salão aberto" : "Salão suspenso"}
            </span>
          </div>
          <p className="mt-0.5 text-body-compact text-outline">Ocupação das mesas e comandas abertas.</p>
        </div>
        {canManage ? (
          <Link
            href="/painel/mesas/cadastro?nova=1"
            className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3.5 text-body-compact font-medium text-on-primary shadow-sm hover:bg-primary-container"
          >
            <Icon name="add" />
            Nova mesa
          </Link>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Metric label="Mesas ocupadas" value={`${occupiedCount}`} detail={`/ ${tables.length}`} aside={`${occupancy}%`} />
        <Metric label="Mesas livres" value={`${freeCount}`} />
        <Metric label="Em aberto" value={formatMoney(openAmount)} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-outline-variant/30 bg-surface-container-lowest p-3 shadow-sm">
        <div className="flex items-center gap-1 rounded-lg bg-surface-container-low p-0.5">
          <FilterButton active={filter === "all"} onClick={() => setFilter("all")}>
            Todas ({tables.length})
          </FilterButton>
          <FilterButton active={filter === "occupied"} onClick={() => setFilter("occupied")}>
            Ocupadas ({occupiedCount})
          </FilterButton>
          <FilterButton active={filter === "free"} onClick={() => setFilter("free")}>
            Livres ({freeCount})
          </FilterButton>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3 text-label-micro font-medium text-outline">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Livre
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-primary" /> Ocupada
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-tertiary" /> Pronta
            </span>
          </div>
          <div className="relative">
            <Icon name="search" className="absolute top-2 left-2.5 text-[16px] text-outline" />
            <input
              className="h-8 w-56 rounded border border-outline-variant/30 bg-surface-container-low pr-3 pl-8 text-body-compact outline-none placeholder:text-outline focus:border-primary"
              placeholder="Buscar mesa..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-space-lg xl:grid-cols-12">
        <div className="xl:col-span-8">
          {visible.length === 0 ? (
            <p className="rounded-lg border border-outline-variant/30 bg-surface-container-lowest px-4 py-8 text-body-compact text-outline">
              {tables.length === 0 ? "Nenhuma mesa cadastrada." : "Nenhuma mesa encontrada."}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {visible.map((table) => {
                const tone = tableTone(table);
                const selectedCard = table.id === selected?.id;
                return (
                  <button
                    key={table.id}
                    type="button"
                    onClick={() => setSelectedId(table.id)}
                    className={`flex h-24 flex-col justify-between rounded-lg bg-surface-container-lowest p-3.5 text-left transition-colors ${
                      selectedCard
                        ? "border-2 border-primary shadow-sm"
                        : "border border-outline-variant/30 hover:border-outline-variant/60"
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className={`text-headline-sm font-semibold ${tone === "free" ? "text-outline" : "text-on-surface"}`}>
                        {table.name}
                      </span>
                      {tone === "ready" ? (
                        <span className="text-label-micro font-medium text-tertiary">Pronta</span>
                      ) : (
                        <span
                          className={`h-2 w-2 rounded-full ${tone === "free" ? "bg-emerald-500" : "bg-primary"}`}
                        />
                      )}
                    </span>
                    <span className="flex items-center justify-between text-body-compact">
                      <span className="text-label-micro text-outline">
                        {tone === "free" ? "Livre" : `${table.orders.length} comanda${table.orders.length > 1 ? "s" : ""}`}
                      </span>
                      <span className={`font-medium ${tone === "ready" ? "text-primary" : "text-on-surface"}`}>
                        {tone === "free" ? "" : formatMoney(tableTotal(table))}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <aside className="flex flex-col gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-sm xl:sticky xl:top-20 xl:col-span-4">
          {selected ? (
            <TableDetail
              table={selected}
              products={products}
              canManage={canManage}
              canCreate={canCreate}
              canUpdateItems={canUpdateItems}
              canClose={canClose}
              canCancel={canCancel}
              now={now}
              timeZone={timeZone}
            />
          ) : (
            <p className="text-body-compact text-outline">Selecione uma mesa para ver a comanda.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

function TableDetail({
  table,
  products,
  canManage,
  canCreate,
  canUpdateItems,
  canClose,
  canCancel,
  now,
  timeZone,
}: {
  table: FloorTable;
  products: ProductOption[];
  canManage: boolean;
  canCreate: boolean;
  canUpdateItems: boolean;
  canClose: boolean;
  canCancel: boolean;
  now: string;
  timeZone: string;
}) {
  const tone = tableTone(table);
  // Comanda única da mesa: os itens de todas as rodadas enviadas aparecem juntos, cada um com seu status.
  const mergedItems = [...table.orders]
    .sort((a, b) => a.sequence - b.sequence)
    .flatMap((order) => order.items.map((item) => ({ ...item, status: order.status, orderId: order.id })));
  // Itens iguais (mesmo produto/variação/opções, mesmo status) lançados em rodadas diferentes
  // aparecem juntos numa única linha, com a quantidade somada.
  const mergedGroups = groupOrderItems(mergedItems.map((item) => ({ ...item, title: item.productName })));
  const pendingOrder = table.orders.find((order) => order.status === "pending");
  const total = tableTotal(table);
  const remaining = Number(table.paymentInfo.remainingAmount);
  const paidAmount = total - remaining;
  const [swappingItemId, setSwappingItemId] = useState<string | null>(null);
  const [payingPartial, setPayingPartial] = useState(false);
  const [splitting, setSplitting] = useState(false);

  /** "22:11 · há 8 min" — hora do lançamento e tempo decorrido. */
  function formatAddedAt(createdAt: string) {
    const clock = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone }).format(
      new Date(createdAt),
    );
    const elapsed = Math.max(0, Math.floor((Date.parse(now) - Date.parse(createdAt)) / 60000));
    const ago = elapsed < 1 ? "agora" : elapsed < 60 ? `há ${elapsed} min` : `há ${Math.floor(elapsed / 60)}h`;
    return `${clock} · ${ago}`;
  }

  /** Uma linha de um lançamento (dentro de um grupo expandido, ou sozinho): hora, status e suas próprias ações. */
  function renderMergedItem(item: (typeof mergedGroups)[number]["items"][number]) {
    const cancelled = Boolean(item.cancelledAt);
    return (
      <div key={item.id} className="flex flex-col gap-1.5 py-2 first:pt-0 last:pb-0">
        <div className="flex items-start justify-between gap-3">
          <span className={`text-body-compact ${cancelled ? "text-outline line-through" : "text-on-surface"}`}>
            {item.quantity}x {item.title}
            {item.detail ? (
              <span className="block text-label-regular text-primary">{item.detail}</span>
            ) : null}
            <span className="block text-label-micro text-outline">{formatAddedAt(item.createdAt)}</span>
            {cancelled ? (
              <span className="block text-label-micro text-error">
                Cancelado{item.cancelReason ? ` · ${item.cancelReason}` : ""}
              </span>
            ) : null}
          </span>
          <span className="flex items-center gap-2">
            <span className="rounded-full bg-surface-container-high px-1.5 py-0.5 text-label-micro text-outline">
              {orderStatusLabels[item.status]}
            </span>
            <span className={`text-body-compact font-medium ${cancelled ? "text-outline line-through" : ""}`}>
              {formatMoney(Number(item.unitPrice) * item.quantity)}
            </span>
            {!cancelled && item.status === "pending" && canUpdateItems && pendingOrder ? (
              <BoundForm action={removeItemAction}>
                <input type="hidden" name="orderId" value={pendingOrder.id} />
                <input type="hidden" name="itemId" value={item.id} />
                <button
                  type="submit"
                  className="h-7 rounded-lg bg-error/10 px-2.5 text-label-micro font-medium text-error"
                >
                  Remover
                </button>
              </BoundForm>
            ) : null}
          </span>
        </div>
        {!cancelled && canCancel ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSwappingItemId(swappingItemId === item.id ? null : item.id)}
              className="h-7 rounded-lg bg-primary/10 px-2.5 text-label-micro font-medium text-primary"
            >
              Trocar produto
            </button>
            <BoundForm action={cancelItemAction} className="contents">
              <input type="hidden" name="orderId" value={item.orderId} />
              <input type="hidden" name="itemId" value={item.id} />
              <button
                type="submit"
                className="h-7 rounded-lg bg-error/10 px-2.5 text-label-micro font-medium text-error"
              >
                Cancelar item
              </button>
            </BoundForm>
          </div>
        ) : null}
        {swappingItemId === item.id ? (
          <BoundForm
            action={swapItemAction}
            className="flex flex-wrap items-center gap-1.5 rounded-lg bg-surface-container-low p-2"
            onSuccess={() => setSwappingItemId(null)}
          >
            <input type="hidden" name="orderId" value={item.orderId} />
            <input type="hidden" name="itemId" value={item.id} />
            <select className={`${fieldClassName} w-auto flex-1`} name="productId" required>
              <option value="">Novo produto</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
            <input
              className={`${fieldClassName} w-16`}
              name="quantity"
              type="number"
              min={1}
              defaultValue={item.quantity}
            />
            <SubmitButton
              pendingLabel="Trocando…"
              className="h-8 rounded bg-primary px-3 text-label-micro font-medium text-on-primary"
            >
              Confirmar troca
            </SubmitButton>
          </BoundForm>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 pb-3">
        <div>
          <h2 className="text-headline-md font-semibold text-on-surface">{table.name}</h2>
          <p className="text-body-compact text-outline">
            {tone === "free" ? "Sem comanda aberta" : tone === "ready" ? "Pronta para fechar" : "Ocupada"}
          </p>
        </div>
        <span
          className={`rounded px-2 py-0.5 text-label-micro font-semibold ${
            tone === "free"
              ? "bg-emerald-50 text-emerald-800"
              : tone === "ready"
                ? "bg-tertiary-fixed text-on-tertiary-fixed"
                : "bg-primary-fixed text-on-primary-fixed"
          }`}
        >
          {tone === "free" ? "Livre" : tone === "ready" ? "Pronta" : "Ocupada"}
        </span>
      </div>

      {table.orders.length === 0 && canCreate ? (
        <BoundForm action={createWaiterOrderAction}>
          <input type="hidden" name="tableId" value={table.id} />
          <SubmitButton pendingLabel="Abrindo…">Abrir comanda</SubmitButton>
        </BoundForm>
      ) : null}

      {table.orders.length > 0 ? (
        <section className="flex flex-col gap-2">
          <ul className="max-h-72 divide-y divide-outline-variant/20 overflow-y-auto">
            {mergedGroups.length === 0 ? (
              <li className="py-2 text-body-compact text-outline">Nenhum item</li>
            ) : (
              mergedGroups.map((group) => {
                const first = group.items[0];
                // Agrupado (mais de um lançamento igual) vira um menu que expande mostrando cada
                // lançamento separado, do mais recente pro mais antigo, cada um com suas ações.
                if (group.items.length === 1) {
                  return (
                    <li key={group.key} className="py-0">
                      {renderMergedItem(first)}
                    </li>
                  );
                }
                const cancelled = Boolean(first.cancelledAt);
                const groupTotal = group.items.reduce(
                  (sum, item) => sum + Number(item.unitPrice) * item.quantity,
                  0,
                );
                const mostRecent = group.items[group.items.length - 1];
                return (
                  <li key={group.key} className="py-2">
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
                        <span
                          className={`text-body-compact ${cancelled ? "text-outline line-through" : "text-on-surface"}`}
                        >
                          {group.quantity}x {first.title}
                          {first.detail ? (
                            <span className="block text-label-regular text-primary">{first.detail}</span>
                          ) : null}
                          <span className="block text-label-micro text-outline">
                            {group.items.length} lançamentos · último {formatAddedAt(mostRecent.createdAt)}
                          </span>
                        </span>
                        <span className="flex items-center gap-2">
                          <span className="rounded-full bg-surface-container-high px-1.5 py-0.5 text-label-micro text-outline">
                            {orderStatusLabels[first.status]}
                          </span>
                          <span
                            className={`text-body-compact font-medium ${cancelled ? "text-outline line-through" : ""}`}
                          >
                            {formatMoney(groupTotal)}
                          </span>
                          <Icon
                            name="expand_more"
                            className="text-outline transition-transform group-open:rotate-180"
                          />
                        </span>
                      </summary>
                      <div className="mt-1 flex flex-col divide-y divide-outline-variant/20 border-t border-outline-variant/20">
                        {[...group.items].reverse().map((item) => renderMergedItem(item))}
                      </div>
                    </details>
                  </li>
                );
              })
            )}
          </ul>
          {paidAmount > 0 ? (
            <div className="flex items-baseline justify-between border-t border-outline-variant/20 pt-2 text-body-compact text-tertiary">
              <span>Já pago (parcial)</span>
              <span className="font-semibold">− {formatMoney(paidAmount)}</span>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between border-t border-outline-variant/20 pt-2">
            <span className="text-headline-sm font-semibold">{paidAmount > 0 ? "Falta pagar" : "Total"}</span>
            <span className="text-metric-headline font-semibold text-primary">{formatMoney(remaining)}</span>
          </div>
          {pendingOrder && canUpdateItems ? (
            <BoundForm action={upsertItemAction}>
              <input type="hidden" name="orderId" value={pendingOrder.id} />
              {products.length === 0 ? (
                <p className="text-body-compact text-outline">Cadastre um produto para lançar itens.</p>
              ) : (
                <select className={fieldClassName} name="productId" required>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              )}
              <input className={fieldClassName} name="quantity" type="number" min={1} defaultValue={1} />
              <SubmitButton pendingLabel="Lançando…">Lançar item</SubmitButton>
            </BoundForm>
          ) : null}
          <div className="grid gap-2">
            {canClose ? (
              <>
                <CloseTableForm tableId={table.id} total={remaining} place={table.name} />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPayingPartial((value) => !value)}
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary/10 text-label-regular font-medium text-primary"
                  >
                    <Icon name="payments" className="text-[16px]" />
                    Pagamento parcial
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitting((value) => !value)}
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary/10 text-label-regular font-medium text-primary"
                  >
                    <Icon name="groups" className="text-[16px]" />
                    Dividir conta
                  </button>
                </div>
                {payingPartial ? (
                  <div className="rounded-lg border border-outline-variant/30 p-3">
                    <PartialItemPaymentForm
                      tableId={table.id}
                      groups={table.paymentInfo.groups}
                      onSuccess={() => setPayingPartial(false)}
                    />
                  </div>
                ) : null}
                {splitting ? (
                  <div className="rounded-lg border border-outline-variant/30 p-3">
                    <SplitBillCalculator total={remaining} />
                  </div>
                ) : null}
              </>
            ) : null}
            {canCancel
              ? table.orders.map((order) => (
                  <CancelOrderForm
                    key={order.id}
                    orderId={order.id}
                    total={order.totalAmount}
                    place={table.name}
                    label={`Cancelar rodada ${orderStatusLabels[order.status].toLowerCase()} (${formatMoney(order.totalAmount)})`}
                  />
                ))
              : null}
          </div>
        </section>
      ) : null}

      {canManage ? (
        <div className="grid gap-3 border-t border-outline-variant/20 pt-3">
          <BoundForm action={updateTableAction}>
            <input type="hidden" name="tableId" value={table.id} />
            <input className={fieldClassName} name="name" defaultValue={table.name} required />
            <SubmitButton pendingLabel="Renomeando…">Renomear</SubmitButton>
          </BoundForm>
          {table.orders.length === 0 ? (
            <BoundForm action={deactivateTableAction}>
              <input type="hidden" name="tableId" value={table.id} />
              <button type="submit" className="text-left text-body-compact text-error">
                Desativar mesa
              </button>
            </BoundForm>
          ) : (
            <p className="text-label-micro text-outline">A mesa tem comanda aberta.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}

function Metric({
  label,
  value,
  detail,
  aside,
}: {
  label: string;
  value: string;
  detail?: string;
  aside?: string;
}) {
  return (
    <article className="flex items-center justify-between rounded-lg border border-outline-variant/30 bg-surface-container-lowest p-3.5">
      <div>
        <p className="text-label-regular text-outline">{label}</p>
        <p className="mt-0.5 text-metric-headline font-semibold text-on-surface">
          {value} {detail ? <span className="text-body-compact font-normal text-outline">{detail}</span> : null}
        </p>
      </div>
      {aside ? (
        <span className="rounded bg-primary-fixed px-2 py-0.5 text-label-micro font-semibold text-on-primary-fixed">
          {aside}
        </span>
      ) : null}
    </article>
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
      className={`rounded px-3 py-1 text-body-compact font-medium ${
        active ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-outline hover:text-on-surface"
      }`}
    >
      {children}
    </button>
  );
}

function tableTone(table: FloorTable): "free" | "occupied" | "ready" {
  if (table.orders.length === 0) return "free";
  return table.orders.every((order) => order.status === "ready") ? "ready" : "occupied";
}

function tableTotal(table: FloorTable) {
  return table.orders.reduce((sum, order) => sum + Number(order.totalAmount), 0);
}
