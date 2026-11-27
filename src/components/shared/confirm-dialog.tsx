"use client";

import { createPortal } from "react-dom";

import { FormModal } from "@/components/shared/form-modal";
import { Icon } from "@/components/ui/icon";

/**
 * Alerta de confirmação que envia um formulário pelo id (o alerta fica num portal, fora do <form>).
 * Ao confirmar, o alerta fecha; o andamento e um eventual erro aparecem no próprio formulário.
 */
export function ConfirmDialog({
  formId,
  title,
  icon,
  confirmLabel,
  tone = "primary",
  warning,
  onClose,
  children,
}: {
  formId: string;
  title: string;
  icon: string;
  confirmLabel: string;
  tone?: "primary" | "danger";
  warning?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return createPortal(
    <FormModal title={title} icon={icon} onClose={onClose}>
      <div className="grid gap-4">
        <div className="text-body-default text-on-surface">{children}</div>
        {warning ? (
          <p className="flex items-start gap-2 rounded-lg bg-surface-container-low px-3 py-2 text-body-compact text-on-surface-variant">
            <Icon name="info" className="mt-px" />
            {warning}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-outline-variant/40 text-body-compact font-medium text-on-surface hover:bg-surface-container-low"
          >
            Voltar
          </button>
          <button
            type="submit"
            form={formId}
            // Deixa o envio começar antes de desmontar o alerta.
            onClick={() => setTimeout(onClose)}
            className={`h-10 rounded-lg text-body-compact font-semibold ${
              tone === "danger"
                ? "bg-error text-on-error hover:opacity-90"
                : "bg-primary text-on-primary hover:bg-primary-container"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </FormModal>,
    document.body,
  );
}
