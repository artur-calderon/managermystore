import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { CancelOrderForm } from "@/components/orders/cancel-order-form";
import { CloseOrderForm } from "@/components/orders/close-order-form";
import { CounterSaleModal } from "@/components/orders/counter-sale-modal";
import { BoundForm, SubmitButton, fieldClassName } from "@/components/shared/form";
import { Icon } from "@/components/ui/icon";
import { emptyConfig } from "@/lib/product-config";
import { isPaymentMethod, paymentMethodIcons, paymentMethodLabels, paymentMethods } from "@/lib/payment-methods";
import { addCashMovementAction } from "@/modules/cash/actions";
import { listCashMovements } from "@/modules/cash/service";
import { listCategories, listProducts } from "@/modules/catalog/service";
import { loadProductConfigs } from "@/modules/catalog/variations";
import { listClosableOrders } from "@/modules/orders/service";
import { db } from "@/lib/db";
import { formatDateBR, parseReportParams, shiftDate } from "@/modules/reports/period";
import { getEstablishmentForActor } from "@/modules/tenancy/service";
import { formatMoney, fromCents, toCents } from "@/server/money";
import { requirePageActor } from "@/server/context";
import { zonedEnd, zonedStart } from "@/server/time";

type SearchParams = Promise<{ dia?: string }>;

export default function CashPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-body-compact text-outline">Carregando…</p>}>
      <Cash searchParams={searchParams} />
    </Suspense>
  );
}

const statusLabels: Record<string, string> = {
  pending: "Nova",
  preparing: "Em preparo",
  ready: "Pronta",
  out_for_delivery: "Saiu para entrega",
};

