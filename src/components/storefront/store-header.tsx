"use client";

import { useState } from "react";

import { FormModal } from "@/components/shared/form-modal";
import { Icon } from "@/components/ui/icon";
import { paymentMethodLabels, type PaymentMethod } from "@/lib/payment-methods";
import {
  formatDeliveryTime,
  instagramUrl,
  mapsUrl,
  storeImageUrl,
  weekdayNames,
  whatsappUrl,
  type PublicStoreProfile,
} from "@/lib/store-profile";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export type HeaderDelivery = {
  enabled: boolean;
  fee: number;
  freeDeliveryFrom: number | null;
  paymentMethods: PaymentMethod[];
};

/** Capa, foto de perfil, nome, status, endereço e prazo da loja, com o botão "Informação". */
export function StoreHeader({
  store,
  profile,
  delivery,
  actions,
}: {
  store: { name: string; slug: string; acceptingOrders: boolean };
  profile: PublicStoreProfile;
  delivery: HeaderDelivery;
  /** Botões da conta do cliente, mostrados no canto da capa. */
  actions?: React.ReactNode;
}) {
  const [infoOpen, setInfoOpen] = useState(false);
  const cover = storeImageUrl(store.slug, "cover", profile.images.cover);
  const logo = storeImageUrl(store.slug, "logo", profile.images.logo);
  const deliveryTime = delivery.enabled ? formatDeliveryTime(profile.deliveryTimeMin, profile.deliveryTimeMax) : null;

  return (
    <header className="bg-surface-container-lowest shadow-[0_1px_8px_rgba(0,0,0,0.04)]">
      <div className="mx-auto max-w-6xl md:px-margin md:pt-4">
        <div className="relative h-36 overflow-hidden bg-gradient-to-br from-primary-container to-primary sm:h-48 md:h-56 md:rounded-2xl">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element -- imagem servida pela própria loja, já otimizada no envio
            <img src={cover} alt="" className="size-full object-cover" />
          ) : null}
          {actions ? (
            <div className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] right-3 flex items-center gap-1 md:top-3">
              {actions}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-3 px-margin-mobile pb-4 md:flex-row md:items-start md:gap-5 md:px-4">
          <div className="relative z-10 -mt-12 flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-surface-container-lowest p-1 shadow-md md:-mt-14 md:size-32">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- imagem servida pela própria loja, já otimizada no envio
              <img src={logo} alt={`Logo de ${store.name}`} className="size-full rounded-xl object-cover" />
            ) : (
              <span className="flex size-full items-center justify-center rounded-xl bg-primary-container text-headline-lg font-bold text-on-primary-container">
                {initials(store.name)}
              </span>
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:pt-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-headline-md font-bold text-on-surface">{store.name}</h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-label-regular font-medium ${
                  store.acceptingOrders
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                <span
                  className={`size-2 rounded-full ring-2 ${
                    store.acceptingOrders ? "animate-pulse bg-emerald-600 ring-emerald-200" : "bg-red-600 ring-red-200"
                  }`}
                />
                {store.acceptingOrders ? "Aberto" : "Fechado"}
              </span>
            </div>
            {profile.address ? (
              <p className="flex items-start gap-1.5 text-body-compact text-on-surface-variant">
                <Icon name="location_on" className="mt-0.5 text-[16px]" />
                <span className="min-w-0">{profile.address}</span>
              </p>
            ) : null}
            {deliveryTime ? (
              <p className="flex items-center gap-1.5 text-body-compact text-on-surface-variant">
                <Icon name="schedule" className="text-[16px]" />
                Entrega <strong className="font-semibold text-on-surface">{deliveryTime}</strong>
              </p>
            ) : null}
            <DeliverySummary delivery={delivery} />
          </div>

          <div className="flex shrink-0 items-center gap-2 md:flex-col md:items-end md:pt-3">
            {profile.whatsapp || profile.instagram ? (
              <div className="flex items-center gap-2">
                {profile.whatsapp ? (
                  <SocialLink href={whatsappUrl(profile.whatsapp)} label="WhatsApp">
                    <WhatsappIcon />
                  </SocialLink>
                ) : null}
                {profile.instagram ? (
                  <SocialLink href={instagramUrl(profile.instagram)} label="Instagram">
                    <InstagramIcon />
                  </SocialLink>
                ) : null}
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-outline-variant/60 px-4 text-body-compact font-medium text-on-surface hover:bg-surface-container md:min-w-40 md:justify-center"
            >
              <Icon name="info" className="text-[18px]" />
              Informação
            </button>
          </div>
        </div>
      </div>

      {infoOpen ? (
        <StoreInfoModal
          name={store.name}
          profile={profile}
          delivery={delivery}
          onClose={() => setInfoOpen(false)}
        />
      ) : null}
    </header>
  );
}

function DeliverySummary({ delivery }: { delivery: HeaderDelivery }) {
  // Sem delivery, o aviso abaixo do cabeçalho já explica que o cardápio é só para consulta.
  if (!delivery.enabled) return null;
  return (
    <p className="flex flex-wrap items-center gap-1.5 text-body-compact text-on-surface-variant">
      <Icon name="two_wheeler" className="text-[16px]" />
      {delivery.fee > 0 ? `Taxa ${money.format(delivery.fee)}` : "Entrega grátis"}
      {delivery.fee > 0 && delivery.freeDeliveryFrom !== null ? (
        <span className="text-emerald-800">· grátis a partir de {money.format(delivery.freeDeliveryFrom)}</span>
      ) : null}
    </p>
  );
}

function StoreInfoModal({
  name,
  profile,
  delivery,
  onClose,
}: {
  name: string;
  profile: PublicStoreProfile;
  delivery: HeaderDelivery;
  onClose: () => void;
}) {
  const today = new Date().getDay();
  const deliveryTime = formatDeliveryTime(profile.deliveryTimeMin, profile.deliveryTimeMax);

  return (
    <FormModal title={name} icon="storefront" onClose={onClose}>
      <div className="flex flex-col gap-5 text-body-compact text-on-surface">
        {profile.address ? (
          <InfoSection title="Endereço">
            <a
              href={mapsUrl(profile.address)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-start gap-1.5 text-primary underline-offset-2 hover:underline"
            >
              <Icon name="location_on" className="mt-0.5 text-[16px]" />
              {profile.address}
            </a>
          </InfoSection>
        ) : null}

        {delivery.enabled || profile.pickupEnabled ? (
          <InfoSection title="Tipos de serviço">
            <div className="flex flex-col gap-3">
              {delivery.enabled ? (
                <div className="rounded-xl bg-surface-container-low p-3">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Icon name="two_wheeler" className="text-primary" />
                    Delivery
                  </p>
                  <dl className="mt-2 grid gap-1 text-on-surface-variant">
                    {deliveryTime ? <InfoRow label="Tempo de entrega em casa" value={deliveryTime} /> : null}
                    <InfoRow
                      label="Taxa de entrega"
                      value={delivery.fee > 0 ? money.format(delivery.fee) : "Grátis"}
                    />
                    {delivery.fee > 0 && delivery.freeDeliveryFrom !== null ? (
                      <InfoRow label="Entrega gratuita a partir de" value={money.format(delivery.freeDeliveryFrom)} />
                    ) : null}
                    {delivery.paymentMethods.length > 0 ? (
                      <InfoRow
                        label="Pagamento na entrega"
                        value={delivery.paymentMethods.map((method) => paymentMethodLabels[method]).join(", ")}
                      />
                    ) : null}
                  </dl>
                  {profile.deliveryAreas.length > 0 ? (
                    <div className="mt-2.5">
                      <p className="text-label-regular font-medium text-on-surface">Abrangência da entrega</p>
                      <ul className="mt-1 flex flex-wrap gap-1.5">
                        {profile.deliveryAreas.map((area) => (
                          <li
                            key={area}
                            className="rounded-full bg-surface-container-lowest px-2.5 py-0.5 text-label-regular text-on-surface-variant"
                          >
                            {area}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {profile.pickupEnabled ? (
                <div className="rounded-xl bg-surface-container-low p-3">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Icon name="storefront" className="text-primary" />
                    Retirada
                  </p>
                  <p className="mt-1 text-on-surface-variant">{profile.pickupNote || "No local"}</p>
                </div>
              ) : null}
            </div>
          </InfoSection>
        ) : null}

        {profile.hasOpeningHours ? (
        <InfoSection title="Horário de funcionamento">
          <ul className="flex flex-col">
            {profile.openingHours.map((day, index) => (
              <li
                key={weekdayNames[index]}
                className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${
                  index === today ? "bg-primary-fixed/60 font-semibold text-on-primary-fixed" : "text-on-surface-variant"
                }`}
              >
                <span>
                  {weekdayNames[index]}
                  {index === today ? <span className="ml-1.5 text-label-micro font-normal">(hoje)</span> : null}
                </span>
                <span className={day.closed ? "text-outline" : "tabular-nums"}>
                  {day.closed ? "Fechado" : `${day.open} - ${day.close}`}
                </span>
              </li>
            ))}
          </ul>
        </InfoSection>
        ) : null}
      </div>
    </FormModal>
  );
}

function InfoSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-label-micro font-semibold tracking-wider text-on-surface-variant uppercase">{title}</h3>
      {children}
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd className="text-right font-medium text-on-surface">{value}</dd>
    </div>
  );
}

function SocialLink({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      className="flex size-10 items-center justify-center rounded-lg border border-outline-variant/60 text-on-surface hover:bg-surface-container"
    >
      {children}
    </a>
  );
}

export function WhatsappIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2Zm0 18.15h-.01a8.23 8.23 0 0 1-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.23 8.25-8.23a8.2 8.2 0 0 1 8.23 8.24c0 4.54-3.7 8.23-8.22 8.23Zm4.52-6.16c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.15-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.43-.06-.13-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48a.92.92 0 0 0-.66.31c-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.22-.16-.47-.29Z" />
    </svg>
  );
}

export function InstagramIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className={className}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function initials(name: string) {
  const words = name.split(/\s+/).filter((word) => word.length > 2);
  return (words.slice(0, 2).map((word) => word[0]?.toUpperCase()).join("") || name.slice(0, 1)).toUpperCase();
}
