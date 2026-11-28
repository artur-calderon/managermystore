-- Item cancelado/trocado depois de enviado: fica no histórico (auditoria/desperdício), sai do total
-- e devolve ao estoque. A constraint de produto único por pedido passa a valer só para itens ativos.
ALTER TABLE "order_items" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "cancel_reason" text;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_cancel_reason_check" CHECK ("order_items"."cancel_reason" is null or "order_items"."cancelled_at" is not null);--> statement-breakpoint
ALTER TABLE "order_items" DROP CONSTRAINT IF EXISTS "order_items_order_product_config_key";--> statement-breakpoint
CREATE UNIQUE INDEX "order_items_order_product_config_active_key" ON "order_items" USING btree ("order_id","product_id","config_key") WHERE "cancelled_at" is null;--> statement-breakpoint
-- Novo canal "counter": venda avulsa lançada pelo caixa, sem mesa, até o cliente pagar (ex.: balcão,
-- retirada). Fica pendente como qualquer pedido; pode haver vários ao mesmo tempo.
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_channel_value_check";--> statement-breakpoint
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_channel_check";--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_channel_value_check" CHECK ("orders"."channel" in ('waiter', 'catalog', 'delivery', 'counter'));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_channel_check" CHECK (
	(
		(
			(
				(
					"orders"."channel" = 'waiter' and "orders"."table_id" is not null and "orders"."created_by_user_id" is not null
				)
				or ("orders"."channel" = 'catalog' and "orders"."created_by_user_id" is null)
			)
			or (
				"orders"."channel" = 'delivery' and "orders"."table_id" is null and "orders"."created_by_user_id" is null
				and "orders"."customer_id" is not null and "orders"."delivery_address" is not null and "orders"."payment_method" is not null
			)
		)
		or ("orders"."channel" = 'counter' and "orders"."table_id" is null and "orders"."created_by_user_id" is not null)
	)
);
