/** Utilitários do perfil público da loja usados tanto no painel quanto no cardápio digital. */

export type StoreImageKind = "logo" | "cover";

export type PublicOpeningDay = { closed: boolean; open: string; close: string };

export type PublicStoreProfile = {
  address: string | null;
  whatsapp: string | null;
  instagram: string | null;
  deliveryTimeMin: number | null;
  deliveryTimeMax: number | null;
  deliveryAreas: string[];
  pickupEnabled: boolean;
  pickupNote: string | null;
  openingHours: PublicOpeningDay[];
  /** Falso enquanto o lojista não salvou o horário (o cardápio não mostra o horário padrão). */
  hasOpeningHours: boolean;
  images: Record<StoreImageKind, number | null>;
};

export const weekdayNames = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
] as const;

export function storeImageUrl(slug: string, kind: StoreImageKind, version: number | null) {
  return version === null ? null : `/loja/${slug}/imagem/${kind}?v=${version}`;
}

export function formatDeliveryTime(min: number | null, max: number | null) {
  if (min !== null && max !== null) return min === max ? `${min}min.` : `${min} - ${max}min.`;
  if (max !== null) return `até ${max}min.`;
  if (min !== null) return `a partir de ${min}min.`;
  return null;
}

export function mapsUrl(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
}

export function whatsappUrl(number: string) {
  // Números sem DDI são tratados como brasileiros.
  const digits = number.replace(/\D/g, "");
  return `https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}`;
}

export function instagramUrl(user: string) {
  return `https://instagram.com/${encodeURIComponent(user)}`;
}

/**
 * Redimensiona a imagem no navegador antes do envio (logo quadrada recortada no centro,
 * capa com no máximo 1600 px de largura), para o arquivo ficar leve no cardápio.
 */
export async function resizeImage(file: File, kind: StoreImageKind): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    let sx = 0;
    let sy = 0;
    let sw = bitmap.width;
    let sh = bitmap.height;
    let width: number;
    let height: number;

    if (kind === "logo") {
      const side = Math.min(sw, sh);
      sx = (sw - side) / 2;
      sy = (sh - side) / 2;
      sw = sh = side;
      width = height = Math.min(512, side);
    } else {
      const scale = Math.min(1, 1600 / sw);
      width = Math.round(sw * scale);
      height = Math.round(sh * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);

    const encode = (type: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

    // Navegadores sem WebP devolvem PNG; nesse caso usa JPEG, que fica bem menor.
    const webp = await encode("image/webp", 0.85);
    if (webp && webp.type === "image/webp") return webp;
    const jpeg = await encode("image/jpeg", 0.85);
    if (!jpeg) throw new Error("encode");
    return jpeg;
  } finally {
    bitmap.close();
  }
}
