import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { fieldClassName } from "@/components/shared/form";
import { ProductCategoryFilter, type ReportGroup } from "@/components/reports/product-category-filter";
import { Icon } from "@/components/ui/icon";
import { MetricCard } from "@/components/ui/metric-card";
import { Panel } from "@/components/ui/panel";
import { isPaymentMethod, paymentMethodLabels } from "@/lib/payment-methods";
import {
  formatDateBR,
  parseReportParams,
  periodPresets,
  reportTabLabels,
  reportTabs,
  type ReportTab,
} from "@/modules/reports/period";
import {
  getCashFlowReport,
  getCategoryDetailReport,
  getCostReport,
  getProductDetailReport,
  getProductSalesReport,
} from "@/modules/reports/service";
import { listCategories, listProducts } from "@/modules/catalog/service";
import { requirePageActor, type SessionActor } from "@/server/context";
import { formatMoney, fromCents } from "@/server/money";

type SearchParams = Promise<{
  tab?: string;
  from?: string;
  to?: string;
  p?: string | string[];
  c?: string | string[];
  group?: string;
}>;

export default function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-body-compact text-outline">Carregando…</p>}>
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

const money = (cents: number) => formatMoney(fromCents(cents));
const percent = (rate: number) =>
  new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 }).format(rate);
const units = (quantity: number) => `${quantity} ${quantity === 1 ? "unidade" : "unidades"}`;

function href(tab: ReportTab, from: string, to: string) {
  return `/painel/relatorios?${new URLSearchParams({ tab, from, to })}`;
}

async function Reports({ searchParams }: { searchParams: SearchParams }) {
  await connection();
  const actor = await requirePageActor("/painel/relatorios");
  const params = await searchParams;
  const { tab, from, to } = parseReportParams(params, actor.timezone);
  const selectedProductIds = Array.isArray(params.p) ? params.p : params.p ? [params.p] : [];
  const selectedCategoryIds = Array.isArray(params.c) ? params.c : params.c ? [params.c] : [];
  const group: ReportGroup = params.group === "categoria" ? "categoria" : "produto";
  const presets = periodPresets(actor.timezone);
  const periodLabel = from === to ? formatDateBR(from) : `${formatDateBR(from)} a ${formatDateBR(to)}`;

  return (
    <div className="flex flex-col gap-space-lg">
      <div className="flex flex-col justify-between gap-space-md border-b border-outline-variant/20 pb-space-lg lg:flex-row lg:items-end">
        <div>
          <h1 className="text-headline-md font-semibold tracking-tight text-on-surface">Relatórios</h1>
          <p className="mt-0.5 text-body-compact text-outline">
            {reportTabLabels[tab]} · {periodLabel}
          </p>
        </div>
        <a
          href={`/painel/relatorios/exportar?${new URLSearchParams({ tab, from, to })}`}
          className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-3.5 text-body-compact font-medium text-on-surface hover:bg-surface-container-low"
        >
          <Icon name="download" />
          Exportar CSV
        </a>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-space-md">
        <form className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value={tab} />
          <label className="flex flex-col gap-1 text-label-micro font-medium text-outline">
            De
            <input className={`${fieldClassName} w-40`} type="date" name="from" defaultValue={from} />
          </label>
          <label className="flex flex-col gap-1 text-label-micro font-medium text-outline">
            Até
            <input className={`${fieldClassName} w-40`} type="date" name="to" defaultValue={to} />
          </label>
          <button
            type="submit"
            className="h-9 rounded-lg bg-primary px-4 text-body-compact font-semibold text-on-primary hover:bg-primary-container"
          >
            Consultar
          </button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const active = preset.from === from && preset.to === to;
            return (
              <Link
                key={preset.label}
                href={href(tab, preset.from, preset.to)}
                className={`rounded-full border px-3 py-1 text-label-regular font-medium ${
                  active
                    ? "border-primary bg-primary text-on-primary"
                    : "border-outline-variant/40 text-on-surface-variant hover:bg-surface-container-low"
                }`}
              >
                {preset.label}
              </Link>
            );
          })}
        </div>
      </section>

      <nav className="flex gap-1 overflow-x-auto border-b border-outline-variant/20" aria-label="Tipo de relatório">
        {reportTabs.map((item) => (
          <Link
            key={item}
            href={href(item, from, to)}
            aria-current={item === tab ? "page" : undefined}
            className={`border-b-2 px-3 py-2 text-body-compact font-medium whitespace-nowrap ${
              item === tab
                ? "border-primary text-primary"
                : "border-transparent text-outline hover:text-on-surface"
            }`}
          >
            {reportTabLabels[item]}
          </Link>
        ))}
      </nav>

      {tab === "produtos" ? <ProductsReport actor={actor} from={from} to={to} /> : null}
      {tab === "caixa" ? <CashReport actor={actor} from={from} to={to} /> : null}
      {tab === "custos" ? <CostsReport actor={actor} from={from} to={to} /> : null}
      {tab === "por-produto" ? (
        <ProductDetailReportView
          actor={actor}
          from={from}
          to={to}
          group={group}
          productIds={selectedProductIds}
          categoryIds={selectedCategoryIds}
        />
      ) : null}
    </div>
  );
}

