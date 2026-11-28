"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Icon } from "@/components/ui/icon";

type Entry = { id: string; name: string; extra?: string };

export type ReportGroup = "produto" | "categoria";

/**
 * Filtro do relatório "Por produto/categoria": alterna o agrupamento e escolhe produtos ou
 * categorias com busca + chips, navegando via router.push (sem recarregar a página).
 */
export function ProductCategoryFilter({
  tab,
  from,
  to,
  group,
  products,
  categories,
  selectedProductIds,
  selectedCategoryIds,
}: {
  tab: string;
  from: string;
  to: string;
  group: ReportGroup;
  products: { id: string; name: string; categoryName: string | null }[];
  categories: { id: string; name: string }[];
  selectedProductIds: string[];
  selectedCategoryIds: string[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");

  const entries: Entry[] =
    group === "produto"
      ? products.map((product) => ({ id: product.id, name: product.name, extra: product.categoryName ?? undefined }))
      : categories.map((category) => ({ id: category.id, name: category.name }));

  const selectedIds = group === "produto" ? selectedProductIds : selectedCategoryIds;
  const selectedEntries = entries.filter((entry) => selectedIds.includes(entry.id));
  const term = query.trim().toLowerCase();
  const suggestions = term
    ? entries
        .filter(
          (entry) =>
            !selectedIds.includes(entry.id) &&
            (entry.name.toLowerCase().includes(term) || entry.extra?.toLowerCase().includes(term)),
        )
        .slice(0, 8)
    : [];

  function navigate(nextGroup: ReportGroup, nextIds: string[]) {
    const params = new URLSearchParams({ tab, from, to, group: nextGroup });
    const key = nextGroup === "produto" ? "p" : "c";
    for (const id of nextIds) params.append(key, id);
    startTransition(() => {
      router.push(`/painel/relatorios?${params}`);
    });
  }

  function addEntry(id: string) {
    setQuery("");
    navigate(group, [...selectedIds, id]);
  }

  function removeEntry(id: string) {
    navigate(group, selectedIds.filter((existing) => existing !== id));
  }

  function changeGroup(nextGroup: ReportGroup) {
    if (nextGroup === group) return;
    navigate(nextGroup, []);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="inline-flex w-fit rounded-lg border border-outline-variant/40 bg-surface-container-low p-1 text-body-compact font-medium">
        <button
          type="button"
          onClick={() => changeGroup("produto")}
          className={`h-8 rounded-md px-3 transition ${
            group === "produto" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          Por produto
        </button>
        <button
          type="button"
          onClick={() => changeGroup("categoria")}
          className={`h-8 rounded-md px-3 transition ${
            group === "categoria" ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          Por categoria
        </button>
      </div>

      <div className="relative max-w-sm">
        <Icon name="search" className="pointer-events-none absolute top-2.5 left-2.5 text-on-surface-variant" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={group === "produto" ? "Buscar produto..." : "Buscar categoria..."}
          className="h-9 w-full rounded-lg bg-surface-container-low pr-3 pl-9 text-body-compact text-on-surface outline-none placeholder:text-on-surface-variant/60 focus:bg-surface-container"
        />
        {suggestions.length > 0 ? (
          <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-outline-variant/30 bg-surface-container-lowest shadow-lg">
            {suggestions.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => addEntry(entry.id)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-body-compact hover:bg-surface-container-low"
                >
                  <span className="text-on-surface">{entry.name}</span>
                  {entry.extra ? <span className="text-label-micro text-outline">{entry.extra}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {selectedEntries.length === 0 ? (
          <span className="text-label-regular text-outline">
            Nenhum filtro — mostrando {group === "produto" ? "todos os produtos" : "todas as categorias"} vendidos no
            período.
          </span>
        ) : (
          selectedEntries.map((entry) => (
            <span
              key={entry.id}
              className="inline-flex items-center gap-1 rounded-full bg-primary-fixed px-2.5 py-1 text-label-regular font-medium text-on-primary-fixed-variant"
            >
              {entry.name}
              <button type="button" onClick={() => removeEntry(entry.id)} aria-label={`Remover ${entry.name}`}>
                <Icon name="close" className="text-[14px]" />
              </button>
            </span>
          ))
        )}
        {selectedEntries.length > 0 ? (
          <button
            type="button"
            onClick={() => navigate(group, [])}
            className="text-label-regular font-medium text-primary hover:underline"
          >
            Limpar
          </button>
        ) : null}
        {pending ? <span className="text-label-micro text-outline">Atualizando…</span> : null}
      </div>
    </div>
  );
}
