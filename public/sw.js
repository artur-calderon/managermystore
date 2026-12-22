/*
  Service worker do PWA.

  Guarda só a página de "sem conexão". Pedidos, mesas e caixa sempre vêm da rede: dados antigos
  enganariam a equipe, e o aparelho pode ser compartilhado entre usuários com permissões diferentes.

  Ao alterar `offline.html`, mude a versão do cache.
*/
const CACHE = "mms-offline-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith("mms-offline-") && key !== CACHE).map((key) => caches.delete(key)),
      );
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  // Só a abertura de páginas. Server Actions, imagens e demais requisições seguem direto para a rede.
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;

  event.respondWith(
    (async () => {
      try {
        return (await event.preloadResponse) || (await fetch(event.request));
      } catch {
        return (await caches.match(OFFLINE_URL)) || Response.error();
      }
    })(),
  );
});
