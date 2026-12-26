"use client";

import { useState } from "react";

import { Icon } from "@/components/ui/icon";
import { OptionsSheet } from "@/components/waiter/options-sheet";
import { hasChoices, type ProductConfig } from "@/lib/product-config";
import { formatMoney } from "@/server/money";

export type PickableProduct = {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  stockQuantity: number;
  isAvailable: boolean;
  config: ProductConfig;
};

export type ItemPick = {
  productId: string;
  variantId: string | null;
  optionIds: string[];
  quantity: number;
  note: string;
};

/**
 * Folha pra escolher UM produto (com variação/opções se tiver) e confirmar — usada pra incluir um
 * item num pedido já existente ou pra trocar um item por outro. Produto sem variação/opção é
 * adicionado direto com quantidade 1 (ajustável depois pelos controles normais do item); produto com
 * escolhas abre a mesma folha (`OptionsSheet`) já usada ao montar um pedido novo.
 */
export function ItemPickerSheet({
  title,
  products,
  confirmLabel = "Adicionar",
  onPick,
  onClose,
}: {
  title: string;
  products: PickableProduct[];
  confirmLabel?: string;
  onPick: (pick: ItemPick) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [choosing, setChoosing] = useState<PickableProduct | null>(null);
  const term = query.trim().toLowerCase();
  const visible = products.filter(
    (product) => product.isAvailable && (!term || product.name.toLowerCase().includes(term)),
  );

  if (choosing) {
    return (
      <OptionsSheet
        product={choosing}
        available={choosing.stockQuantity}
        confirmLabel={confirmLabel}
        onClose={() => setChoosing(null)}
        onAdd={(selection) =>
          onPick({
            productId: choosing.id,
            variantId: selection.variantId,
            optionIds: selection.optionIds,
            quantity: selection.quantity,
            note: selection.note,
          })
        }
      />
    );
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 md:items-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-picker-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface-container-lowest shadow-xl md:max-w-md md:rounded-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-surface-container px-4 py-3">
          <h2 id="item-picker-title" className="text-headline-sm font-semibold text-on-surface">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant"
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="border-b border-surface-container px-4 py-2.5">
          <div className="relative">
            <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-on-surface-variant" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar produto…"
              className="h-10 w-full rounded-lg bg-surface-container-low pr-3 pl-9 text-body-default text-on-surface outline-none placeholder:text-on-surface-variant/60"
            />
          </div>
        </div>

        <ul className="flex flex-col gap-1.5 overflow-y-auto px-4 py-3">
          {visible.length === 0 ? (
            <li className="rounded-xl bg-surface-container-low p-4 text-center text-body-compact text-on-surface-variant">
              Nenhum produto encontrado.
            </li>
          ) : (
            visible.map((product) => {
              const choices = hasChoices(product.config);
              const soldOut = product.stockQuantity <= 0;
              return (
                <li key={product.id}>
                  <button
                    type="button"
                    disabled={soldOut}
                    onClick={() => {
                      if (choices) {
                        setChoosing(product);
                      } else {
                        onPick({ productId: product.id, variantId: null, optionIds: [], quantity: 1, note: "" });
                      }
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl bg-surface-container-lowest p-3 text-left shadow-sm disabled:opacity-50"
                  >
                    <span className="min-w-0 truncate text-body-medium text-on-surface">{product.name}</span>
                    <span className="shrink-0 text-label-regular text-primary">
                      {soldOut ? (
                        <span className="text-error">Esgotado</span>
                      ) : choices ? (
                        "Escolher"
                      ) : (
                        formatMoney(String(product.price))
                      )}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
