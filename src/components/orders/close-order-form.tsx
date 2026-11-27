"use client";

import { useId, useState } from "react";
import { useFormStatus } from "react-dom";

import { CashChangeCalculator } from "@/components/orders/cash-change-calculator";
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
import { closeOrderAction } from "@/modules/orders/actions";
import { formatMoney } from "@/server/money";

/**
 * Fechar a conta: escolhe a forma de pagamento, confirma num alerta e lança o total como entrada no caixa.
 * No delivery a forma informada pelo cliente já vem marcada.
 */
export function CloseOrderForm({
  orderId,
  total,
  place,
  defaultMethod,
  label = "Fechar conta",
  onSuccess,
}: {
  orderId: string;
  total: string | number;
  /** Mesa ou cliente, para o alerta de confirmação (ex.: "Mesa 7"). */
  place?: string;
  defaultMethod?: string | null;
  label?: string;
  onSuccess?: () => void;
}) {
  const initial = defaultMethod && isPaymentMethod(defaultMethod) ? defaultMethod : undefined;
  const formId = useId();
  const [confirming, setConfirming] = useState<PaymentMethod | null>(null);

  return (
    <BoundForm action={closeOrderAction} className="grid gap-2" onSuccess={onSuccess} id={formId}>
      <input type="hidden" name="orderId" value={orderId} />
      <fieldset className="grid gap-1.5">
        <legend className="mb-1 text-label-micro font-medium text-outline">Forma de pagamento</legend>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {paymentMethods.map((method) => (
            <label
              key={method}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-2 text-label-regular font-medium text-on-surface has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary"
            >
              <input
                type="radio"
                name="paymentMethod"
                value={method}
                defaultChecked={method === initial}
                required
                className="sr-only"
              />
              <Icon name={paymentMethodIcons[method]} className="text-[16px]!" />
              <span className="truncate">{paymentMethodLabels[method]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <OpenConfirmButton
        label={`${label} · ${formatMoney(total)}`}
        onConfirm={(method) => setConfirming(method)}
      />

      {confirming ? (
        <ConfirmDialog
          formId={formId}
          title="Fechar a conta?"
          icon="point_of_sale"
          confirmLabel="Confirmar fechamento"
          warning="Depois de fechada, a conta não pode ser reaberta nem alterada."
          onClose={() => setConfirming(null)}
        >
          <p>
            {place ? (
              <>
                A conta de <strong className="font-semibold">{place}</strong> será fechada
              </>
            ) : (
              "A conta será fechada"
            )}{" "}
            e <strong className="font-semibold">{formatMoney(total)}</strong> entrará no caixa como{" "}
            <strong className="font-semibold">{paymentMethodLabels[confirming]}</strong>.
          </p>
          {confirming === "cash" ? <CashChangeCalculator total={Number(total)} /> : null}
        </ConfirmDialog>
      ) : null}
    </BoundForm>
  );
}

/** Valida a forma de pagamento e abre o alerta; enquanto a conta fecha, mostra o andamento. */
function OpenConfirmButton({ label, onConfirm }: { label: string; onConfirm: (method: PaymentMethod) => void }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={(event) => {
        const form = event.currentTarget.form;
        if (!form?.reportValidity()) return;
        const method = String(new FormData(form).get("paymentMethod") ?? "");
        if (isPaymentMethod(method)) onConfirm(method);
      }}
      className="h-9 w-full rounded-lg bg-primary text-body-compact font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
    >
      {pending ? "Fechando…" : label}
    </button>
  );
}
