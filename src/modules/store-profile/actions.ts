"use server";

import { revalidatePath } from "next/cache";

import { actionError, type ActionState } from "@/server/action";
import { requireActor } from "@/server/context";
import { AppError } from "@/server/errors";

import { isImageKind, removeStoreImage, saveStoreImage, updateStoreProfile } from "./service";

function refresh(slug: string) {
  revalidatePath("/painel/delivery");
  revalidatePath(`/loja/${slug}`);
}

export async function updateStoreProfileAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor();
    const text = (name: string) => String(formData.get(name) ?? "");
    await updateStoreProfile(actor, {
      address: text("address"),
      whatsapp: text("whatsapp"),
      instagram: text("instagram"),
      deliveryTimeMin: text("deliveryTimeMin"),
      deliveryTimeMax: text("deliveryTimeMax"),
      deliveryAreas: text("deliveryAreas"),
      pickupEnabled: formData.get("pickupEnabled") === "on",
      pickupNote: text("pickupNote"),
      openingHours: Array.from({ length: 7 }, (_, day) => ({
        closed: formData.get(`day${day}Open`) !== "on",
        open: text(`day${day}From`),
        close: text(`day${day}To`),
      })),
    });
    refresh(actor.slug);
    return { success: "Informações da loja salvas." };
  } catch (error) {
    return actionError(error);
  }
}

export async function uploadStoreImageAction(formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor();
    const kind = formData.get("kind");
    const file = formData.get("file");
    if (!isImageKind(kind) || !(file instanceof File)) {
      throw new AppError("invalid_image", "Escolha uma imagem.");
    }
    await saveStoreImage(actor, kind, file);
    refresh(actor.slug);
    return { success: kind === "logo" ? "Foto de perfil atualizada." : "Capa atualizada." };
  } catch (error) {
    return actionError(error);
  }
}

export async function removeStoreImageAction(kind: string): Promise<ActionState> {
  try {
    const actor = await requireActor();
    if (!isImageKind(kind)) {
      throw new AppError("invalid_image", "Imagem inválida.");
    }
    await removeStoreImage(actor, kind);
    refresh(actor.slug);
    return { success: "Imagem removida." };
  } catch (error) {
    return actionError(error);
  }
}
