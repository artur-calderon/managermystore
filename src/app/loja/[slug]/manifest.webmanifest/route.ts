import type { MetadataRoute } from "next";

import { getStorefront } from "@/modules/tenancy/service";

/** Manifest do cardápio digital: o app instalado leva o nome da loja e abre direto nela. */
export async function GET(_request: Request, { params }: RouteContext<"/loja/[slug]/manifest.webmanifest">) {
  const { slug } = await params;
  const store = await getStorefront(slug);
  if (!store) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const path = `/loja/${store.slug}`;
  const manifest: MetadataRoute.Manifest = {
    id: path,
    name: store.name,
    short_name: store.name,
    description: `Cardápio digital de ${store.name}`,
    lang: "pt-BR",
    start_url: path,
    scope: path,
    display: "standalone",
    background_color: "#faf8ff",
    theme_color: "#ffffff",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };

  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=300" },
  });
}
