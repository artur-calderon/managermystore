ALTER TABLE "orders" ADD COLUMN "sequence" integer;--> statement-breakpoint
-- Preenche o número sequencial dos pedidos existentes na ordem em que foram criados.
WITH ordered AS (
	SELECT "id", row_number() OVER (ORDER BY "created_at") AS rn FROM "orders"
)
UPDATE "orders" SET "sequence" = ordered.rn FROM ordered WHERE "orders"."id" = ordered."id";--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS "orders_sequence_seq" OWNED BY "orders"."sequence";--> statement-breakpoint
SELECT setval('orders_sequence_seq', COALESCE((SELECT MAX("sequence") FROM "orders"), 0));--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "sequence" SET DEFAULT nextval('orders_sequence_seq');--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "sequence" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_sequence_key" UNIQUE("sequence");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "orders_establishment_sequence_idx" ON "orders" USING btree ("establishment_id","sequence");
