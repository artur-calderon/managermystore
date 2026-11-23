/** Salão/catálogo fecham em qualquer status em andamento; delivery só depois de sair para entrega. */
export function canCloseFrom(order: { channel: string; status: string }) {
  if (order.channel === "delivery") return order.status === "out_for_delivery";
  return order.status === "pending" || order.status === "preparing" || order.status === "ready";
}
