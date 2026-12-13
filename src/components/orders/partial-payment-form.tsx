"use client";

import { useId, useState } from "react";
import { useFormStatus } from "react-dom";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { BoundForm } from "@/components/shared/form";
import { Icon } from "@/components/ui/icon";
import {
  isPaymentMethod,
  paymentMethodIcons,
  paymentMethodLabels,
  paymentMethods,
  type PaymentMethod,
} from "@/lib/payment-methods";
import { createTablePartialPaymentAction } from "@/modules/orders/actions";
import { formatMoney } from "@/server/money";

/**
 * Registra que o cliente pagou uma parte da conta da mesa agora: lança no caixa na hora, sem
 * fechar nenhuma comanda — a mesa continua aberta e o valor é abatido do que falta quando a mesa
 * for fechada depois. O servidor garante que não dá pra registrar mais do que falta.
 */
export function PartialPaymentForm({
  tableId,
  remaining,
  onSuccess,
}: {
  tableId: string;
  /** Quanto ainda falta pagar na mesa agora (orienta o campo; o limite de verdade é do servidor). */
  remaining: number;
  onSuccess?: () => void;
}) {
  const formId = useId();
  const [amount, setAmount] = useState("");
  const [confirming, setConfirming] = useState<PaymentMethod | null>(null);

  const amountNumber = Number(amount.replace(",", "."));
  const valid = Number.isFinite(amountNumber) && amountNumber > 0 && amountNumber <= remaining + 0.004;

  return (
    <BoundForm action={createTablePartialPaymentAction} className="grid gap-2" onSuccess={onSuccess} id={formId}>
      <input type="hidden" name="tableId" value={tableId} />
      <label className="grid gap-1 text-label-regular text-outline">
        Valor recebido agora
        <input
          type="text"
          inputMode="decimal"
          name="amount"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder={formatMoney(remaining)}
          className="h-10 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-3 text-body-compact text-on-surface"
        />
      </label>
      <p className="text-label-micro text-on-surface-variant">Falta pagar na mesa: {formatMoney(remaining)}</p>

      <fieldset className="grid gap-1.5">
        <legend className="mb-1 text-label-micro font-medium text-outline">Forma de pagamento</legend>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {paymentMethods.map((method) => (
            <label
              key={method}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-2 text-label-regular font-medium text-on-surface has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary"
            >
              <input type="radio" name="paymentMethod" value={method} required className="sr-only" />
              <Icon name={paymentMethodIcons[method]} className="text-[16px]!" />
              <span className="truncate">{paymentMethodLabels[method]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <OpenConfirmButton disabled={!valid} onConfirm={(method) => setConfirming(method)} />

      {confirming ? (
        <ConfirmDialog
          formId={formId}
          title="Registrar pagamento parcial?"
          icon="payments"
          confirmLabel="Confirmar recebimento"
          onClose={() => setConfirming(null)}
        >
          <p>
            <strong className="font-semibold">{formatMoney(amountNumber)}</strong> entrará no caixa agora como{" "}
            <strong className="font-semibold">{paymentMethodLabels[confirming]}</strong>. A mesa continua aberta.
          </p>
        </ConfirmDialog>
      ) : null}
    </BoundForm>
  );
}

/** Valida o valor/forma de pagamento e abre o alerta; enquanto registra, mostra o andamento. */
function OpenConfirmButton({
  disabled,
  onConfirm,
}: {
  disabled: boolean;
  onConfirm: (method: PaymentMethod) => void;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="button"
      disabled={pending || disabled}
      onClick={(event) => {
        const form = event.currentTarget.form;
        if (!form?.reportValidity()) return;
        const method = String(new FormData(form).get("paymentMethod") ?? "");
        if (isPaymentMethod(method)) onConfirm(method);
      }}
      className="h-9 w-full rounded-lg bg-primary text-body-compact font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
    >
      {pending ? "Registrando…" : "Registrar pagamento"}
    </button>
  );
}
