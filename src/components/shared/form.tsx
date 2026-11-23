"use client";

import { Fragment, useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

import type { ActionState } from "@/server/action";

type SubmitState = (NonNullable<ActionState> & { submissions: number }) | null;

export function BoundForm({
  action,
  children,
  className = "grid gap-3",
  onSuccess,
  id,
  keepValues = false,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  /** Chamado a cada envio concluído com sucesso (ex.: fechar um modal). */
  onSuccess?: () => void;
  /** Permite enviar o formulário por um botão fora dele (ex.: num alerta de confirmação). */
  id?: string;
  /**
   * Para formulários de configuração com campos controlados (checkbox, toggles): o React reseta o
   * formulário depois de cada envio, e o reset devolve checkboxes ao estado do carregamento da página,
   * divergindo do estado do componente. Com esta opção os campos são recriados a partir do estado.
   */
  keepValues?: boolean;
}) {
  const [state, formAction] = useActionState(
    async (previous: SubmitState, formData: FormData): Promise<SubmitState> => ({
      ...(await action(previous, formData)),
      submissions: (previous?.submissions ?? 0) + 1,
    }),
    null,
  );
  const onSuccessRef = useRef(onSuccess);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  });

  useEffect(() => {
    if (state?.success) onSuccessRef.current?.();
  }, [state]);

  return (
    <form id={id} action={formAction} className={className}>
      <Fragment key={keepValues ? (state?.submissions ?? 0) : 0}>{children}</Fragment>
      {state?.error ? <p className="text-body-compact text-error" role="alert">{state.error}</p> : null}
      {state?.success ? <p className="text-body-compact text-emerald-800">{state.success}</p> : null}
    </form>
  );
}

export function SubmitButton({
  children,
  pendingLabel,
  className = "inline-flex h-8 w-fit items-center rounded bg-primary px-3 text-body-medium font-medium text-on-primary",
}: {
  children: React.ReactNode;
  /** Texto enquanto envia, de acordo com a ação (ex.: "Entrando…", "Registrando…"). */
  pendingLabel: string;
  /** Substitui o visual padrão do botão. */
  className?: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className={`${className} disabled:opacity-60`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export const fieldClassName =
  "h-8 w-full rounded border border-outline-variant/40 bg-surface-container-low px-2 text-body-compact text-on-surface outline-none focus:border-primary";
