import { sql } from "drizzle-orm";
import { boolean, check, customType, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { establishments } from "./tenancy";

/** Um dia da semana no horário de funcionamento (0 = domingo … 6 = sábado). */
export type OpeningDay = { closed: boolean; open: string; close: string };

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/** Perfil público da loja: o que aparece no cabeçalho do cardápio digital e no modal "Informação". */
export const storeProfiles = pgTable(
  "store_profiles",
  {
    establishmentId: uuid("establishment_id")
      .primaryKey()
      .references(() => establishments.id, { onDelete: "cascade" }),
    address: text("address"),
    whatsapp: text("whatsapp"),
    instagram: text("instagram"),
    deliveryTimeMin: integer("delivery_time_min"),
    deliveryTimeMax: integer("delivery_time_max"),
    deliveryAreas: text("delivery_areas").array().notNull().default(sql`'{}'::text[]`),
    pickupEnabled: boolean("pickup_enabled").notNull().default(false),
    pickupNote: text("pickup_note"),
    openingHours: jsonb("opening_hours").$type<OpeningDay[]>(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "store_profiles_delivery_time_check",
      sql`(${table.deliveryTimeMin} is null or ${table.deliveryTimeMin} between 0 and 1440)
        and (${table.deliveryTimeMax} is null or ${table.deliveryTimeMax} between 0 and 1440)`,
    ),
  ],
);

/** Logo e capa da loja, guardadas no banco já redimensionadas pelo navegador. */
export const storeImages = pgTable(
  "store_images",
  {
    establishmentId: uuid("establishment_id")
      .notNull()
      .references(() => establishments.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    contentType: text("content_type").notNull(),
    data: bytea("data").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.establishmentId, table.kind] }),
    check("store_images_kind_check", sql`${table.kind} in ('logo', 'cover')`),
    check(
      "store_images_content_type_check",
      sql`${table.contentType} in ('image/webp', 'image/jpeg', 'image/png')`,
    ),
    check("store_images_size_check", sql`octet_length(${table.data}) <= 1048576`),
  ],
);
