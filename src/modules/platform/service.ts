import { and, desc, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { establishmentMembers, establishments, orders, users } from "@/lib/db/schema";
import { createEstablishmentWithOwner } from "@/modules/tenancy/service";
import { AppError } from "@/server/errors";
import { assertSuperadmin } from "@/server/superadmin";

/** Todas as lojas da plataforma, com proprietário, equipe e último pedido. */
export async function listPlatformStores(superadminId: string) {
  await assertSuperadmin(superadminId);

  const owner = db
    .select({
      establishmentId: establishmentMembers.establishmentId,
      ownerName: users.name,
      ownerEmail: users.email,
    })
    .from(establishmentMembers)
    .innerJoin(users, eq(users.id, establishmentMembers.userId))
    .where(and(eq(establishmentMembers.role, "owner"), isNull(establishmentMembers.deletedAt)))
    .as("owner");

  return db
    .select({
      id: establishments.id,
      name: establishments.name,
      slug: establishments.slug,
      status: establishments.status,
      createdAt: establishments.createdAt,
      ownerName: owner.ownerName,
      ownerEmail: owner.ownerEmail,
      memberCount: sql<number>`(
        select count(*)::int from ${establishmentMembers}
        where ${establishmentMembers.establishmentId} = ${establishments.id}
          and ${establishmentMembers.deletedAt} is null
      )`,
      lastOrderAt: sql<Date | null>`(
        select max(${orders.createdAt}) from ${orders}
        where ${orders.establishmentId} = ${establishments.id}
      )`.mapWith((value) => (value ? new Date(value) : null)),
    })
    .from(establishments)
    .leftJoin(owner, eq(owner.establishmentId, establishments.id))
    .where(isNull(establishments.deletedAt))
    .orderBy(desc(establishments.createdAt));
}

export async function createStore(
  superadminId: string,
  input: { establishmentName: string; ownerName: string; ownerEmail: string; ownerPassword?: string },
) {
  await assertSuperadmin(superadminId);
  return createEstablishmentWithOwner(input);
}

/** Suspende (bloqueia o painel e os pedidos) ou reativa uma loja. */
export async function setStoreStatus(superadminId: string, establishmentId: string, status: "active" | "suspended") {
  await assertSuperadmin(superadminId);

  const [updated] = await db
    .update(establishments)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(establishments.id, establishmentId), isNull(establishments.deletedAt)))
    .returning({ id: establishments.id, name: establishments.name, status: establishments.status });

  if (!updated) {
    throw new AppError("not_found", "Loja não encontrada.");
  }
  return updated;
}
