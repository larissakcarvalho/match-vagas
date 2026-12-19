// Registro do service worker (PWA), montado no layout raiz para valer
// tanto nas páginas públicas quanto em /app — assim dá para instalar o
// app a partir da página inicial, e ele abre direto em /app (start_url
// do manifest).
//
// Só em produção, como já era no Vite: em desenvolvimento, service
// worker atrapalha mais do que ajuda. Ele usa rede primeiro para a
// página, então um deploy novo aparece na hora (sem chunk velho).
'use client'

import { useEffect } from 'react'

export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator)) return

    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Sem service worker o app continua funcionando normalmente.
    })
  }, [])

  return null
}
