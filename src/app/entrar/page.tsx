import type { Metadata } from "next";
import Link from "next/link";

import { BoundForm, SubmitButton } from "@/components/shared/form";
import { Icon } from "@/components/ui/icon";
import { whatsappLink } from "@/lib/contact";
import { loginAction } from "@/modules/tenancy/actions";

export const metadata: Metadata = {
  title: "Entrar · Manager My Store",
};

const inputClassName =
  "h-11 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-3 text-body-default text-on-surface outline-none placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/15";

export default function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-margin-mobile md:px-margin">
        <Link href="/" className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-on-primary">
            <Icon name="storefront" />
          </span>
          <span className="text-headline-sm font-semibold tracking-tight text-on-surface">Manager My Store</span>
        </Link>
        <Link
          href="/"
          className="inline-flex h-9 items-center gap-1 rounded-lg px-3 text-body-compact font-medium text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface"
        >
          <Icon name="arrow_back" />
          Voltar
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-margin-mobile py-10">
        <section className="w-full max-w-md">
          <div className="rounded-3xl border border-outline-variant/30 bg-surface-container-lowest p-6 shadow-xl shadow-primary/5 sm:p-8">
            <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-on-surface">Entrar na plataforma</h1>
            <p className="mt-1.5 text-body-default text-on-surface-variant">
              Use o e-mail e a senha que a sua loja cadastrou para você.
            </p>

            <BoundForm action={loginAction} className="mt-6 grid gap-4">
              <label className="grid gap-1.5 text-body-compact font-medium text-on-surface">
                E-mail
                <input
                  className={inputClassName}
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="voce@exemplo.com"
                  required
                />
              </label>
              <label className="grid gap-1.5 text-body-compact font-medium text-on-surface">
                Senha
                <input
                  className={inputClassName}
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                />
              </label>
              <SubmitButton
                pendingLabel="Entrando…"
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-primary text-body-medium font-semibold text-on-primary hover:bg-primary-container"
              >
                Entrar
              </SubmitButton>
            </BoundForm>
          </div>

          <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest/60 p-4 text-center sm:flex-row sm:justify-between sm:text-left">
            <p className="text-body-compact text-on-surface-variant">Ainda não usa o Manager My Store?</p>
            <a
              href={whatsappLink()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1f9d55] px-3 text-body-compact font-semibold text-white hover:bg-[#188a49]"
            >
              <Icon name="chat" />
              Falar no WhatsApp
            </a>
          </div>
        </section>
      </main>
    </div>
  );
}

