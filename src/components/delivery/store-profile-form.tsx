"use client";

import { useRef, useState, useTransition } from "react";

import { BoundForm, SubmitButton } from "@/components/shared/form";
import { InstagramIcon, WhatsappIcon } from "@/components/storefront/store-header";
import { Icon } from "@/components/ui/icon";
import {
  resizeImage,
  storeImageUrl,
  weekdayNames,
  type PublicStoreProfile,
  type StoreImageKind,
} from "@/lib/store-profile";
import {
  removeStoreImageAction,
  updateStoreProfileAction,
  uploadStoreImageAction,
} from "@/modules/store-profile/actions";

const inputClass =
  "h-9 w-full rounded border border-outline-variant/40 bg-surface-container-low px-2.5 text-body-compact text-on-surface outline-none placeholder:text-outline focus:border-primary";

/** Edição do cabeçalho do cardápio digital: capa, foto de perfil e as informações do modal "Informação". */
export function StoreProfileForm({
  storeName,
  slug,
  profile,
}: {
  storeName: string;
  slug: string;
  profile: PublicStoreProfile;
}) {
  const [hours, setHours] = useState(profile.openingHours);
  const [pickup, setPickup] = useState(profile.pickupEnabled);

  function updateDay(index: number, patch: Partial<(typeof hours)[number]>) {
    setHours((current) => current.map((day, i) => (i === index ? { ...day, ...patch } : day)));
  }

  function copyToAll(index: number) {
    const source = hours[index];
    setHours((current) => current.map(() => ({ ...source })));
  }

  return (
    <section className="flex flex-col gap-space-md">
      <div>
        <h2 className="flex items-center gap-1.5 text-headline-sm text-on-surface">
          <Icon name="storefront" className="text-primary" />
          Perfil da loja no cardápio
        </h2>
        <p className="mt-1 text-body-compact text-outline">
          Capa, foto de perfil e as informações que o cliente vê no topo do cardápio digital e no botão
          &quot;Informação&quot;.
        </p>
      </div>

      <HeaderImages storeName={storeName} slug={slug} images={profile.images} />

      <BoundForm action={updateStoreProfileAction} keepValues className="grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12">
        <div className="flex flex-col gap-space-md lg:col-span-7">
          <Card title="Endereço e contato" icon="location_on">
            <Field label="Endereço" hint="Aparece abaixo do nome e abre no Google Maps.">
              <input
                name="address"
                defaultValue={profile.address ?? ""}
                maxLength={300}
                placeholder="Rua, número - bairro, cidade - UF, CEP"
                className={inputClass}
              />
            </Field>
            <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
              <Field label="WhatsApp" hint="Com DDD." icon={<WhatsappIcon className="size-4 text-primary" />}>
                <input
                  name="whatsapp"
                  inputMode="tel"
                  defaultValue={profile.whatsapp ?? ""}
                  placeholder="(79) 99999-9999"
                  className={inputClass}
                />
              </Field>
              <Field label="Instagram" hint="Só o usuário." icon={<InstagramIcon className="size-4 text-primary" />}>
                <input
                  name="instagram"
                  defaultValue={profile.instagram ? `@${profile.instagram}` : ""}
                  placeholder="@minhaloja"
                  className={inputClass}
                />
              </Field>
            </div>
          </Card>

          <Card title="Entrega e retirada" icon="two_wheeler">
            <Field label="Tempo de entrega em casa" hint="Em minutos. Ex.: 60 a 80.">
              <span className="flex items-center gap-2">
                <input
                  name="deliveryTimeMin"
                  type="number"
                  min={0}
                  max={1440}
                  defaultValue={profile.deliveryTimeMin ?? ""}
                  placeholder="60"
                  className={`${inputClass} max-w-24`}
                  aria-label="Tempo mínimo de entrega"
                />
                <span className="text-body-compact text-outline">a</span>
                <input
                  name="deliveryTimeMax"
                  type="number"
                  min={0}
                  max={1440}
                  defaultValue={profile.deliveryTimeMax ?? ""}
                  placeholder="80"
                  className={`${inputClass} max-w-24`}
                  aria-label="Tempo máximo de entrega"
                />
                <span className="text-body-compact text-outline">min</span>
              </span>
            </Field>
            <Field label="Abrangência da entrega" hint="Bairros ou regiões atendidos, um por linha.">
              <textarea
                name="deliveryAreas"
                rows={3}
                defaultValue={profile.deliveryAreas.join("\n")}
                placeholder={"Centro\nFernando Collor"}
                className={`${inputClass} h-auto py-2`}
              />
            </Field>
            <div className="flex flex-col gap-2 rounded-lg bg-surface-container-low p-3">
              <label className="flex cursor-pointer items-center gap-2.5">
                <input
                  type="checkbox"
                  name="pickupEnabled"
                  checked={pickup}
                  onChange={(event) => setPickup(event.target.checked)}
                  className="size-4 accent-primary"
                />
                <span className="text-body-compact font-medium text-on-surface">Cliente pode retirar no local</span>
              </label>
              {pickup ? (
                <input
                  name="pickupNote"
                  defaultValue={profile.pickupNote ?? ""}
                  maxLength={120}
                  placeholder="No local"
                  aria-label="Observação da retirada"
                  className={inputClass}
                />
              ) : (
                <input type="hidden" name="pickupNote" value={profile.pickupNote ?? ""} />
              )}
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-space-md lg:col-span-5">
          <Card title="Horário de funcionamento" icon="schedule">
            <ul className="flex flex-col gap-1.5">
              {hours.map((day, index) => (
                <li key={weekdayNames[index]} className="flex flex-wrap items-center gap-2">
                  <label className="flex w-32 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      name={`day${index}Open`}
                      checked={!day.closed}
                      onChange={(event) => updateDay(index, { closed: !event.target.checked })}
                      className="size-4 accent-primary"
                    />
                    <span className="text-body-compact text-on-surface">{weekdayNames[index]}</span>
                  </label>
                  {day.closed ? (
                    <>
                      <span className="text-body-compact text-outline">Fechado</span>
                      <input type="hidden" name={`day${index}From`} value={day.open} />
                      <input type="hidden" name={`day${index}To`} value={day.close} />
                    </>
                  ) : (
                    <span className="flex items-center gap-1.5">
                      <input
                        type="time"
                        name={`day${index}From`}
                        value={day.open}
                        onChange={(event) => updateDay(index, { open: event.target.value })}
                        aria-label={`${weekdayNames[index]}: abre às`}
                        className={`${inputClass} h-8 w-[6.5rem] px-1.5`}
                      />
                      <span className="text-outline">–</span>
                      <input
                        type="time"
                        name={`day${index}To`}
                        value={day.close}
                        onChange={(event) => updateDay(index, { close: event.target.value })}
                        aria-label={`${weekdayNames[index]}: fecha às`}
                        className={`${inputClass} h-8 w-[6.5rem] px-1.5`}
                      />
                      <button
                        type="button"
                        onClick={() => copyToAll(index)}
                        title="Usar este horário em todos os dias"
                        aria-label={`Copiar horário de ${weekdayNames[index]} para todos os dias`}
                        className="rounded p-1 text-outline hover:bg-surface-container hover:text-on-surface"
                      >
                        <Icon name="content_copy" className="text-[16px]" />
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-label-micro text-on-surface-variant">
              O horário é informativo. Para abrir ou fechar os pedidos, use o botão de loja aberta/fechada acima.
            </p>
          </Card>

          <div className="flex justify-end">
            <SubmitButton pendingLabel="Salvando…">Salvar informações</SubmitButton>
          </div>
        </div>
      </BoundForm>
    </section>
  );
}

function HeaderImages({
  storeName,
  slug,
  images,
}: {
  storeName: string;
  slug: string;
  images: PublicStoreProfile["images"];
}) {
  const cover = storeImageUrl(slug, "cover", images.cover);
  const logo = storeImageUrl(slug, "logo", images.logo);
  const [busy, setBusy] = useState<StoreImageKind | null>(null);
  const [message, setMessage] = useState<{ error?: string; success?: string } | null>(null);
  const [, startTransition] = useTransition();
  const coverInput = useRef<HTMLInputElement>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  function upload(kind: StoreImageKind, file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    setMessage(null);
    startTransition(async () => {
      try {
        const blob = await resizeImage(file, kind);
        const data = new FormData();
        data.set("kind", kind);
        data.set("file", new File([blob], `${kind}.${blob.type.split("/")[1]}`, { type: blob.type }));
        setMessage(await uploadStoreImageAction(data));
      } catch {
        setMessage({ error: "Não foi possível ler esta imagem. Tente outra (JPG, PNG ou WebP)." });
      } finally {
        setBusy(null);
      }
    });
  }

  function remove(kind: StoreImageKind) {
    setBusy(kind);
    setMessage(null);
    startTransition(async () => {
      setMessage(await removeStoreImageAction(kind));
      setBusy(null);
    });
  }

  return (
    <div className="overflow-hidden rounded-xl bg-surface-container-lowest shadow-sm">
      <div className="relative h-36 bg-gradient-to-br from-primary-container to-primary sm:h-48">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- prévia da imagem enviada
          <img src={cover} alt="Capa da loja" className="size-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-body-compact text-on-primary/80">
            Sem capa — recomendado 1600 × 500 px
          </span>
        )}
        <div className="absolute top-3 right-3 flex gap-1.5">
          <ImageButton icon="photo_camera" busy={busy === "cover"} onClick={() => coverInput.current?.click()}>
            {cover ? "Trocar capa" : "Enviar capa"}
          </ImageButton>
          {cover ? <ImageButton icon="delete" busy={false} onClick={() => remove("cover")} label="Remover capa" /> : null}
        </div>
        {busy === "cover" ? <Uploading /> : null}
      </div>

      <div className="flex flex-col gap-3 px-space-lg pb-space-lg sm:flex-row sm:items-end">
        <div className="relative z-10 -mt-12 size-24 shrink-0 overflow-hidden rounded-2xl bg-surface-container-lowest p-1 shadow-md">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- prévia da imagem enviada
            <img src={logo} alt="Foto de perfil da loja" className="size-full rounded-xl object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center rounded-xl bg-surface-container text-outline">
              <Icon name="add_photo_alternate" className="text-[28px]" />
            </span>
          )}
          {busy === "logo" ? <Uploading /> : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-body-medium font-semibold text-on-surface">{storeName}</p>
            <p className="text-label-regular text-on-surface-variant">Foto de perfil quadrada, de preferência 512 × 512 px.</p>
          </div>
          <div className="flex gap-1.5">
            <ImageButton icon="photo_camera" busy={busy === "logo"} onClick={() => logoInput.current?.click()} subtle>
              {logo ? "Trocar foto" : "Enviar foto"}
            </ImageButton>
            {logo ? (
              <ImageButton icon="delete" busy={false} onClick={() => remove("logo")} label="Remover foto" subtle />
            ) : null}
          </div>
        </div>
      </div>

      {message?.error || message?.success ? (
        <p
          role={message.error ? "alert" : "status"}
          className={`px-space-lg pb-space-md text-body-compact ${message.error ? "text-error" : "text-emerald-800"}`}
        >
          {message.error ?? message.success}
        </p>
      ) : null}

      {(["cover", "logo"] as const).map((kind) => (
        <input
          key={kind}
          ref={kind === "cover" ? coverInput : logoInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => {
            upload(kind, event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      ))}
    </div>
  );
}

function ImageButton({
  icon,
  busy,
  onClick,
  label,
  subtle = false,
  children,
}: {
  icon: string;
  busy: boolean;
  onClick: () => void;
  label?: string;
  subtle?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label={label}
      title={label}
      className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-body-compact font-medium shadow-sm transition-colors disabled:opacity-60 ${
        subtle
          ? "bg-surface-container-low text-on-surface hover:bg-surface-container"
          : "bg-surface-container-lowest/90 text-on-surface backdrop-blur hover:bg-surface-container-lowest"
      }`}
    >
      <Icon name={icon} />
      {children}
    </button>
  );
}

function Uploading() {
  return (
    <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-label-regular font-medium text-white">
      Enviando…
    </span>
  );
}

function Card({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-space-md rounded-xl bg-surface-container-lowest p-space-lg shadow-sm">
      <h3 className="flex items-center gap-1.5 text-body-medium font-semibold text-on-surface">
        <Icon name={icon} className="text-primary" />
        {title}
      </h3>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  icon,
  children,
}: {
  label: string;
  hint?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1 text-label-regular font-medium text-on-surface">
      <span className="flex items-center gap-1.5">
        {icon}
        {label}
      </span>
      {hint ? <span className="text-label-micro font-normal text-on-surface-variant">{hint}</span> : null}
      <span className="mt-0.5">{children}</span>
    </label>
  );
}
