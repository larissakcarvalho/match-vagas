// Metadados da rota do app (/app). A ferramenta em si não precisa ser
// indexada — quem deve aparecer na busca são as páginas públicas — mas
// o cartão de compartilhamento continua o mesmo do site.
import type { Metadata } from 'next'
import type { ReactNode } from 'react'

export const metadata: Metadata = {
  title: 'Abrir o app',
  description:
    'Busque vagas em 11 fontes, veja a compatibilidade com seu perfil e acompanhe suas candidaturas. Seus dados ficam só no seu navegador.',
  alternates: { canonical: '/app' },
  robots: { index: false, follow: true },
  openGraph: {
    title: 'Match Vagas — vagas que combinam com você',
    url: '/app',
  },
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return children
}
