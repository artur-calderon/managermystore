"use client";

import { useId, useState } from "react";
import { useFormStatus } from "react-dom";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { BoundForm } from "@/components/shared/form";
import type { ActionState } from "@/server/action";

/** Botão que envia uma ação só depois de confirmada num alerta. */
export function ConfirmActionForm({
  action,
  fields,
  label,
  pendingLabel,
  className,
  title,
  icon,
  message,
  warning,
  confirmLabel,
  tone = "primary",
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  label: string;
  pendingLabel: string;
  className: string;
  title: string;
  icon: string;
  message: React.ReactNode;
  warning?: string;
  confirmLabel: string;
  tone?: "primary" | "danger";
}) {
  const formId = useId();
  const [confirming, setConfirming] = useState(false);

  return (
    <BoundForm action={action} id={formId} className="grid gap-1">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <OpenButton label={label} pendingLabel={pendingLabel} className={className} onOpen={() => setConfirming(true)} />
      {confirming ? (
        <ConfirmDialog
          formId={formId}
          title={title}
          icon={icon}
          confirmLabel={confirmLabel}
          tone={tone}
          warning={warning}
          onClose={() => setConfirming(false)}
        >
          {message}
        </ConfirmDialog>
      ) : null}
    </BoundForm>
  );
}

function OpenButton({
  label,
  pendingLabel,
  className,
  onOpen,
}: {
  label: string;
  pendingLabel: string;
  className: string;
  onOpen: () => void;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="button" disabled={pending} onClick={onOpen} className={`${className} disabled:opacity-60`}>
      {pending ? pendingLabel : label}
    </button>
  );
}
