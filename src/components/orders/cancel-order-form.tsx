"use client";

import { useId, useState } from "react";
import { useFormStatus } from "react-dom";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { BoundForm } from "@/components/shared/form";
import { Icon } from "@/components/ui/icon";
import { cancelOrderAction } from "@/modules/orders/actions";
import { formatMoney } from "@/server/money";

/** Cancelar a comanda/pedido, sempre com alerta de confirmação. */
export function CancelOrderForm({
  orderId,
  total,
  place,
  label = "Cancelar comanda",
  className = "h-9 w-full rounded-lg border border-outline-variant/40 bg-surface-container-lowest text-body-compact font-medium text-error",
  icon,
  onSuccess,
}: {
  orderId: string;
  total: string | number;
  place?: string;
  label?: string;
  className?: string;
  icon?: string;
  onSuccess?: () => void;
}) {
  const formId = useId();
  const [confirming, setConfirming] = useState(false);

  return (
    <BoundForm action={cancelOrderAction} id={formId} onSuccess={onSuccess}>
      <input type="hidden" name="orderId" value={orderId} />
      <OpenButton label={label} className={className} icon={icon} onOpen={() => setConfirming(true)} />
      {confirming ? (
        <ConfirmDialog
          formId={formId}
          title="Cancelar a comanda?"
          icon="cancel"
          confirmLabel="Sim, cancelar"
          tone="danger"
          warning="Os itens voltam para o estoque e nada é lançado no caixa. O cancelamento não pode ser desfeito."
          onClose={() => setConfirming(false)}
        >
          {place ? (
            <>
              A comanda de <strong className="font-semibold">{place}</strong>
            </>
          ) : (
            "A comanda"
          )}{" "}
          de <strong className="font-semibold">{formatMoney(total)}</strong> será cancelada.
        </ConfirmDialog>
      ) : null}
    </BoundForm>
  );
}

function OpenButton({
  label,
  className,
  icon,
  onOpen,
}: {
  label: string;
  className: string;
  icon?: string;
  onOpen: () => void;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="button" disabled={pending} onClick={onOpen} className={`${className} disabled:opacity-60`}>
      {icon ? <Icon name={icon} /> : null}
      {pending ? "Cancelando…" : label}
    </button>
  );
}
