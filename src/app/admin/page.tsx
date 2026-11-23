import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";

import { ConfirmActionForm } from "@/components/shared/confirm-action-form";
import { BoundForm, SubmitButton, fieldClassName } from "@/components/shared/form";
import { Icon } from "@/components/ui/icon";
import { MetricCard } from "@/components/ui/metric-card";
import { createStoreAction, setStoreStatusAction } from "@/modules/platform/actions";
import { listPlatformStores } from "@/modules/platform/service";
import { logoutAction } from "@/modules/tenancy/actions";
import { getMemberships } from "@/modules/tenancy/service";
import { requireSuperadmin } from "@/server/context";

export default function AdminPage() {
  return (
    <Suspense fallback={<p className="p-6 text-body-compact text-outline">Carregando…</p>}>
      <Admin />
    </Suspense>
  );
}

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

async function Admin() {
  await connection();
  const admin = await requireSuperadmin();
  const [stores, memberships] = await Promise.all([listPlatformStores(admin.userId), getMemberships(admin.userId)]);
  const active = stores.filter((store) => store.status === "active").length;

  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-outline-variant/20 bg-surface-container-lowest">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-margin-mobile md:px-margin">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-on-primary">
              <Icon name="storefront" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-label-micro tracking-wider text-outline uppercase">Manager My Store</p>
              <p className="truncate text-headline-sm font-semibold text-on-surface">Plataforma</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {memberships.length > 0 ? (
              <Link
                href="/painel"
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-outline-variant/40 px-3 text-body-compact font-medium text-on-surface hover:bg-surface-container-low"
              >
                <Icon name="arrow_back" />
                Meu painel
              </Link>
            ) : null}
            <span className="hidden text-label-regular text-outline sm:inline">{admin.userName}</span>
            <form action={logoutAction}>
              <button
                type="submit"
                aria-label="Sair"
                title="Sair"
                className="flex size-9 items-center justify-center rounded-full bg-primary text-on-primary"
              >
                <Icon name="logout" />
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-space-lg px-margin-mobile py-space-xl md:px-margin">
        <div>
          <h1 className="text-headline-md font-semibold tracking-tight text-on-surface">Lojas</h1>
          <p className="text-body-compact text-outline">
            Só você cria lojas. Suspender bloqueia o painel da equipe e os pedidos pelo cardápio digital.
          </p>
        </div>

        <section className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
          <MetricCard label="Lojas" value={String(stores.length)} />
          <MetricCard label="Ativas" value={String(active)} />
          <MetricCard label="Suspensas" value={String(stores.length - active)} />
        </section>

        <div className="grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12">
          <section className="overflow-hidden rounded-xl border border-outline-variant/30 bg-surface-container-lowest lg:col-span-8">
            {stores.length === 0 ? (
              <p className="px-space-md py-10 text-center text-body-compact text-outline">Nenhuma loja cadastrada.</p>
            ) : (
              <ul className="divide-y divide-outline-variant/20">
                {stores.map((store) => {
                  const suspended = store.status !== "active";
                  return (
                    <li key={store.id} className="flex flex-col gap-3 p-space-md sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-body-medium font-semibold text-on-surface">{store.name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-label-micro font-semibold ${
                              suspended ? "bg-error-container text-on-error-container" : "bg-emerald-50 text-emerald-800"
                            }`}
                          >
                            {suspended ? "Suspensa" : "Ativa"}
                          </span>
                        </div>
                        <p className="truncate text-label-regular text-on-surface-variant">
                          {store.ownerName ?? "Sem proprietário"}
                          {store.ownerEmail ? ` · ${store.ownerEmail}` : ""}
                        </p>
                        <p className="text-label-micro text-outline">
                          Criada em {dateFormat.format(store.createdAt)} · {store.memberCount}{" "}
                          {store.memberCount === 1 ? "pessoa" : "pessoas"} na equipe ·{" "}
                          {store.lastOrderAt ? `último pedido ${dateFormat.format(store.lastOrderAt)}` : "nenhum pedido"} ·{" "}
                          <Link href={`/loja/${store.slug}`} target="_blank" className="text-primary hover:underline">
                            /loja/{store.slug}
                          </Link>
                        </p>
                      </div>
                      <div className="shrink-0 sm:w-32">
                        <ConfirmActionForm
                          action={setStoreStatusAction}
                          fields={{ establishmentId: store.id, status: suspended ? "active" : "suspended" }}
                          label={suspended ? "Reativar" : "Suspender"}
                          pendingLabel={suspended ? "Reativando…" : "Suspendendo…"}
                          className={`h-9 w-full rounded-lg border text-body-compact font-medium ${
                            suspended
                              ? "border-primary bg-primary text-on-primary hover:bg-primary-container"
                              : "border-outline-variant/40 text-error hover:bg-error-container/40"
                          }`}
                          title={suspended ? "Reativar a loja?" : "Suspender a loja?"}
                          icon={suspended ? "play_circle" : "block"}
                          tone={suspended ? "primary" : "danger"}
                          confirmLabel={suspended ? "Sim, reativar" : "Sim, suspender"}
                          message={
                            suspended ? (
                              <>
                                <strong className="font-semibold">{store.name}</strong> volta a ter acesso ao painel e a
                                receber pedidos.
                              </>
                            ) : (
                              <>
                                A equipe de <strong className="font-semibold">{store.name}</strong> perde o acesso ao painel
                                na hora e o cardápio digital para de aceitar pedidos.
                              </>
                            )
                          }
                          warning={suspended ? undefined : "Os dados da loja são mantidos; dá para reativar depois."}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-space-md lg:col-span-4">
            <h2 className="text-headline-sm font-semibold text-on-surface">Nova loja</h2>
            <p className="mb-3 text-body-compact text-outline">
              O proprietário entra com o e-mail e a senha inicial e depois cadastra a própria equipe.
            </p>
            <BoundForm action={createStoreAction}>
              <label className="grid gap-1 text-label-regular font-medium text-on-surface-variant">
                Nome da loja
                <input className={fieldClassName} name="establishmentName" required minLength={3} />
              </label>
              <label className="grid gap-1 text-label-regular font-medium text-on-surface-variant">
                Nome do proprietário
                <input className={fieldClassName} name="ownerName" required minLength={2} />
              </label>
              <label className="grid gap-1 text-label-regular font-medium text-on-surface-variant">
                E-mail do proprietário
                <input className={fieldClassName} name="ownerEmail" type="email" required />
              </label>
              <label className="grid gap-1 text-label-regular font-medium text-on-surface-variant">
                Senha inicial
                <input className={fieldClassName} name="ownerPassword" type="text" minLength={8} autoComplete="off" />
                <span className="text-label-micro font-normal text-outline">
                  Mínimo de 8 caracteres. Deixe em branco se o e-mail já tem conta na plataforma.
                </span>
              </label>
              <SubmitButton pendingLabel="Criando loja…">Criar loja</SubmitButton>
            </BoundForm>
          </section>
        </div>
      </main>
    </div>
  );
}
