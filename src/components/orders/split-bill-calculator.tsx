"use client";

import { useState } from "react";

import { formatMoney } from "@/server/money";

/**
 * Calculadora simples: divide o total (ou o que falta pagar) por N pessoas. Não registra nada —
 * é só pra saber quanto cobrar de cada um. O arredondamento de centavos vai para a última pessoa.
 */
export function SplitBillCalculator({ total }: { total: number }) {
  const [people, setPeople] = useState("2");
  const count = Math.max(1, Math.floor(Number(people) || 0));
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainderCents = totalCents - baseCents * count;

  return (
    <div className="grid gap-2">
      <label className="grid gap-1 text-label-regular text-outline">
        Dividir entre quantas pessoas
        <input
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          value={people}
          onChange={(event) => setPeople(event.target.value)}
          className="h-10 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-3 text-body-compact text-on-surface"
        />
      </label>
      <div className="rounded-lg bg-surface-container-low p-3">
        <p className="text-label-micro text-on-surface-variant uppercase">
          {count} pessoa{count > 1 ? "s" : ""} · total {formatMoney(total)}
        </p>
        <p className="mt-0.5 text-display-lg-mobile font-bold text-primary">
          {formatMoney(baseCents / 100)}
          <span className="text-label-regular font-normal text-on-surface-variant"> por pessoa</span>
        </p>
        {remainderCents > 0 ? (
          <p className="mt-1 text-label-micro text-on-surface-variant">
            Não divide exato: 1 pessoa paga {formatMoney((baseCents + remainderCents) / 100)} em vez de{" "}
            {formatMoney(baseCents / 100)}.
          </p>
        ) : null}
      </div>
    </div>
  );
}
