"use client";

import { useState } from "react";

import { formatMoney, toCents } from "@/server/money";

/**
 * Calculadora de troco: o atendente informa quanto o cliente deu em dinheiro e já vê o troco a devolver.
 * É só um apoio visual no momento do fechamento (nada aqui é enviado para o servidor).
 */
export function CashChangeCalculator({ total }: { total: number }) {
  const [received, setReceived] = useState("");

  let receivedCents: number | null = null;
  try {
    const normalized = received.trim().replace(",", ".");
    receivedCents = normalized ? toCents(normalized) : null;
  } catch {
    receivedCents = null;
  }

  const totalCents = Math.round(total * 100);
  const changeCents = receivedCents !== null ? receivedCents - totalCents : null;

  return (
    <div className="grid gap-1.5 rounded-lg bg-surface-container-low p-3">
      <label className="grid gap-1 text-label-regular font-medium text-on-surface">
        Quanto o cliente deu em dinheiro?
        <span className="relative max-w-56">
          <span className="absolute top-2.5 left-3 text-label-micro text-outline">R$</span>
          <input
            type="text"
            inputMode="decimal"
            value={received}
            onChange={(event) => setReceived(event.target.value)}
            placeholder={formatMoney(total)}
            className="h-10 w-full rounded-lg border border-outline-variant/40 bg-surface-container-lowest pr-3 pl-9 text-body-compact text-on-surface outline-none focus:border-primary"
          />
        </span>
      </label>
      {changeCents !== null ? (
        changeCents >= 0 ? (
          <p className="text-body-compact text-on-surface-variant">
            Troco: <strong className="text-headline-sm text-primary">{formatMoney(changeCents / 100)}</strong>
          </p>
        ) : (
          <p className="text-label-regular text-error">
            Valor menor que o total ({formatMoney(total)}).
          </p>
        )
      ) : null}
    </div>
  );
}
