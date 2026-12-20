// Página 404 própria: quem chega por um link quebrado ou digitado
// errado cai numa página com a identidade do site e o caminho de
// volta, em vez do erro genérico do Next.js. Componente de servidor,
// só texto e links, reaproveitando a casca das páginas públicas.
import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteShell } from './_components/site-shell.tsx'

export const metadata: Metadata = {
  title: 'Página não encontrada',
  description:
    'Esta página não existe no Match Vagas. Volte para a página inicial ou abra o app para buscar vagas.',
  // Erro não é conteúdo: fora do índice de busca.
  robots: { index: false, follow: false },
}

export default function NotFoundPage() {
  return (
    <SiteShell>
      <div className="site-page">
        <span className="site-eyebrow">Erro 404</span>
        <h1>Esta página não existe</h1>
        <p>
          O endereço pode ter sido digitado errado ou a página pode ter
          mudado de lugar. Suas vagas, seu perfil e suas candidaturas
          continuam salvos no seu navegador, do mesmo jeito.
        </p>
        <div className="site-actions">
          <Link className="site-button" href="/app">
            Abrir o Match Vagas
          </Link>
          <Link className="site-button-secondary" href="/">
            Voltar para a página inicial
          </Link>
        </div>
      </div>
    </SiteShell>
  )
}
