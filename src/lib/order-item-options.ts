/**
 * Opção gravada no item do pedido (cópia do momento do pedido). Seguro para o cliente.
 * - "included": vinha incluída e foi mantida;
 * - "removed": vinha incluída e foi retirada ("sem farofa");
 * - "added": escolhida pelo cliente (sabor, adicional, ponto da carne...).
 */
export type OrderItemOption = {
  groupId: string;
  group: string;
  optionId: string;
  name: string;
  /** Valor cobrado por unidade (0.00 para opções incluídas). */
  price: string;
  kind: "included" | "removed" | "added";
};

/** "Espetinho Completo" — produto com a variação escolhida. */
export function itemTitle(item: { productName: string; variantName?: string | null }) {
  return item.variantName ? `${item.productName} ${item.variantName}` : item.productName;
}

/** Linha de detalhe do item: opções fora do padrão e observação. */
export function itemDetail(item: { options?: readonly OrderItemOption[] | null; notes?: string | null }) {
  return [describeItemOptions(item.options ?? []), item.notes ? `Obs.: ${item.notes}` : ""].filter(Boolean).join(" · ");
}

/** Resumo curto (tela do cliente): só o que foge do padrão, ex. "sem farofa, Queijo coalho". */
export function describeItemOptions(options: readonly OrderItemOption[]) {
  const removed = options.filter((option) => option.kind === "removed").map((option) => `sem ${option.name}`);
  const added = options.filter((option) => option.kind === "added").map((option) => option.name);
  return [...removed, ...added].join(", ");
}

/**
 * Lista do que o cliente QUER (telas internas: Pedidos, Mesas, Comanda do garçom) — tudo que ficou
 * marcado, em vez da diferença do padrão. Evita que quem monta o prato precise saber de cor o
 * padrão do produto pra entender o que foi tirado; aqui já vem pronto o que deve ir no prato.
 */
export function describeItemOptionsWanted(options: readonly OrderItemOption[]) {
  return options
    .filter((option) => option.kind !== "removed")
    .map((option) => option.name)
    .join(", ");
}

/** Linha de detalhe do item para telas internas: o que o cliente quer (não o que foi tirado) + observação. */
export function itemDetailWanted(item: { options?: readonly OrderItemOption[] | null; notes?: string | null }) {
  return [describeItemOptionsWanted(item.options ?? []), item.notes ? `Obs.: ${item.notes}` : ""]
    .filter(Boolean)
    .join(" · ");
}

export type GroupedOrderItem<T> = { key: string; quantity: number; items: T[] };

/**
 * Agrupa itens da comanda que são do mesmo tipo (mesmo produto + variação/opções + observação,
 * no mesmo status), somando a quantidade — evita repetir "2× Budweiser" várias vezes quando o
 * mesmo item foi lançado em rodadas diferentes. Itens cancelados nunca se juntam a outros (cada
 * cancelamento/troca fica visível por si só). As ações (cancelar/trocar) do grupo agem sobre o
 * lançamento mais recente dele.
 */
export function groupOrderItems<
  T extends {
    id: string;
    productId: string;
    title: string;
    detail: string;
    quantity: number;
    status: string;
    cancelledAt: string | null;
  },
>(items: T[]): GroupedOrderItem<T>[] {
  const groups: GroupedOrderItem<T>[] = [];
  const index = new Map<string, number>();
  for (const item of items) {
    const key = item.cancelledAt
      ? `cancelado:${item.id}`
      : `${item.productId}|${item.title}|${item.detail}|${item.status}`;
    const existing = index.get(key);
    if (existing === undefined) {
      index.set(key, groups.length);
      groups.push({ key, quantity: item.quantity, items: [item] });
    } else {
      groups[existing].quantity += item.quantity;
      groups[existing].items.push(item);
    }
  }
  return groups;
}
