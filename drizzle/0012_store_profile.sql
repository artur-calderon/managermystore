CREATE TABLE IF NOT EXISTS "store_profiles" (
	"establishment_id" uuid PRIMARY KEY NOT NULL,
	"address" text,
	"whatsapp" text,
	"instagram" text,
	"delivery_time_min" integer,
	"delivery_time_max" integer,
	"delivery_areas" text[] DEFAULT '{}'::text[] NOT NULL,
	"pickup_enabled" boolean DEFAULT false NOT NULL,
	"pickup_note" text,
	"opening_hours" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_profiles_delivery_time_check" CHECK (("store_profiles"."delivery_time_min" is null or "store_profiles"."delivery_time_min" between 0 and 1440)
        and ("store_profiles"."delivery_time_max" is null or "store_profiles"."delivery_time_max" between 0 and 1440)),
	CONSTRAINT "store_profiles_establishment_id_establishments_id_fk" FOREIGN KEY ("establishment_id") REFERENCES "public"."establishments"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "store_images" (
	"establishment_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"content_type" text NOT NULL,
	"data" bytea NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_images_establishment_id_kind_pk" PRIMARY KEY("establishment_id","kind"),
	CONSTRAINT "store_images_kind_check" CHECK ("store_images"."kind" in ('logo', 'cover')),
	CONSTRAINT "store_images_content_type_check" CHECK ("store_images"."content_type" in ('image/webp', 'image/jpeg', 'image/png')),
	CONSTRAINT "store_images_size_check" CHECK (octet_length("store_images"."data") <= 1048576),
	CONSTRAINT "store_images_establishment_id_establishments_id_fk" FOREIGN KEY ("establishment_id") REFERENCES "public"."establishments"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
ALTER TABLE "delivery_settings" ADD COLUMN IF NOT EXISTS "free_delivery_from" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "delivery_settings" DROP CONSTRAINT IF EXISTS "delivery_settings_free_delivery_from_check";--> statement-breakpoint
ALTER TABLE "delivery_settings" ADD CONSTRAINT "delivery_settings_free_delivery_from_check" CHECK ("delivery_settings"."free_delivery_from" is null or "delivery_settings"."free_delivery_from" >= 0);
