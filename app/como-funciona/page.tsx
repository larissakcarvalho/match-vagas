// Página pública "Como funciona", renderizada no servidor: explica o
// fluxo do app para quem chegou agora, sem prometer nada que o app não
// faça hoje.
import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteShell } from '../_components/site-shell.tsx'

export const metadata: Metadata = {
  title: 'Como funciona',
  description:
    'Entenda como o Match Vagas busca vagas em 12 fontes, calcula a compatibilidade com o seu perfil sem nota inventada e ajuda a acompanhar suas candidaturas.',
  alternates: { canonical: '/como-funciona' },
  openGraph: {
    title: 'Como funciona · Match Vagas',
    description:
      'Do perfil à candidatura acompanhada: busca em 12 fontes, compatibilidade explicada e plano de estudos.',
    url: '/como-funciona',
  },
}

export default function ComoFuncionaPage() {
  return (
    <SiteShell>
      <div className="site-page">
        <span className="site-eyebrow">Como funciona</span>
        <h1>Do perfil à candidatura, sem se perder no caminho</h1>
        <p>
          O Match Vagas junta três coisas que normalmente ficam espalhadas:
          a busca de vagas, a comparação com o seu perfil e o acompanhamento
          das candidaturas. Tudo roda no seu navegador.
        </p>
      </div>

      <div className="site-grid">
        <article className="site-card">
          <span className="site-step-number" aria-hidden="true">
            1
          </span>
          <h2>Monte seu perfil</h2>
          <p>
            Informe suas habilidades ou anexe seu currículo: o app lê o
            arquivo no seu navegador, sugere as habilidades encontradas e
            você confirma o que entra. Também dá para importar seus dados
            do LinkedIn.
          </p>
        </article>
        <article className="site-card">
          <span className="site-step-number" aria-hidden="true">
            2
          </span>
          <h2>Busque em 12 fontes</h2>
          <p>
            Uma busca consulta 12 fontes públicas de vagas de uma vez. Você
            filtra por cargo, local, modalidade e data, e as vagas
            repetidas entre fontes são agrupadas para não poluir a lista.
          </p>
        </article>
        <article className="site-card">
          <span className="site-step-number" aria-hidden="true">
            3
          </span>
          <h2>Veja a compatibilidade</h2>
          <p>
            Cada vaga mostra o quanto combina com o seu perfil e quais
            habilidades você já tem ou ainda faltam. Sem informação
            suficiente para calcular, o app avisa — nota inventada, nunca.
          </p>
        </article>
        <article className="site-card">
          <span className="site-step-number" aria-hidden="true">
            4
          </span>
          <h2>Compare e se candidate</h2>
          <p>
            Compare até três vagas lado a lado, gere uma carta de
            apresentação a partir do seu perfil e registre a candidatura
            para acompanhar as etapas sem depender de planilha.
          </p>
        </article>
        <article className="site-card">
          <span className="site-step-number" aria-hidden="true">
            5
          </span>
          <h2>Acompanhe e estude</h2>
          <p>
            A área de acompanhamento mostra suas candidaturas, lembretes e
            um plano de estudos ordenado pelas habilidades que mais
            aparecem nas vagas que combinam com você.
          </p>
        </article>
        <article className="site-card">
          <span className="site-step-number" aria-hidden="true">
            6
          </span>
          <h2>Leve seus dados com você</h2>
          <p>
            Como tudo fica no seu navegador, você pode exportar um backup
            do perfil e das candidaturas e importar em outro aparelho
            quando quiser. Nenhuma conta é criada no caminho.
          </p>
        </article>
      </div>

      <section className="site-cta-band">
        <h2>Quer testar com o seu perfil?</h2>
        <p>
          Leva poucos minutos para montar o perfil e ver a primeira lista
          de vagas ordenada pela compatibilidade com você.
        </p>
        <Link className="site-button" href="/app">
          Abrir o Match Vagas
        </Link>
      </section>
    </SiteShell>
  )
}
