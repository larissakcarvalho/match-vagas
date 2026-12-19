// Service worker do Match Vagas (PWA).
//
// Estratégia pensada para nunca servir versão velha do app:
// - Navegação (HTML): rede primeiro, guardando cópia da página visitada;
//   o cache só entra se estiver offline (a página pedida, ou o app em
//   /app, ou a página inicial, nessa ordem).
// - Arquivos com hash no nome (/_next/static/... no Next; /assets/...
//   era o caminho no Vite): cache primeiro, porque o nome muda a cada
//   deploy — um chunk antigo nunca é servido para uma página nova, e o
//   bug de "chunk 404 após deploy" não volta.
// - Todo o resto (APIs de vagas, /api/...): só rede, sem cache.
//
// O nome do cache subiu para v2 na migração para o Next: ao ativar, o
// cache antigo (com o HTML do Vite guardado em '/') é apagado.

const CACHE_NAME = 'match-vagas-v2'

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(url.pathname, copy))
          return response
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME)
          return (
            (await cache.match(url.pathname)) ??
            (await cache.match('/app')) ??
            (await cache.match('/'))
          )
        }),
    )
    return
  }

  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/assets/')
  ) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
            return response
          }),
      ),
    )
  }
})
