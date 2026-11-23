/** Contato comercial da plataforma (WhatsApp do Artur). */
export const WHATSAPP_NUMBER = "5569999462554";

export function whatsappLink(message = "Olá! Quero conhecer o Manager My Store para o meu estabelecimento.") {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
