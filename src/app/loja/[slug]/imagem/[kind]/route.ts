import { getStoreImage, isImageKind } from "@/modules/store-profile/service";
import { getStorefront } from "@/modules/tenancy/service";

/** Logo e capa da loja. A URL leva `?v=<versão>`, então a resposta pode ficar em cache por muito tempo. */
export async function GET(request: Request, { params }: RouteContext<"/loja/[slug]/imagem/[kind]">) {
  const { slug, kind } = await params;
  if (!isImageKind(kind)) {
    return new Response(null, { status: 404 });
  }

  const store = await getStorefront(slug);
  const image = store ? await getStoreImage(store.id, kind) : null;
  if (!image) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  const versioned = new URL(request.url).searchParams.get("v") === String(image.updatedAt.getTime());
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.contentType,
      "Content-Length": String(image.data.length),
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