async function Cash({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requirePageActor("/painel/caixa");
  const params = await searchParams;
  const { from: day, today } = parseReportParams({ from: params.dia }, actor.timezone);
  const isToday = day === today;

  const [establishment, closable, movements, products, categories] = await Promise.all([
    getEstablishmentForActor(actor),
    listClosableOrders(actor.establishmentId),
    listCashMovements(actor, {
      start: zonedStart(day, actor.timezone),
      end: zonedEnd(day, actor.timezone),
    }),
    listProducts(actor.establishmentId, true),
    listCategories(actor.establishmentId),
  ]);
  const configs = await loadProductConfigs(
    db,
    products.map((product) => product.id),
  );
  const counterSaleProducts = products.map((product) => ({
    id: product.id,
    name: product.name,
    description: product.description,
    price: Number(product.price),
    categoryId: product.categoryId,
    categoryName: product.categoryName,
    stockQuantity: product.stockQuantity,
    isAvailable: product.isAvailable,
    config: configs.get(product.id) ?? emptyConfig,
  }));

  let inflow = 0;
  let outflow = 0;
  let sales = 0;
  let salesCount = 0;
  let otherIn = 0;
  let outflowCount = 0;
  const byMethod = new Map<string, { cents: number; count: number }>();

  for (const movement of movements) {
    const cents = toCents(movement.amount);
    if (movement.type === "in") {
      inflow += cents;
      if (movement.orderId) {
        sales += cents;
        salesCount += 1;
        const key = movement.paymentMethod ?? "none";
        const current = byMethod.get(key) ?? { cents: 0, count: 0 };
        byMethod.set(key, { cents: current.cents + cents, count: current.count + 1 });
      } else {
        otherIn += cents;
      }
    } else {
      outflow += cents;
      outflowCount += 1;
    }
  }

  const methodRows = [...paymentMethods, "none" as const]
    .map((method) => ({ method, ...(byMethod.get(method) ?? { cents: 0, count: 0 }) }))
    .filter((row) => row.method !== "none" || row.count > 0);

  const open = establishment.status === "active";
  const dayHref = (date: string) => (date === today ? "/painel/caixa" : `/painel/caixa?dia=${date}`);

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="flex flex-col justify-between gap-space-md border-b border-outline-variant/20 pb-space-lg lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-headline-md font-semibold tracking-tight text-on-surface">Caixa</h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-label-micro font-medium ${
                open
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-outline-variant/40 bg-surface-container text-outline"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${open ? "bg-emerald-600" : "bg-outline"}`} />
              {open ? "Aberto" : "Suspenso"}
            </span>
          </div>
          <p className="text-body-compact text-outline">
            Operador: <span className="font-medium text-on-surface">{actor.userName}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={dayHref(shiftDate(day, -1))}
            aria-label="Dia anterior"
            className="inline-flex size-9 items-center justify-center rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"
          >
            <Icon name="chevron_left" />
          </Link>
          <form className="flex items-center gap-2">
            <input
              className={`${fieldClassName} h-9! w-40`}
              type="date"
              name="dia"
              defaultValue={day}
              max={today}
              aria-label="Dia do caixa"
            />
            <button
              type="submit"
              className="h-9 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-3 text-body-compact font-medium text-on-surface hover:bg-surface-container-low"
            >
              Ver
            </button>
          </form>
          {isToday ? null : (
            <>
              <Link
                href={dayHref(shiftDate(day, 1))}
                aria-label="Próximo dia"
                className="inline-flex size-9 items-center justify-center rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-on-surface hover:bg-surface-container-low"
              >
                <Icon name="chevron_right" />
              </Link>
              <Link
                href="/painel/caixa"
                className="inline-flex h-9 items-center rounded-lg bg-primary px-3.5 text-body-compact font-semibold text-on-primary hover:bg-primary-container"
              >
                Hoje
              </Link>
            </>
          )}
        </div>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Metric
          label={isToday ? "Saldo de hoje" : `Saldo de ${formatDateBR(day)}`}
          value={formatMoney(fromCents(inflow - outflow))}
          detail={`Entradas ${formatMoney(fromCents(inflow))} · saídas ${formatMoney(fromCents(outflow))}`}
        />
        <Metric
          label="Vendas lançadas"
          value={formatMoney(fromCents(sales))}
          detail={`${salesCount} ${salesCount === 1 ? "conta fechada" : "contas fechadas"}${
            otherIn > 0 ? ` · outras entradas ${formatMoney(fromCents(otherIn))}` : ""
          }`}
          tone="positive"
        />
        <Metric
          label="Saídas"
          value={outflow === 0 ? formatMoney(0) : formatMoney(fromCents(-outflow))}
          detail={`${outflowCount} ${outflowCount === 1 ? "retirada registrada" : "retiradas registradas"}`}
          tone="negative"
        />
      </section>

      <div className="grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12">
        <div className="flex flex-col gap-space-lg lg:col-span-8">
          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-space-md shadow-sm">
            <div className="mb-3 flex items-center justify-between border-b border-outline-variant/20 pb-3">
              <h2 className="text-headline-sm font-semibold text-on-surface">Vendas por forma de pagamento</h2>
              <span className="text-label-micro text-outline">{formatDateBR(day)}</span>
            </div>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {methodRows.map((row) => (
                <li
                  key={row.method}
                  className={`rounded-lg border border-outline-variant/30 p-3 ${row.count === 0 ? "opacity-60" : ""}`}
                >
                  <div className="flex items-center gap-1.5 text-label-regular font-medium text-outline">
                    <Icon name={row.method === "none" ? "help" : paymentMethodIcons[row.method]} className="text-[16px]!" />
                    {row.method === "none" ? "Não informado" : paymentMethodLabels[row.method]}
                  </div>
                  <div className="mt-1 text-headline-sm font-semibold text-on-surface">{formatMoney(fromCents(row.cents))}</div>
                  <div className="text-label-micro text-outline">
                    {row.count} {row.count === 1 ? "conta" : "contas"}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-space-md shadow-sm">
            <div className="mb-1 flex items-center justify-between border-b border-outline-variant/20 pb-3">
              <h2 className="text-headline-sm font-semibold text-on-surface">Extrato</h2>
              <span className="text-label-micro text-outline">{movements.length} lançamentos</span>
            </div>
            {movements.length === 0 ? (
              <p className="py-6 text-body-compact text-outline">Nenhuma movimentação neste dia.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-body-compact">
                  <thead>
                    <tr className="border-b border-outline-variant/20 text-label-micro tracking-wider text-outline uppercase">
                      <th className="w-20 py-2 font-medium">Hora</th>
                      <th className="py-2 font-medium">Descrição</th>
                      <th className="py-2 text-right font-medium">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/20">
                    {movements.map((movement) => {
                      const incoming = movement.type === "in";
                      return (
                        <tr key={movement.id}>
                          <td className="py-3 font-mono text-label-regular text-outline">
                            {movement.occurredAt.toLocaleTimeString("pt-BR", {
                              hour: "2-digit",
                              minute: "2-digit",
                              timeZone: actor.timezone,
                            })}
                          </td>
                          <td className="py-3">
                            <div className="font-medium text-on-surface">{movementTitle(movement)}</div>
                            <div className="text-label-micro text-outline">{movementKind(movement)}</div>
                          </td>
                          <td
                            className={`py-3 text-right font-semibold ${incoming ? "text-emerald-800" : "text-error"}`}
                          >
                            {incoming ? "+" : "−"}
                            {formatMoney(movement.amount)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-space-lg lg:col-span-4">
          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-space-md shadow-sm">
            <h2 className="text-headline-sm font-semibold text-on-surface">Contas abertas</h2>
            <p className="mb-3 text-body-compact text-outline">
              Fechar a conta lança o total como entrada no caixa de hoje.
            </p>
            {closable.length === 0 ? (
              <p className="text-body-compact text-outline">Nenhuma conta aberta.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {closable.map((order) => (
                  <li key={order.id} className="rounded-lg border border-outline-variant/30 p-3">
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-label-micro text-outline">
                            #{order.id.slice(0, 8)} · {statusLabels[order.status] ?? order.status}
                          </p>
                          <p className="text-body-compact font-medium text-on-surface">{placeLabel(order)}</p>
                          {order.channel === "delivery" ? (
                            <p className="text-label-regular text-on-surface-variant">
                              Delivery ·{" "}
                              {order.paymentMethod && isPaymentMethod(order.paymentMethod)
                                ? paymentMethodLabels[order.paymentMethod]
                                : "pagamento não informado"}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-body-compact font-semibold">{formatMoney(order.totalAmount)}</span>
                          <Icon name="expand_more" className="text-outline transition-transform group-open:rotate-180" />
                        </div>
                      </summary>
                      <div className="mt-3 grid gap-2 border-t border-outline-variant/20 pt-3">
                        {order.channel === "waiter" ? (
                          <p className="rounded-lg bg-surface-container-low p-2 text-label-regular text-on-surface-variant">
                            Pedido de mesa: feche a conta pela mesa (garçom ou tela Mesas) para fechar todas as
                            comandas juntas.
                          </p>
                        ) : (
                          <CloseOrderForm
                            orderId={order.id}
                            total={order.totalAmount}
                            place={placeLabel(order)}
                            defaultMethod={order.paymentMethod}
                          />
                        )}
                        <CancelOrderForm
                          orderId={order.id}
                          total={order.totalAmount}
                          place={placeLabel(order)}
                          label="Cancelar"
                        />
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {isToday ? (
            <>
              <section id="venda-balcao" className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-space-md shadow-sm">
                <h2 className="mb-1 text-headline-sm font-semibold text-on-surface">Venda avulsa</h2>
                <p className="mb-3 text-body-compact text-outline">
                  Para quem pede no balcão/retirada, sem mesa. Vira um pedido pendente: aparece em Pedidos para a
                  cozinha preparar e aqui para fechar quando o cliente pagar.
                </p>
                <CounterSaleModal products={counterSaleProducts} categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
              </section>

              <section id="entrada" className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-space-md shadow-sm">
                <h2 className="mb-3 text-headline-sm font-semibold text-on-surface">Entrada manual</h2>
                <p className="mb-3 text-body-compact text-outline">
                  Para dinheiro que entra sem ser venda de produto (ex.: troco inicial, aporte).
                </p>
                <BoundForm action={addCashMovementAction}>
                  <input type="hidden" name="type" value="in" />
                  <input className={fieldClassName} name="amount" placeholder="Valor" required />
                  <input className={fieldClassName} name="description" placeholder="Descrição, se houver" />
                  <SubmitButton pendingLabel="Registrando…">Registrar entrada</SubmitButton>
                </BoundForm>
              </section>

              <section id="saida" className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-space-md shadow-sm">
                <h2 className="mb-3 text-headline-sm font-semibold text-on-surface">Saída</h2>
                <BoundForm action={addCashMovementAction}>
                  <input type="hidden" name="type" value="out" />
                  <input className={fieldClassName} name="amount" placeholder="Valor" required />
                  <input className={fieldClassName} name="description" placeholder="Motivo" required />
                  <SubmitButton pendingLabel="Registrando…">Registrar saída</SubmitButton>
                </BoundForm>
              </section>
            </>
          ) : (
            <p className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-space-md text-body-compact text-outline">
              Entradas e saídas manuais são lançadas no caixa de hoje.{" "}
              <Link href="/painel/caixa" className="font-medium text-primary hover:underline">
                Ir para hoje
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  detail,
  tone = "neutral",
}: {
  label: string;
  value: string;
  detail: string;
  tone?: "neutral" | "positive" | "negative";
}) {
  const valueColor = tone === "positive" ? "text-emerald-800" : tone === "negative" ? "text-error" : "text-on-surface";

  return (
    <article className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-5 shadow-sm">
      <span className="block text-label-regular font-medium text-outline">{label}</span>
      <span className={`mt-2 block text-metric-headline font-semibold tracking-tight ${valueColor}`}>{value}</span>
      <span className="mt-1 block text-label-micro text-outline">{detail}</span>
    </article>
  );
}

function movementTitle(movement: {
  orderId: string | null;
  type: string;
  description: string | null;
  tableName: string | null;
  customerName: string | null;
  channel: string | null;
}) {
  if (movement.orderId) {
    return `Venda — ${placeLabel(movement)}`;
  }
  return movement.description?.trim() || (movement.type === "in" ? "Entrada" : "Saída");
}

function movementKind(movement: { orderId: string | null; type: string; paymentMethod: string | null }) {
  if (movement.orderId) {
    const method =
      movement.paymentMethod && isPaymentMethod(movement.paymentMethod)
        ? paymentMethodLabels[movement.paymentMethod]
        : "pagamento não informado";
    return `Pedido #${movement.orderId.slice(0, 8)} · ${method}`;
  }
  return movement.type === "in" ? "Entrada" : "Saída";
}

function placeLabel(order: { tableName: string | null; customerName: string | null; channel: string | null }) {
  if (order.tableName) return order.tableName;
  if (order.customerName) return order.customerName;
  if (order.channel === "catalog") return "Catálogo";
  if (order.channel === "delivery") return "Delivery";
  if (order.channel === "counter") return "Balcão";
  return "Salão";
}
