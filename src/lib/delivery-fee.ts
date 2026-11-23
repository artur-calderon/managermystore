/** Taxa cobrada num pedido: zero quando o subtotal atinge o valor de entrega grátis. */
export function deliveryFeeFor(fee: number, freeDeliveryFrom: number | null, subtotal: number) {
  return freeDeliveryFrom !== null && subtotal >= freeDeliveryFrom ? 0 : fee;
}
