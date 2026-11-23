ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "unit_cost" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "order_items" DROP CONSTRAINT IF EXISTS "order_items_cost_check";--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_cost_check" CHECK ("order_items"."unit_cost" is null or "order_items"."unit_cost" >= 0);--> statement-breakpoint
UPDATE "order_items" SET "unit_cost" = "products"."cost_price"
FROM "products"
WHERE "products"."id" = "order_items"."product_id" AND "order_items"."unit_cost" IS NULL;
