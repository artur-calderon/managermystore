"use client";

import { useId, useMemo, useState } from "react";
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
import { payTableItemsAction } from "@/modules/orders/actions";
import { formatMoney, toCents } from "@/server/money";

export type PaymentGroup = {
  key: string;
  title: string;
  detail: string;
  remainingQuantity: number;
  remainingAmount: string;
};

/**
 * Pagamento parcial por item: o garçom escolhe, grupo por grupo (mesmo produto/variação/opções),
 * quantas unidades a pessoa está pagando agora. O que não for marcado continua em aberto na mesa,
 * pra outra pessoa pagar depois (ou entrar no fechamento final).
 */
export function PartialItemPaymentForm({
  tableId,
  groups,
  onSuccess,
}: {
  tableId: string;
  groups: PaymentGroup[];
  onSuccess?: () => void;
}) {
  const formId = useId();
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [confirming, setConfirming] = useState<PaymentMethod | null>(null);

  const totalCents = useMemo(
    () =>
      groups.reduce((sum, group) => {
        const quantity = selected[group.key] ?? 0;
        if (quantity <= 0 || group.remainingQuantity <= 0) return sum;
        const unitCents = toCents(group.remainingAmount) / group.remainingQuantity;
        return sum + Math.round(unitCents * quantity);
      }, 0),
    [groups, selected],
  );

  const selections = Object.entries(selected)
    .map(([key, quantity]) => ({ key, quantity }))
    .filter((selection) => selection.quantity > 0);

  if (groups.length === 0) {
    return <p className="text-body-compact text-outline">Não há itens em aberto nesta mesa.</p>;
  }

  return (
    <BoundForm
      action={payTableItemsAction}
      className="grid gap-3"
      onSuccess={() => {
        setSelected({});
        onSuccess?.();
      }}
      id={formId}
    >
      <input type="hidden" name="tableId" value={tableId} />
      <input type="hidden" name="selections" value={JSON.stringify(selections)} />

      <ul className="grid gap-2">
        {groups.map((group) => {
          const quantity = selected[group.key] ?? 0;
          return (
            <li
              key={group.key}
              className="flex items-center justify-between gap-2 rounded-lg bg-surface-container-low p-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-body-medium font-medium text-on-surface">{group.title}</p>
                {group.detail ? (
                  <p className="truncate text-label-regular text-on-surface-variant">{group.detail}</p>
                ) : null}
                <p className="text-label-micro text-outline">{group.remainingQuantity} em aberto</p>
              </div>
              <div className="flex shrink-0 items-center rounded-lg bg-surface-container-lowest p-1">
                <button
                  type="button"
                  onClick={() => setSelected((prev) => ({ ...prev, [group.key]: Math.max(0, quantity - 1) }))}
                  disabled={quantity <= 0}
                  aria-label="Diminuir quantidade"
                  className="flex size-8 items-center justify-center rounded-md text-on-surface disabled:opacity-40"
                >
                  <Icon name="remove" className="text-[16px]" />
                </button>
                <span className="w-7 text-center text-body-medium font-semibold text-on-surface" aria-live="polite">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelected((prev) => ({
                      ...prev,
                      [group.key]: Math.min(group.remainingQuantity, quantity + 1),
                    }))
                  }
                  disabled={quantity >= group.remainingQuantity}
                  aria-label="Aumentar quantidade"
                  className="flex size-8 items-center justify-center rounded-md bg-primary text-on-primary disabled:opacity-40"
                >
                  <Icon name="add" className="text-[16px]" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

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

      <OpenConfirmButton
        disabled={selections.length === 0}
        label={`Receber · ${formatMoney(totalCents / 100)}`}
        onConfirm={(method) => setConfirming(method)}
      />

      {confirming ? (
        <ConfirmDialog
          formId={formId}
          title="Confirmar pagamento parcial?"
          icon="payments"
          confirmLabel="Confirmar recebimento"
          onClose={() => setConfirming(null)}
        >
          <p>
            <strong className="font-semibold">{formatMoney(totalCents / 100)}</strong> entrará no caixa como{" "}
            <strong className="font-semibold">{paymentMethodLabels[confirming]}</strong>. Os itens marcados saem da
            lista do que ainda falta pagar nesta mesa.
          </p>
        </ConfirmDialog>
      ) : null}
    </BoundForm>
  );
}

function OpenConfirmButton({
  label,
  disabled,
  onConfirm,
}: {
  label: string;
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
      {pending ? "Recebendo…" : label}
    </button>
  );
}
