import { Suspense } from "react";
import { redirect } from "next/navigation";

import { Icon } from "@/components/ui/icon";
import { whatsappLink } from "@/lib/contact";
import { logoutAction } from "@/modules/tenancy/actions";
import { getMemberships, hasOnlySuspendedStores } from "@/modules/tenancy/service";
import { requireUserId } from "@/server/context";
import { isSuperadmin } from "@/server/superadmin";

export default function NoAccessPage() {
  return (
    <Suspense fallback={<p className="p-6 text-body-compact text-outline">Carregando…</p>}>
      <NoAccess />
    </Suspense>
  );
}

/** Quem entrou mas não tem loja ativa: conta sem vínculo ou loja suspensa pela plataforma. */
async function NoAccess() {
  const userId = await requireUserId();
  const [memberships, suspended, superadmin] = await Promise.all([
    getMemberships(userId),
    hasOnlySuspendedStores(userId),
    isSuperadmin(userId),
  ]);
  if (memberships.length > 0) redirect("/painel");
  if (superadmin) redirect("/admin");

  return (
    <main className="flex flex-1 items-center justify-center bg-surface px-margin-mobile py-16">
      <section className="w-full max-w-md rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-space-xl text-center shadow-sm">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary-fixed text-on-primary-fixed">
          <Icon name={suspended ? "block" : "storefront"} className="text-[24px]!" />
        </span>
        <h1 className="mt-4 text-headline-md font-semibold text-on-surface">
          {suspended ? "Acesso da loja suspenso" : "Sua conta não está ligada a uma loja"}
        </h1>
        <p className="mt-2 text-body-default text-on-surface-variant">
          {suspended
            ? "A loja em que você trabalha está com o acesso suspenso. Fale com a gente para regularizar."
            : "Peça ao responsável pela loja para adicionar você à equipe, ou fale com a gente para colocar o seu estabelecimento na plataforma."}
        </p>
        <div className="mt-6 grid gap-2">
          <a
            href={whatsappLink(
              suspended
                ? "Olá! O acesso da minha loja no Manager My Store está suspenso."
                : "Olá! Quero colocar meu estabelecimento no Manager My Store.",
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1f9d55] text-body-medium font-semibold text-white hover:bg-[#188a49]"
          >
            <Icon name="chat" />
            Falar no WhatsApp
          </a>
          <form action={logoutAction}>
            <button
              type="submit"
              className="h-11 w-full rounded-xl border border-outline-variant/40 text-body-medium font-medium text-on-surface hover:bg-surface-container-low"
            >
              Sair da conta
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
