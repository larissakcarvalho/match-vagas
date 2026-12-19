// Ponto de entrada do app: monta o React na div#root do index.html.
// StrictMode só afeta o desenvolvimento (renderiza duas vezes para expor
// efeitos colaterais indevidos); em produção não muda nada para quem usa.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// A div#root está no index.html; a conferência é só para o TypeScript
// saber que o elemento existe antes de montar o app nele.
const rootElement = document.getElementById('root')
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

// PWA: registra o service worker só em produção. Ele usa rede primeiro
// para a página, então um deploy novo aparece na hora (sem chunk velho).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Sem service worker o app continua funcionando normalmente.
    })
  })
}
