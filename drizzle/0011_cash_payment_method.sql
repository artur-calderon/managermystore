ALTER TABLE "cash_movements" ADD COLUMN IF NOT EXISTS "payment_method" text;--> statement-breakpoint
ALTER TABLE "cash_movements" DROP CONSTRAINT IF EXISTS "cash_movements_payment_method_check";--> statement-breakpoint
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_payment_method_check" CHECK ("cash_movements"."payment_method" is null or "cash_movements"."payment_method" in ('cash', 'pix', 'credit_card', 'debit_card', 'meal_voucher'));--> statement-breakpoint
UPDATE "cash_movements" SET "payment_method" = "orders"."payment_method"
FROM "orders"
WHERE "orders"."id" = "cash_movements"."order_id" AND "cash_movements"."payment_method" IS NULL AND "orders"."payment_method" IS NOT NULL;
