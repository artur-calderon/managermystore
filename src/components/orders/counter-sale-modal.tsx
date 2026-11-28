"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { Icon } from "@/components/ui/icon";
import { OptionsSheet, type SheetSelection } from "@/components/waiter/options-sheet";
import { evaluateSelection, hasChoices, selectionKey, type ProductConfig } from "@/lib/product-config";
import {
  isPaymentMethod,
  paymentMethodIcons,
  paymentMethodLabels,
  paymentMethods,
  type PaymentMethod,
} from "@/lib/payment-methods";
import { createCounterOrderAction } from "@/modules/orders/actions";
import { formatMoney } from "@/server/money";

export type CounterSaleProduct = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  categoryId: string;
  categoryName: string;
  stockQuantity: number;
  isAvailable: boolean;
  config: ProductConfig;
};

type Category = { id: string; name: string };

/** Linha do carrinho da venda avulsa; a chave identifica produto + variação/opções escolhidas. */
type CartLine = {
  key: string;
  productId: string;
  productName: string;
  variantName: string | null;
  variantId: string | null;
  optionIds?: string[];
  summary: string;
  quantity: number;
  unitPrice: number;
  note: string;
};

/**
 * Venda avulsa (balcão/retirada, sem mesa) em um modal: escolhe produtos (com suporte a variações e
 * opções, igual ao modo garçom), forma de pagamento e registra. Vira um pedido pendente normal.
 * Reutilizável no Caixa e em Pedidos.
 */
