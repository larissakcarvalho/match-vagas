// Registra o service worker do PWA (public/sw.js) no layout do Next.
//
// Antes o registro só existia na entrada antiga do Vite (src/main.tsx),
// que a produção em Next nunca executa — o manifesto existia, mas
// offline/instalação completa não funcionava. Só em produção: em dev o
// cache atrapalharia ver o código novo. Se o registro falhar, o app
// continua funcionando normalmente, só sem offline.
'use client'

import { useEffect } from 'react'

export default function RegistrarServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Sem service worker o app continua funcionando normalmente.
    })
  }, [])

  return null
}
