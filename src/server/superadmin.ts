import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { AppError } from "@/server/errors";

/**
 * Superadmin da plataforma: único que cria, lista e suspende lojas.
 * Definido por e-mail em SUPERADMIN_EMAILS (separados por vírgula); sem a variável, vale o padrão abaixo.
 */
const DEFAULT_SUPERADMINS = ["artur.calderonart@gmail.com"];

export function superadminEmails() {
  const configured = process.env.SUPERADMIN_EMAILS?.split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return configured && configured.length > 0 ? configured : DEFAULT_SUPERADMINS;
}

export async function isSuperadmin(userId: string) {
  const [user] = await db
    .select({ email: users.email, disabledAt: users.disabledAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return Boolean(user?.email && !user.disabledAt && superadminEmails().includes(user.email.toLowerCase()));
}

export async function assertSuperadmin(userId: string) {
  if (!(await isSuperadmin(userId))) {
    throw new AppError("forbidden", "Somente o administrador da plataforma pode fazer isso.");
  }
}
