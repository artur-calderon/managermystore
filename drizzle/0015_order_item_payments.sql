-- Pagamento parcial por item: cada pessoa na mesma mesa pode pagar só os itens que consumiu.
-- "order_item_payments" guarda quantas unidades de cada item já foram pagas (um item pode ter
-- vários lançamentos, de pessoas diferentes, até cobrir a quantidade toda). Não lança no pedido em
-- si: o total do pedido continua sendo o valor cheio, pra manter o histórico correto; só o que
-- ainda falta é cobrado quando o pedido/mesa é finalmente fechado.
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_establishment_id_key" UNIQUE("establishment_id","id");--> statement-breakpoint
CREATE TABLE "order_item_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"establishment_id" uuid NOT NULL,
	"order_item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"payment_method" text NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "order_item_payments" ADD CONSTRAINT "order_item_payments_establishment_id_establishments_id_fk" FOREIGN KEY ("establishment_id") REFERENCES "public"."establishments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item_payments" ADD CONSTRAINT "order_item_payments_item_establishment_fk" FOREIGN KEY ("establishment_id","order_item_id") REFERENCES "public"."order_items"("establishment_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item_payments" ADD CONSTRAINT "order_item_payments_member_establishment_fk" FOREIGN KEY ("establishment_id","created_by_user_id") REFERENCES "public"."establishment_members"("establishment_id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_item_payments" ADD CONSTRAINT "order_item_payments_quantity_check" CHECK ("order_item_payments"."quantity" > 0);--> statement-breakpoint
ALTER TABLE "order_item_payments" ADD CONSTRAINT "order_item_payments_amount_check" CHECK ("order_item_payments"."amount" > 0);--> statement-breakpoint
ALTER TABLE "order_item_payments" ADD CONSTRAINT "order_item_payments_payment_method_check" CHECK ("order_item_payments"."payment_method" in ('cash', 'pix', 'credit_card', 'debit_card', 'meal_voucher'));--> statement-breakpoint
CREATE INDEX "order_item_payments_item_idx" ON "order_item_payments" USING btree ("order_item_id");
