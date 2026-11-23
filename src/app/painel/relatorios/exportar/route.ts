import type { NextRequest } from "next/server";

import { isPaymentMethod, paymentMethodLabels } from "@/lib/payment-methods";
import { parseReportParams, reportTabLabels } from "@/modules/reports/period";
import { getCashFlowReport, getCostReport, getProductSalesReport } from "@/modules/reports/service";
import { can } from "@/server/authorization";
import { resolveActor } from "@/server/context";
import { fromCents } from "@/server/money";

const noStore = { "Cache-Control": "no-store" };

/** Exporta o relatório da aba atual em CSV (separador ";" e vírgula decimal, como o Excel em português espera). */
export async function GET(request: NextRequest) {
  const { actor } = await resolveActor();
  if (!actor) {
    return Response.json({ error: "unauthenticated" }, { status: 401, headers: noStore });
  }
  if (!can(actor.role, "reports.view")) {
    return Response.json({ error: "forbidden" }, { status: 403, headers: noStore });
  }

  const search = request.nextUrl.searchParams;
  const { tab, from, to } = parseReportParams(
    { tab: search.get("tab") ?? undefined, from: search.get("from") ?? undefined, to: search.get("to") ?? undefined },
    actor.timezone,
  );

  let rows: (string | number)[][];
  if (tab === "produtos") {
    const report = await getProductSalesReport(actor, from, to);
    rows = [
      ["Posição", "Produto", "Categoria", "Quantidade", "Pedidos", "Receita", "Participação (%)"],
      ...report.rows.map((row, index) => [
        index + 1,
        row.productName,
        row.categoryName ?? "",
        row.quantity,
        row.orderCount,
        money(row.revenueCents),
        decimal(row.share * 100, 1),
      ]),
      ["", "Total", "", report.totals.quantity, "", money(report.totals.revenueCents), ""],
    ];
  } else if (tab === "custos") {
    const report = await getCostReport(actor, from, to);
    rows = [
      ["Produto", "Categoria", "Quantidade", "Sem custo", "Custo unitário", "Custo total", "Receita"],
      ...report.rows.map((row) => [
        row.productName,
        row.categoryName ?? "",
        row.quantity,
        row.missingCost,
        row.unitCostCents === null ? "" : money(row.unitCostCents),
        row.unitCostCents === null ? "" : money(row.totalCostCents),
        money(row.revenueCents),
      ]),
      [
        "Total",
        "",
        report.totals.quantity,
        report.totals.missingCostQuantity,
        "",
        money(report.totals.costCents),
        money(report.totals.revenueCents),
      ],
    ];
  } else {
    const report = await getCashFlowReport(actor, from, to);
    const when = new Intl.DateTimeFormat("pt-BR", {
      timeZone: actor.timezone,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    rows = [
      ["Data", "Tipo", "Descrição", "Pedido", "Pagamento", "Responsável", "Valor"],
      ...report.movements.map((movement) => [
        when.format(movement.occurredAt),
        movement.type === "in" ? (movement.orderId ? "Venda" : "Entrada") : "Saída",
        movement.description ?? "",
        movement.orderId ? movement.orderId.slice(0, 8) : "",
        movement.paymentMethod && isPaymentMethod(movement.paymentMethod) ? paymentMethodLabels[movement.paymentMethod] : "",
        movement.createdBy ?? "",
        (movement.type === "in" ? "" : "-") + movement.amount.replace(".", ","),
      ]),
      ["", "Entradas", "", "", "", "", money(report.totals.inflowCents)],
      ["", "Saídas", "", "", "", "", money(-report.totals.outflowCents)],
      ["", "Saldo", "", "", "", "", money(report.totals.balanceCents)],
    ];
  }

  const csv = "﻿" + rows.map((row) => row.map(cell).join(";")).join("\r\n") + "\r\n";
  const name = `relatorio-${slugify(reportTabLabels[tab])}-${from}${from === to ? "" : `_${to}`}.csv`;

  return new Response(csv, {
    headers: {
      ...noStore,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}

function money(cents: number) {
  return fromCents(cents).replace(".", ",");
}

function decimal(value: number, digits: number) {
  return value.toFixed(digits).replace(".", ",");
}

function cell(value: string | number) {
  const text = String(value);
  // Evita que o Excel interprete o conteúdo como fórmula.
  const safe = /^[=+\-@\t\r]/.test(text) && !/^-\d/.test(text) ? `'${text}` : text;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function slugify(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
