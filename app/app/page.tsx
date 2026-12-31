// Rota do app (/app): monta a interface atual (src/App.tsx) somente no
// navegador, sem renderização no servidor.
//
// Por quê: o app lê perfil, candidaturas e preferências do
// localStorage/IndexedDB já na abertura. Renderizar no servidor não
// traria ganho (os dados pessoais nunca vão para lá, por privacidade) e
// criaria risco de divergência entre o HTML do servidor e o primeiro
// desenho no navegador. Com ssr desligado, o comportamento é o mesmo
// de quando o app era servido pelo Vite.
'use client'

import dynamic from 'next/dynamic'
import ErrorBoundary from '../../src/ErrorBoundary'

const MatchVagasApp = dynamic(() => import('../../src/App.tsx'), {
  ssr: false,
  loading: () => (
    <div className="app-loading" role="status">
      Carregando o Match Vagas…
    </div>
  ),
})

export default function AppPage() {
  // A fronteira de erro segura uma quebra de renderização da
  // interface sem derrubar a rota inteira para uma tela branca.
  return (
    <ErrorBoundary>
      <MatchVagasApp />
    </ErrorBoundary>
  )
}
