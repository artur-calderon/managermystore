import type { Metadata } from "next";

import { getStorefront } from "@/modules/tenancy/service";

/** Quem instala o cardápio digital instala a loja, não o painel da equipe. */
export async function generateMetadata({ params }: LayoutProps<"/loja/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const store = await getStorefront(slug);
  if (!store) return { manifest: null };

  return {
    manifest: `/loja/${store.slug}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: store.name, statusBarStyle: "default" },
  };
}

export default function StoreLayout({ children }: LayoutProps<"/loja/[slug]">) {
  return children;
}
