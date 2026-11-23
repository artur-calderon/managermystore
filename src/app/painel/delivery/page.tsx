import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";

import { DeliverySettingsForm } from "@/components/delivery/delivery-settings-form";
import { StoreProfileForm } from "@/components/delivery/store-profile-form";
import { getDeliverySettings } from "@/modules/delivery/service";
import { getStoreProfile } from "@/modules/store-profile/service";
import { getEstablishmentForActor } from "@/modules/tenancy/service";
import { can } from "@/server/authorization";
import { requirePageActor } from "@/server/context";

export default function DeliveryPage() {
  return (
    <Suspense fallback={<p className="text-body-compact text-outline">Carregando…</p>}>
      <Delivery />
    </Suspense>
  );
}

async function Delivery() {
  await connection();
  const actor = await requirePageActor("/painel/delivery");
  if (!can(actor.role, "delivery.manage")) {
    redirect("/painel");
  }

  const [settings, establishment, profile] = await Promise.all([
    getDeliverySettings(actor.establishmentId),
    getEstablishmentForActor(actor),
    getStoreProfile(actor.establishmentId),
  ]);

  return (
    <div className="flex flex-col gap-space-xl">
      <DeliverySettingsForm
        settings={settings}
        storeHref={`/loja/${actor.slug}`}
        storeOpen={establishment.isOpen}
        suspended={establishment.status !== "active"}
      />
      <StoreProfileForm storeName={establishment.name} slug={actor.slug} profile={profile} />
    </div>
  );
}
