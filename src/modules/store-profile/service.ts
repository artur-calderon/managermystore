import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { storeImages, storeProfiles, type OpeningDay } from "@/lib/db/schema";
import type { Actor } from "@/modules/tenancy/service";
import { weekdayNames, type PublicStoreProfile } from "@/lib/store-profile";
import { assertCan } from "@/server/authorization";
import { AppError } from "@/server/errors";

export type { OpeningDay };

export const imageKinds = ["logo", "cover"] as const;
export type ImageKind = (typeof imageKinds)[number];

export function isImageKind(value: unknown): value is ImageKind {
  return typeof value === "string" && (imageKinds as readonly string[]).includes(value);
}


export type StoreProfile = PublicStoreProfile;

const defaultDay: OpeningDay = { closed: false, open: "18:00", close: "23:00" };

function normalizeHours(hours: OpeningDay[] | null | undefined): OpeningDay[] {
  return weekdayNames.map((_, index) => hours?.[index] ?? defaultDay);
}

export async function getStoreProfile(establishmentId: string): Promise<StoreProfile> {
  const [[row], images] = await Promise.all([
    db.select().from(storeProfiles).where(eq(storeProfiles.establishmentId, establishmentId)).limit(1),
    db
      .select({ kind: storeImages.kind, updatedAt: storeImages.updatedAt })
      .from(storeImages)
      .where(eq(storeImages.establishmentId, establishmentId)),
  ]);

  const versions: Record<ImageKind, number | null> = { logo: null, cover: null };
  for (const image of images) {
    if (isImageKind(image.kind)) versions[image.kind] = image.updatedAt.getTime();
  }

  return {
    address: row?.address ?? null,
    whatsapp: row?.whatsapp ?? null,
    instagram: row?.instagram ?? null,
    deliveryTimeMin: row?.deliveryTimeMin ?? null,
    deliveryTimeMax: row?.deliveryTimeMax ?? null,
    deliveryAreas: row?.deliveryAreas ?? [],
    pickupEnabled: row?.pickupEnabled ?? false,
    pickupNote: row?.pickupNote ?? null,
    openingHours: normalizeHours(row?.openingHours),
    hasOpeningHours: Boolean(row?.openingHours),
    images: versions,
  };
}

export type StoreProfileInput = {
  address: string;
  whatsapp: string;
  instagram: string;
  deliveryTimeMin: string;
  deliveryTimeMax: string;
  deliveryAreas: string;
  pickupEnabled: boolean;
  pickupNote: string;
  openingHours: { closed: boolean; open: string; close: string }[];
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function optionalText(value: string, max: number, label: string) {
  const text = value.trim();
  if (text.length > max) {
    throw new AppError("invalid_profile", `${label}: use no máximo ${max} caracteres.`);
  }
  return text || null;
}

function optionalMinutes(value: string, label: string) {
  const text = value.trim();
  if (!text) return null;
  const minutes = Number(text);
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
    throw new AppError("invalid_profile", `${label}: informe os minutos (0 a 1440).`);
  }
  return minutes;
}

export async function updateStoreProfile(actor: Actor, input: StoreProfileInput) {
  assertCan(actor.role, "delivery.manage");

  const whatsapp = input.whatsapp.replace(/\D/g, "");
  if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 13)) {
    throw new AppError("invalid_profile", "WhatsApp: informe o número com DDD.");
  }

  const instagram = input.instagram.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/\/.*$/, "");
  if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) {
    throw new AppError("invalid_profile", "Instagram: informe só o usuário, por exemplo @minhaloja.");
  }

  const deliveryTimeMin = optionalMinutes(input.deliveryTimeMin, "Tempo mínimo de entrega");
  const deliveryTimeMax = optionalMinutes(input.deliveryTimeMax, "Tempo máximo de entrega");
  if (deliveryTimeMin !== null && deliveryTimeMax !== null && deliveryTimeMax < deliveryTimeMin) {
    throw new AppError("invalid_profile", "O tempo máximo de entrega precisa ser maior que o mínimo.");
  }

  const deliveryAreas = [
    ...new Set(
      input.deliveryAreas
        .split(/[\n;]/)
        .map((area) => area.trim())
        .filter(Boolean),
    ),
  ];
  if (deliveryAreas.length > 50 || deliveryAreas.some((area) => area.length > 120)) {
    throw new AppError("invalid_profile", "Abrangência da entrega: até 50 bairros/regiões, com até 120 caracteres cada.");
  }

  if (input.openingHours.length !== 7) {
    throw new AppError("invalid_profile", "Horário de funcionamento inválido.");
  }
  const openingHours = input.openingHours.map((day, index) => {
    if (day.closed) return { closed: true, open: day.open || defaultDay.open, close: day.close || defaultDay.close };
    if (!TIME.test(day.open) || !TIME.test(day.close)) {
      throw new AppError("invalid_profile", `${weekdayNames[index]}: informe abertura e fechamento.`);
    }
    return { closed: false, open: day.open, close: day.close };
  });

  const values = {
    address: optionalText(input.address, 300, "Endereço"),
    whatsapp: whatsapp || null,
    instagram: instagram || null,
    deliveryTimeMin,
    deliveryTimeMax,
    deliveryAreas,
    pickupEnabled: input.pickupEnabled,
    pickupNote: optionalText(input.pickupNote, 120, "Retirada"),
    openingHours,
    updatedAt: new Date(),
  };

  await db
    .insert(storeProfiles)
    .values({ establishmentId: actor.establishmentId, ...values })
    .onConflictDoUpdate({ target: storeProfiles.establishmentId, set: values });
}

const MAX_IMAGE_BYTES = 1024 * 1024;

/** Confere a assinatura do arquivo, sem confiar no tipo informado pelo navegador. */
function detectImageType(bytes: Buffer): "image/webp" | "image/jpeg" | "image/png" | null {
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.toString("hex", 0, 8) === "89504e470d0a1a0a") return "image/png";
  return null;
}

export async function saveStoreImage(actor: Actor, kind: ImageKind, file: File) {
  assertCan(actor.role, "delivery.manage");

  if (file.size === 0) {
    throw new AppError("invalid_image", "Escolha uma imagem.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new AppError("invalid_image", "Imagem muito grande. Use uma imagem de até 1 MB.");
  }

  const data = Buffer.from(await file.arrayBuffer());
  const contentType = detectImageType(data);
  if (!contentType) {
    throw new AppError("invalid_image", "Formato não suportado. Use JPG, PNG ou WebP.");
  }

  const values = { contentType, data, updatedAt: new Date() };
  await db
    .insert(storeImages)
    .values({ establishmentId: actor.establishmentId, kind, ...values })
    .onConflictDoUpdate({ target: [storeImages.establishmentId, storeImages.kind], set: values });
}

export async function removeStoreImage(actor: Actor, kind: ImageKind) {
  assertCan(actor.role, "delivery.manage");
  await db
    .delete(storeImages)
    .where(and(eq(storeImages.establishmentId, actor.establishmentId), eq(storeImages.kind, kind)));
}

export async function getStoreImage(establishmentId: string, kind: ImageKind) {
  const [image] = await db
    .select({ contentType: storeImages.contentType, data: storeImages.data, updatedAt: storeImages.updatedAt })
    .from(storeImages)
    .where(and(eq(storeImages.establishmentId, establishmentId), eq(storeImages.kind, kind)))
    .limit(1);
  return image ?? null;
}