export function CounterSaleModal({ products, categories }: { products: CounterSaleProduct[]; categories: Category[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [choosing, setChoosing] = useState<CounterSaleProduct | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [customerName, setCustomerName] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const total = useMemo(() => cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0), [cart]);
  const units = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);

  function unitsOf(productId: string) {
    return cart.reduce((sum, line) => sum + (line.productId === productId ? line.quantity : 0), 0);
  }

  function reset() {
    setCart([]);
    setMethod("");
    setCustomerName("");
    setMessage(null);
    setQuery("");
    setCategory("all");
  }

  function close() {
    setOpen(false);
    reset();
  }

  function addSimple(product: CounterSaleProduct) {
    setCart((current) => {
      const existing = current.find((line) => line.key === product.id);
      if (existing) {
        return current.map((line) => (line.key === product.id ? { ...line, quantity: line.quantity + 1 } : line));
      }
      return [
        ...current,
        {
          key: product.id,
          productId: product.id,
          productName: product.name,
          variantId: null,
          variantName: null,
          summary: "",
          quantity: 1,
          unitPrice: product.price,
          note: "",
        },
      ];
    });
  }

  function setQuantity(key: string, quantity: number) {
    setCart((current) => {
      if (quantity <= 0) return current.filter((line) => line.key !== key);
      return current.map((line) => (line.key === key ? { ...line, quantity } : line));
    });
  }

  function addSelection(product: CounterSaleProduct, selection: SheetSelection) {
    const key = selectionKey(product.id, selection.variantId, selection.optionIds);
    const evaluation = evaluateSelection(product.price, product.config, selection.variantId, selection.optionIds);
    setCart((current) => {
      const existing = current.find((line) => line.key === key);
      if (existing) {
        return current.map((line) =>
          line.key === key ? { ...line, quantity: line.quantity + selection.quantity } : line,
        );
      }
      return [
        ...current,
        {
          key,
          productId: product.id,
          productName: product.name,
          variantId: selection.variantId,
          variantName: evaluation.variantName,
          optionIds: selection.optionIds,
          summary: evaluation.summary,
          quantity: selection.quantity,
          unitPrice: evaluation.unitCents / 100,
          note: selection.note,
        },
      ];
    });
    setChoosing(null);
  }

  function removeLine(key: string) {
    setCart((current) => current.filter((line) => line.key !== key));
  }

  function submit() {
    if (cart.length === 0 || !isPaymentMethod(method)) return;
    setPending(true);
    setMessage(null);
    createCounterOrderAction({
      items: cart.map((line) => ({
        productId: line.productId,
        quantity: line.quantity,
        variantId: line.variantId,
        optionIds: line.optionIds,
        note: line.note.trim() || undefined,
      })),
      paymentMethod: method,
      customerName: customerName.trim() || undefined,
    })
      .then((result) => {
        setPending(false);
        if (result.error) {
          setMessage({ tone: "error", text: result.error });
          return;
        }
        close();
        router.refresh();
      })
      .catch(() => {
        setPending(false);
        setMessage({ tone: "error", text: "Não foi possível registrar a venda." });
      });
  }

  const term = query.trim().toLowerCase();
  const visible = products.filter(
    (product) =>
      product.isAvailable &&
      (category === "all" || product.categoryId === category) &&
      (!term || product.name.toLowerCase().includes(term) || product.categoryName.toLowerCase().includes(term)),
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-body-compact font-semibold text-on-primary transition hover:bg-primary-container"
      >
        <Icon name="point_of_sale" className="text-[18px]!" />
        Nova venda (balcão)
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[55] flex items-end justify-center bg-black/40 md:items-center md:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="counter-sale-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface-container-lowest shadow-xl md:max-w-2xl md:rounded-2xl">
            <header className="flex items-start justify-between gap-3 border-b border-surface-container px-4 pt-3 pb-2.5">
              <div className="min-w-0">
                <h2 id="counter-sale-title" className="text-headline-sm font-semibold text-on-surface">
                  Nova venda (balcão)
                </h2>
                <p className="text-label-regular text-on-surface-variant">
                  Para quem pede no balcão/retirada, sem mesa. Vira um pedido pendente até o cliente pagar.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Fechar"
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant"
              >
                <Icon name="close" />
              </button>
            </header>

            <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-[minmax(0,1fr)_300px]">
              <div className="flex flex-col overflow-hidden border-b border-surface-container md:border-r md:border-b-0">
                <div className="flex flex-col gap-2 px-4 pt-3 pb-2">
                  <div className="relative flex items-center">
                    <Icon name="search" className="pointer-events-none absolute left-3 text-on-surface-variant" />
                    <input
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Buscar produto..."
                      className="h-10 w-full rounded-lg bg-surface-container-low pr-3 pl-9 text-body-default text-on-surface outline-none placeholder:text-on-surface-variant/60"
                    />
                  </div>
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                    <CategoryChip active={category === "all"} onClick={() => setCategory("all")} label="Todos" />
                    {categories.map((item) => (
                      <CategoryChip
                        key={item.id}
                        active={category === item.id}
                        onClick={() => setCategory(item.id)}
                        label={item.name}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-2 overflow-y-auto px-4 pb-4">
                  {visible.length === 0 ? (
                    <p className="rounded-xl bg-surface-container-low p-4 text-center text-body-compact text-on-surface-variant">
                      Nenhum produto encontrado.
                    </p>
                  ) : (
                    visible.map((product) => {
                      const choices = hasChoices(product.config);
                      const used = unitsOf(product.id);
                      const soldOut = product.stockQuantity <= 0;
                      const atLimit = used >= product.stockQuantity;
                      const simpleLine = cart.find((line) => line.key === product.id);
                      return (
                        <div
                          key={product.id}
                          className={`flex items-center justify-between gap-2 rounded-xl bg-surface-container-low p-2.5 ${
                            soldOut ? "opacity-60" : ""
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-body-compact font-medium text-on-surface">{product.name}</p>
                            <p className="text-label-micro text-on-surface-variant">
                              {soldOut ? "Esgotado" : `${formatMoney(product.price)}${choices ? " · a partir de" : ""}`}
                            </p>
                          </div>
                          {soldOut ? (
                            <span className="shrink-0 rounded bg-error-container px-2 py-1 text-label-micro text-on-error-container">
                              Esgotado
                            </span>
                          ) : choices ? (
                            <button
                              type="button"
                              onClick={() => setChoosing(product)}
                              disabled={atLimit}
                              className="relative flex h-9 shrink-0 items-center gap-1 rounded-lg bg-surface-container-lowest px-3 text-label-micro font-medium text-primary transition active:scale-95 disabled:opacity-50"
                            >
                              <Icon name="tune" className="text-[15px]" />
                              Escolher
                              {used > 0 ? (
                                <span className="absolute -top-1.5 -right-1.5 min-w-5 rounded-full bg-primary px-1 text-center text-[11px] leading-5 font-bold text-on-primary">
                                  {used}
                                </span>
                              ) : null}
                            </button>
                          ) : simpleLine ? (
                            <div className="flex shrink-0 items-center rounded-lg bg-surface-container-lowest p-1">
                              <button
                                type="button"
                                onClick={() => setQuantity(product.id, simpleLine.quantity - 1)}
                                aria-label="Diminuir quantidade"
                                className="flex size-7 items-center justify-center rounded text-on-surface"
                              >
                                <Icon name="remove" className="text-[14px]" />
                              </button>
                              <span className="w-6 text-center text-label-regular font-semibold">{simpleLine.quantity}</span>
                              <button
                                type="button"
                                onClick={() => setQuantity(product.id, simpleLine.quantity + 1)}
                                disabled={atLimit}
                                aria-label="Aumentar quantidade"
                                className="flex size-7 items-center justify-center rounded text-on-surface disabled:opacity-40"
                              >
                                <Icon name="add" className="text-[14px]" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addSimple(product)}
                              disabled={atLimit}
                              className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-surface-container-lowest px-3 text-label-micro font-medium text-primary transition active:scale-95 disabled:opacity-50"
                            >
                              <Icon name="add" className="text-[15px]" />
                              Adicionar
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="flex flex-col overflow-y-auto px-4 py-3">
                <h3 className="mb-2 flex items-center gap-1.5 text-body-medium font-semibold text-on-surface">
                  <Icon name="shopping_basket" className="text-primary" />
                  Carrinho ({units})
                </h3>
                {cart.length === 0 ? (
                  <p className="text-body-compact text-on-surface-variant">Nenhum item selecionado ainda.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {cart.map((line) => (
                      <li key={line.key} className="rounded-lg bg-surface-container-low p-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-label-regular font-medium text-on-surface">
                              {line.quantity}× {line.productName}
                              {line.variantName ? ` (${line.variantName})` : ""}
                            </p>
                            {line.summary ? <p className="text-label-micro text-primary">{line.summary}</p> : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeLine(line.key)}
                            aria-label={`Remover ${line.productName}`}
                            className="shrink-0 text-outline hover:text-error"
                          >
                            <Icon name="close" className="text-[15px]" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-label-micro text-on-surface-variant">
                          {formatMoney(line.unitPrice * line.quantity)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}

                <label className="mt-3 flex flex-col gap-1">
                  <span className="text-label-micro font-medium text-outline">Cliente (opcional)</span>
                  <input
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    placeholder="Nome"
                    className="h-9 rounded-lg bg-surface-container-low px-2.5 text-body-compact text-on-surface outline-none placeholder:text-on-surface-variant/60"
                  />
                </label>

                <fieldset className="mt-3 grid gap-1.5">
                  <legend className="mb-1 text-label-micro font-medium text-outline">Forma de pagamento</legend>
                  <div className="grid grid-cols-2 gap-1.5">
                    {paymentMethods.map((option) => (
                      <label
                        key={option}
                        className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-2 text-label-micro font-medium text-on-surface has-checked:border-primary has-checked:bg-primary/10 has-checked:text-primary"
                      >
                        <input
                          type="radio"
                          name="counterSalePaymentMethod"
                          value={option}
                          checked={method === option}
                          onChange={() => setMethod(option)}
                          className="sr-only"
                        />
                        <Icon name={paymentMethodIcons[option]} className="text-[15px]!" />
                        <span className="truncate">{paymentMethodLabels[option]}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <button
                  type="button"
                  onClick={submit}
                  disabled={pending || cart.length === 0 || !method}
                  className="mt-3 h-10 w-full rounded-lg bg-primary text-body-compact font-semibold text-on-primary transition hover:bg-primary-container disabled:opacity-60"
                >
                  {pending ? "Registrando…" : `Registrar venda · ${formatMoney(total)}`}
                </button>

                {message ? (
                  <p className={`mt-2 text-body-compact ${message.tone === "error" ? "text-error" : "text-emerald-800"}`}>
                    {message.text}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {choosing ? (
        <OptionsSheet
          key={choosing.id}
          product={choosing}
          available={Math.max(0, choosing.stockQuantity - unitsOf(choosing.id))}
          onClose={() => setChoosing(null)}
          onAdd={(selection) => addSelection(choosing, selection)}
        />
      ) : null}
    </>
  );
}

function CategoryChip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-label-micro shadow-sm transition-all ${
        active ? "bg-primary text-on-primary" : "bg-surface-container-lowest text-on-surface"
      }`}
    >
      {label}
    </button>
  );
}
