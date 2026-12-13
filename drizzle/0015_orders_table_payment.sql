-- Pagamento parcial da mesa: lançamento sem itens, já fechado na criação, que entra no caixa
-- sem fechar a conta (a mesa continua aberta com os demais pedidos em andamento). A coluna marca
-- esses registros para diferenciá-los de pedidos normais em relatórios/caixa.
ALTER TABLE "orders" ADD COLUMN "is_table_payment" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_table_payment_check" CHECK (not "orders"."is_table_payment" or "orders"."channel" = 'waiter');