type ReportProps = { actor: SessionActor; from: string; to: string };

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-space-md py-8 text-center text-body-compact text-outline">{children}</p>;
}

const th = "px-space-md py-2 font-medium";
const td = "px-space-md py-3";

async function ProductsReport({ actor, from, to }: ReportProps) {
  const report = await getProductSalesReport(actor, from, to);
  const { totals } = report;
  const top = report.rows[0];

  return (
    <>
      <section className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <MetricCard label="Unidades vendidas" value={String(totals.quantity)} detail={`${totals.productCount} produtos diferentes`} />
        <MetricCard label="Receita dos produtos" value={money(totals.revenueCents)} detail="Sem taxa de entrega" />
        <MetricCard
          label="Mais vendido"
          value={top ? top.productName : "—"}
          detail={top ? `${units(top.quantity)} · ${percent(top.share)} do total` : "Nenhuma venda no período"}
        />
      </section>

      <Panel title="Ranking de produtos" description="Pedidos fechados no período">
        {report.rows.length === 0 ? (
          <Empty>Nenhum produto vendido no período.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-body-compact">
              <thead>
                <tr className="border-b border-outline-variant/20 text-label-micro tracking-wider text-outline uppercase">
                  <th className={`${th} w-12`}>#</th>
                  <th className={th}>Produto</th>
                  <th className={`${th} text-right`}>Qtd.</th>
                  <th className={`${th} hidden text-right sm:table-cell`}>Pedidos</th>
                  <th className={`${th} text-right`}>Receita</th>
                  <th className={`${th} hidden w-48 md:table-cell`}>Participação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {report.rows.map((row, index) => (
                  <tr key={row.productId}>
                    <td className={`${td} font-mono text-outline`}>{index + 1}</td>
                    <td className={td}>
                      <div className="font-medium text-on-surface">{row.productName}</div>
                      {row.categoryName ? <div className="text-label-micro text-outline">{row.categoryName}</div> : null}
                    </td>
                    <td className={`${td} text-right font-semibold`}>{row.quantity}</td>
                    <td className={`${td} hidden text-right text-outline sm:table-cell`}>{row.orderCount}</td>
                    <td className={`${td} text-right`}>{money(row.revenueCents)}</td>
                    <td className={`${td} hidden md:table-cell`}>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-container">
                          <div className="h-full rounded-full bg-primary" style={{ width: `${(row.share * 100).toFixed(1)}%` }} />
                        </div>
                        <span className="w-12 text-right text-label-micro text-outline">{percent(row.share)}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

async function CashReport({ actor, from, to }: ReportProps) {
  const report = await getCashFlowReport(actor, from, to);
  const { totals } = report;

  return (
    <>
      <section className="grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Entradas" value={money(totals.inflowCents)} detail={`${totals.salesCount + totals.otherInCount} lançamentos`} />
        <MetricCard
          label="Vendas"
          value={money(totals.salesCents)}
          detail={`${totals.salesCount} pedidos · outras entradas ${money(totals.otherInCents)}`}
        />
        <MetricCard label="Saídas" value={money(totals.outflowCents)} detail={`${totals.outflowCount} retiradas`} />
        <MetricCard label="Saldo do período" value={money(totals.balanceCents)} detail="Entradas menos saídas" />
      </section>

      <div className="grid grid-cols-1 items-start gap-space-lg xl:grid-cols-12">
        <Panel className="xl:col-span-8" title="Lançamentos" description={`${report.movements.length} no período`}>
          {report.movements.length === 0 ? (
            <Empty>Nenhuma movimentação no período.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body-compact">
                <thead>
                  <tr className="border-b border-outline-variant/20 text-label-micro tracking-wider text-outline uppercase">
                    <th className={`${th} w-32`}>Quando</th>
                    <th className={th}>Descrição</th>
                    <th className={`${th} text-right`}>Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/20">
                  {report.movements.map((movement) => {
                    const incoming = movement.type === "in";
                    return (
                      <tr key={movement.id}>
                        <td className={`${td} font-mono text-label-regular text-outline`}>
                          {movement.occurredAt.toLocaleString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: actor.timezone,
                          })}
                        </td>
                        <td className={td}>
                          <div className="font-medium text-on-surface">{movementTitle(movement)}</div>
                          <div className="text-label-micro text-outline">
                            {movement.orderId
                              ? `Venda · pedido #${movement.orderId.slice(0, 8)} · ${methodLabel(movement.paymentMethod)}`
                              : incoming
                                ? "Entrada manual"
                                : "Saída"}
                            {movement.createdBy ? ` · ${movement.createdBy}` : ""}
                          </div>
                        </td>
                        <td className={`${td} text-right font-semibold ${incoming ? "text-emerald-800" : "text-error"}`}>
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
        </Panel>

        <Panel className="xl:col-span-4" title="Por dia">
          {report.days.length === 0 ? (
            <Empty>Sem dados.</Empty>
          ) : (
            <ul className="divide-y divide-outline-variant/20">
              {report.days.map((day) => (
                <li key={day.date} className="flex items-center justify-between gap-3 px-space-md py-3 text-body-compact">
                  <span className="font-mono text-label-regular text-outline">{formatDateBR(day.date)}</span>
                  <div className="text-right">
                    <div className="font-semibold text-on-surface">{money(day.inflowCents - day.outflowCents)}</div>
                    <div className="text-label-micro text-outline">
                      <span className="text-emerald-800">+{money(day.inflowCents)}</span> ·{" "}
                      <span className="text-error">−{money(day.outflowCents)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

async function CostsReport({ actor, from, to }: ReportProps) {
  const report = await getCostReport(actor, from, to);
  const { totals } = report;

  return (
    <>
      <section className="grid grid-cols-1 gap-space-md sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Custo dos produtos vendidos" value={money(totals.costCents)} detail={units(totals.quantity - totals.missingCostQuantity)} />
        <MetricCard label="Receita dos produtos" value={money(totals.revenueCents)} detail={units(totals.quantity)} />
        <MetricCard label="Lucro bruto" value={money(totals.grossProfitCents)} detail="Receita menos custo (itens com custo)" />
        <MetricCard
          label="Margem bruta"
          value={totals.marginRate === null ? "—" : percent(totals.marginRate)}
          detail="Sobre os itens com custo"
        />
      </section>

      {totals.missingCostProducts > 0 ? (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-body-compact text-amber-900">
          <Icon name="warning" className="mt-px" />
          <span>
            {totals.missingCostProducts === 1 ? "1 produto vendido não tem" : `${totals.missingCostProducts} produtos vendidos não têm`} preço de custo
            cadastrado ({units(totals.missingCostQuantity)} fora do total).{" "}
            <Link href="/painel/produtos" className="font-medium underline">
              Cadastrar custos
            </Link>
          </span>
        </p>
      ) : null}

      <Panel title="Custo por produto" description="Quantidade vendida × preço de custo no momento da venda">
        {report.rows.length === 0 ? (
          <Empty>Nenhum produto vendido no período.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-body-compact">
              <thead>
                <tr className="border-b border-outline-variant/20 text-label-micro tracking-wider text-outline uppercase">
                  <th className={th}>Produto</th>
                  <th className={`${th} text-right`}>Qtd.</th>
                  <th className={`${th} text-right`}>Custo unit.</th>
                  <th className={`${th} text-right`}>Custo total</th>
                  <th className={`${th} hidden text-right md:table-cell`}>Receita</th>
                  <th className={`${th} hidden text-right md:table-cell`}>Lucro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {report.rows.map((row) => {
                  const costed = row.quantity - row.missingCost;
                  const costedRevenue = row.quantity > 0 ? Math.round((row.revenueCents * costed) / row.quantity) : 0;
                  return (
                    <tr key={row.productId}>
                      <td className={td}>
                        <div className="font-medium text-on-surface">{row.productName}</div>
                        {row.missingCost > 0 ? (
                          <div className="text-label-micro text-amber-800">
                            {row.missingCost === row.quantity ? "Sem preço de custo" : `${units(row.missingCost)} sem custo`}
                          </div>
                        ) : row.categoryName ? (
                          <div className="text-label-micro text-outline">{row.categoryName}</div>
                        ) : null}
                      </td>
                      <td className={`${td} text-right`}>{row.quantity}</td>
                      <td className={`${td} text-right text-outline`}>
                        {row.unitCostCents === null ? "—" : money(row.unitCostCents)}
                      </td>
                      <td className={`${td} text-right font-semibold`}>
                        {row.unitCostCents === null ? "—" : money(row.totalCostCents)}
                      </td>
                      <td className={`${td} hidden text-right md:table-cell`}>{money(row.revenueCents)}</td>
                      <td className={`${td} hidden text-right md:table-cell`}>
                        {row.unitCostCents === null ? "—" : money(costedRevenue - row.totalCostCents)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-outline-variant/30 font-semibold">
                  <td className={td}>Total</td>
                  <td className={`${td} text-right`}>{totals.quantity}</td>
                  <td className={td} />
                  <td className={`${td} text-right`}>{money(totals.costCents)}</td>
                  <td className={`${td} hidden text-right md:table-cell`}>{money(totals.revenueCents)}</td>
                  <td className={`${td} hidden text-right md:table-cell`}>{money(totals.grossProfitCents)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>
    </>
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
    const channelLabel =
      movement.channel === "catalog"
        ? "Catálogo"
        : movement.channel === "delivery"
          ? "Delivery"
          : movement.channel === "counter"
            ? "Balcão"
            : "Salão";
    const place = movement.tableName ?? movement.customerName ?? channelLabel;
    return `Venda — ${place}`;
  }
  return movement.description?.trim() || (movement.type === "in" ? "Entrada" : "Saída");
}

function methodLabel(method: string | null) {
  return method && isPaymentMethod(method) ? paymentMethodLabels[method] : "pagamento não informado";
}

async function ProductDetailReportView({
  actor,
  from,
  to,
  group,
  productIds,
  categoryIds,
}: ReportProps & { group: ReportGroup; productIds: string[]; categoryIds: string[] }) {
  const [report, allProducts, allCategories] = await Promise.all([
    group === "categoria"
      ? getCategoryDetailReport(actor, from, to, categoryIds.length > 0 ? categoryIds : undefined)
      : getProductDetailReport(actor, from, to, productIds.length > 0 ? productIds : undefined),
    listProducts(actor.establishmentId),
    listCategories(actor.establishmentId),
  ]);
  const { totals } = report;
  const groupLabel = group === "categoria" ? "categoria" : "produto";

  return (
    <>
      <Panel
        title="Filtrar"
        description={`Deixe tudo desmarcado para ver todas as ${
          group === "categoria" ? "categorias" : "produtos"
        } vendidas no período.`}
      >
        <ProductCategoryFilter
          tab="por-produto"
          from={from}
          to={to}
          group={group}
          products={allProducts.map((product) => ({
            id: product.id,
            name: product.name,
            categoryName: product.categoryName,
          }))}
          categories={allCategories.map((category) => ({ id: category.id, name: category.name }))}
          selectedProductIds={productIds}
          selectedCategoryIds={categoryIds}
        />
      </Panel>

      <section className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <MetricCard
          label="Unidades vendidas"
          value={String(totals.quantity)}
          detail={`${report.rows.length} ${group === "categoria" ? "categorias" : "produtos"}`}
        />
        <MetricCard label="Receita total" value={money(totals.revenueCents)} />
        <MetricCard label="Custo total" value={money(totals.costCents)} />
      </section>

      <Panel
        title={group === "categoria" ? "Por categoria" : "Por produto"}
        description="Pedidos fechados no período, com preço e custo unitário"
      >
        {report.rows.length === 0 ? (
          <Empty>Nenhum {groupLabel} vendido no período (ou nenhum dos selecionados foi vendido).</Empty>
        ) : group === "categoria" ? (
          <ul className="divide-y divide-outline-variant/20">
            {report.rows.map((row) => {
              if (!("productCount" in row)) return null;
              return (
                <li key={row.categoryId}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-space-md py-3">
                      <div>
                        <p className="font-medium text-on-surface">{row.categoryName}</p>
                        <p className="text-label-micro text-outline">
                          {row.productCount} {row.productCount === 1 ? "produto" : "produtos"} · {units(row.quantity)}
                          {row.missingCost > 0 ? (
                            <> · {row.missingCost === row.quantity ? "sem preço de custo" : `${units(row.missingCost)} sem custo`}</>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <div className="text-label-micro tracking-wider text-outline uppercase">Receita</div>
                          <div className="font-semibold text-on-surface">{money(row.revenueCents)}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-label-micro tracking-wider text-outline uppercase">Custo</div>
                          <div className="font-semibold text-on-surface">
                            {row.unitCostCents === null ? "—" : money(row.totalCostCents)}
                          </div>
                        </div>
                        <Icon name="expand_more" className="text-outline transition-transform group-open:rotate-180" />
                      </div>
                    </summary>
                    <div className="border-t border-outline-variant/20 px-space-md pt-2 pb-3">
                      {row.products.length === 0 ? (
                        <p className="py-2 text-body-compact text-outline">Nenhum produto vendido no período.</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-body-compact">
                            <thead>
                              <tr className="border-b border-outline-variant/20 text-label-micro tracking-wider text-outline uppercase">
                                <th className={th}>Produto</th>
                                <th className={`${th} text-right`}>Qtd.</th>
                                <th className={`${th} text-right`}>Preço unit.</th>
                                <th className={`${th} text-right`}>Custo unit.</th>
                                <th className={`${th} text-right`}>Receita</th>
                                <th className={`${th} text-right`}>Custo</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-outline-variant/20">
                              {row.products.map((product) => (
                                <tr key={product.productId}>
                                  <td className={td}>
                                    <div className="font-medium text-on-surface">{product.productName}</div>
                                    {product.missingCost > 0 ? (
                                      <div className="text-label-micro text-outline">
                                        {product.missingCost === product.quantity
                                          ? "Sem preço de custo"
                                          : `${units(product.missingCost)} sem custo`}
                                      </div>
                                    ) : null}
                                  </td>
                                  <td className={`${td} text-right font-semibold`}>{product.quantity}</td>
                                  <td className={`${td} text-right`}>{money(product.unitPriceCents)}</td>
                                  <td className={`${td} text-right text-outline`}>
                                    {product.unitCostCents === null ? "—" : money(product.unitCostCents)}
                                  </td>
                                  <td className={`${td} text-right`}>{money(product.revenueCents)}</td>
                                  <td className={`${td} text-right font-semibold`}>
                                    {product.unitCostCents === null ? "—" : money(product.totalCostCents)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-body-compact">
              <thead>
                <tr className="border-b border-outline-variant/20 text-label-micro tracking-wider text-outline uppercase">
                  <th className={th}>Produto</th>
                  <th className={`${th} text-right`}>Qtd. vendida</th>
                  <th className={`${th} text-right`}>Preço unit.</th>
                  <th className={`${th} text-right`}>Custo unit.</th>
                  <th className={`${th} text-right`}>Receita total</th>
                  <th className={`${th} text-right`}>Custo total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {report.rows.map((row) => {
                  if (!("productId" in row)) return null;
                  return (
                    <tr key={row.productId}>
                      <td className={td}>
                        <div className="font-medium text-on-surface">{row.productName}</div>
                        {row.categoryName ? <div className="text-label-micro text-outline">{row.categoryName}</div> : null}
                        {row.missingCost > 0 ? (
                          <div className="text-label-micro text-outline">
                            {row.missingCost === row.quantity ? "Sem preço de custo" : `${units(row.missingCost)} sem custo`}
                          </div>
                        ) : null}
                      </td>
                      <td className={`${td} text-right font-semibold`}>{row.quantity}</td>
                      <td className={`${td} text-right`}>{money(row.unitPriceCents)}</td>
                      <td className={`${td} text-right text-outline`}>
                        {row.unitCostCents === null ? "—" : money(row.unitCostCents)}
                      </td>
                      <td className={`${td} text-right`}>{money(row.revenueCents)}</td>
                      <td className={`${td} text-right font-semibold`}>
                        {row.unitCostCents === null ? "—" : money(row.totalCostCents)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-outline-variant/30 font-semibold">
                  <td className={td}>Total</td>
                  <td className={`${td} text-right`}>{totals.quantity}</td>
                  <td className={td} />
                  <td className={td} />
                  <td className={`${td} text-right`}>{money(totals.revenueCents)}</td>
                  <td className={`${td} text-right`}>{money(totals.costCents)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}
