// Página pública da demonstração (/demo): porta de entrada para quem
// quer ver o Match Vagas funcionando antes de montar o próprio perfil
// — sem conta, sem cadastro e sem tocar nos dados de quem visita.
//
// A casca e os metadados são de servidor, como nas outras páginas
// públicas; a parte interativa (filtrar, acompanhar, mudar status)
// roda no navegador, só em memória, em demo-experience.tsx.
import type { Metadata } from 'next'
import { SiteShell } from '../_components/site-shell.tsx'
import { DemoExperience } from './demo-experience.tsx'

export const metadata: Metadata = {
  title: 'Demonstração com dados fictícios',
  description:
    'Veja o Match Vagas funcionando com perfil, vagas e candidaturas fictícias de exemplo: compatibilidade explicada, painel de acompanhamento e plano de estudos, sem cadastro e sem tocar nos seus dados.',
  alternates: { canonical: '/demo' },
  openGraph: {
    title: 'Demonstração · Match Vagas',
    description:
      'Conheça o Match Vagas com dados fictícios de exemplo, sem cadastro e sem tocar nos seus dados.',
    url: '/demo',
  },
}

export default function DemoPage() {
  return (
    <SiteShell>
      <section className="site-hero demo-hero">
        <span className="site-eyebrow">Demonstração</span>
        <h1>
          Veja o Match Vagas funcionando,{' '}
          <span className="site-highlight">com dados de exemplo</span>
        </h1>
        <p className="site-lead">
          Um perfil fictício, quatro vagas fictícias e um painel de
          candidaturas fictício — para conhecer o produto em minutos, sem
          montar perfil, sem cadastro e sem mexer em nenhum dado seu.
        </p>
      </section>
      <DemoExperience />
    </SiteShell>
  )
}
