"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { fieldClassName } from "@/components/shared/form";
import { Icon } from "@/components/ui/icon";
import {
  isPaymentMethod,
  paymentMethodIcons,
  paymentMethodLabels,
  paymentMethods,
  type PaymentMethod,
} from "@/lib/payment-methods";
import { createCounterOrderAction } from "@/modules/orders/actions";
import { formatMoney } from "@/server/money";

type Product = { id: string; name: string; price: string };

type Line = { productId: string; productName: string; unitPrice: number; quantity: number };

/**
 * Venda avulsa lançada pelo caixa (balcão, retirada, cliente que pede e leva): monta um carrinho de
 * produtos, escolhe a forma de pagamento e envia. Vira um pedido normal, pendente, que aparece em
 * Pedidos (cozinha) e aqui no caixa para fechar quando o cliente pagar.
 */
export function CounterSaleForm({ products }: { products: Product[] }) {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([]);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [customerName, setCustomerName] = useState("");
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const total = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  function addLine() {
    const product = products.find((item) => item.id === productId);
    if (!product || quantity <= 0) return;
    setLines((current) => {
      const existing = current.find((line) => line.productId === product.id);
      if (existing) {
        return current.map((line) =>
          line.productId === product.id ? { ...line, quantity: line.quantity + quantity } : line,
        );
      }
      return [...current, { productId: product.id, productName: product.name, unitPrice: Number(product.price), quantity }];
    });
    setProductId("");
    setQuantity(1);
  }

  function removeLine(id: string) {
    setLines((current) => current.filter((line) => line.productId !== id));
  }

  function submit() {
    if (lines.length === 0 || !isPaymentMethod(method)) return;
    startTransition(async () => {
      const result = await createCounterOrderAction({
        items: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
        paymentMethod: method,
        customerName: customerName.trim() || undefined,
      });
      if (result.error) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      setMessage({ tone: "success", text: result.success ?? "Venda registrada." });
      setLines([]);
      setCustomerName("");
      setMethod("");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-1.5">
        <select
          className={`${fieldClassName} w-auto flex-1`}
          value={productId}
          onChange={(event) => setProductId(event.target.value)}
        >
          <option value="">Escolha o produto</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} · {formatMoney(product.price)}
            </option>
          ))}
        </select>
        <input
          className={`${fieldClassName} w-16`}
          type="number"
          min={1}
          value={quantity}
          onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))}
        />
        <button
          type="button"
          onClick={addLine}
          disabled={!productId}
          className="h-8 rounded bg-surface-container-high px-3 text-label-micro font-medium text-on-surface disabled:opacity-50"
        >
          <Icon name="add" className="text-[16px]!" />
        </button>
      </div>

      {lines.length > 0 ? (
        <ul className="divide-y divide-outline-variant/20 rounded-lg border border-outline-variant/30">
          {lines.map((line) => (
            <li key={line.productId} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-label-regular text-on-surface">
                {line.quantity}× {line.productName}
              </span>
              <span className="flex items-center gap-2">
                <span className="text-label-regular font-medium text-on-surface">
                  {formatMoney(line.unitPrice * line.quantity)}
                </span>
                <button
                  type="button"
                  onClick={() => removeLine(line.productId)}
                  aria-label={`Remover ${line.productName}`}
                  className="text-outline hover:text-error"
                >
                  <Icon name="close" className="text-[15px]!" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <input
        className={fieldClassName}
        placeholder="Cliente (opcional)"
        value={customerName}
        onChange={(event) => setCustomerName(event.target.value)}
      />

      <fieldset className="grid gap-1.5">
        <legend className="mb-1 text-label-micro font-medium text-outline">Forma de pagamento</legend>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {paymentMethods.map((option) => (
            <label
              key={option}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-2 text-label-regular font-medium text-on-surface has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary"
            >
              <input
                type="radio"
                name="counterPaymentMethod"
                value={option}
                checked={method === option}
                onChange={() => setMethod(option)}
                className="sr-only"
              />
              <Icon name={paymentMethodIcons[option]} className="text-[16px]!" />
              <span className="truncate">{paymentMethodLabels[option]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <button
        type="button"
        onClick={submit}
        disabled={pending || lines.length === 0 || !method}
        className="h-9 w-full rounded-lg bg-primary text-body-compact font-semibold text-on-primary hover:bg-primary-container disabled:opacity-60"
      >
        {pending ? "Registrando…" : `Registrar venda · ${formatMoney(total)}`}
      </button>

      {message ? (
        <p className={`text-body-compact ${message.tone === "error" ? "text-error" : "text-emerald-800"}`}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
