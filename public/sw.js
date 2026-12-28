// Service worker do Match Vagas (PWA), registrado pelo layout do Next
// (app/_components/registrar-sw.tsx) só em produção.
//
// Estratégia pensada para nunca servir versão velha do app:
// - Navegação (HTML): rede primeiro; guarda cópia só de resposta ok e
//   sob a própria URL (antes tudo caía na chave "/" e uma visita a
//   /p#perfil ou a um 404 sobrescrevia a home guardada). Offline,
//   serve a página pedida e, se ela nunca foi vista, a home.
// - Chunks do Next (/_next/static/, nome com hash): cache primeiro,
//   porque o nome muda a cada deploy — chunk antigo nunca é servido
//   para página nova, e o "chunk 404 após deploy" não volta.
// - APIs (/api/...): só rede, sem cache (vaga velha não volta offline).
// - Demais arquivos da própria origem (ícones, manifesto): rede
//   primeiro, cache como reserva, só guardando resposta ok.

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
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => {})
          }
          return response
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME)
          return (await cache.match(request)) ?? cache.match('/')
        }),
    )
    return
  }

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone()
              caches
                .open(CACHE_NAME)
                .then((cache) => cache.put(request, copy))
                .catch(() => {})
            }
            return response
          }),
      ),
    )
    return
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, copy))
            .catch(() => {})
        }
        return response
      })
      .catch(() => caches.match(request)),
  )
})
