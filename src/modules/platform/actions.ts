"use server";

import { revalidatePath } from "next/cache";

import { auth } from "@/lib/auth";
import { createStoreSchema } from "@/lib/validations/forms";
import { actionError, type ActionState } from "@/server/action";
import { AppError } from "@/server/errors";

import { createStore, setStoreStatus } from "./service";

async function superadminId() {
  const session = await auth();
  if (!session?.user?.id) {
    throw new AppError("forbidden", "Entre novamente para continuar.");
  }
  return session.user.id;
}

export async function createStoreAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = createStoreSchema.safeParse({
    establishmentName: formData.get("establishmentName"),
    ownerName: formData.get("ownerName"),
    ownerEmail: formData.get("ownerEmail"),
    ownerPassword: formData.get("ownerPassword") || undefined,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  try {
    const result = await createStore(await superadminId(), parsed.data);
    revalidatePath("/admin");
    return {
      success: result.createdUser
        ? `Loja "${result.establishment.name}" criada. Envie ao proprietário o e-mail e a senha inicial.`
        : `Loja "${result.establishment.name}" criada e vinculada à conta que já existia (${result.user.email}).`,
    };
  } catch (error) {
    return actionError(error);
  }
}

export async function setStoreStatusAction(_state: ActionState, formData: FormData): Promise<ActionState> {
  const status = formData.get("status") === "suspended" ? "suspended" : "active";
  try {
    const store = await setStoreStatus(await superadminId(), String(formData.get("establishmentId") ?? ""), status);
    revalidatePath("/admin");
    return { success: status === "suspended" ? `${store.name} foi suspensa.` : `${store.name} foi reativada.` };
  } catch (error) {
    return actionError(error);
  }
}
