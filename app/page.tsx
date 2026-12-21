// Página inicial pública (landing), renderizada no servidor: é a porta
// de entrada para quem chega pelo link compartilhado e ainda não conhece
// o projeto. O app em si continua client-side em /app, com os dados só
// no navegador de quem usa.
import Link from 'next/link'
import { SiteShell } from './_components/site-shell.tsx'

// Dados estruturados: só fatos do projeto, sem avaliação inventada.
// Mesmo conteúdo que já existia no index.html do Vite.
const JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Match Vagas',
  url: 'https://match-vagas-tau.vercel.app/',
  description:
    'Busque vagas em 14 fontes públicas, veja a compatibilidade com seu perfil sem nota inventada e acompanhe suas candidaturas. Seus dados ficam só no seu navegador.',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Any',
  inLanguage: 'pt-BR',
  author: {
    '@type': 'Person',
    name: 'Larissa Carvalho',
    url: 'https://github.com/larissakcarvalho',
  },
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'BRL',
  },
}

export default function HomePage() {
  return (
    <SiteShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <section className="site-hero">
        <span className="site-eyebrow">Busca de vagas com compatibilidade</span>
        <h1>
          Vagas que <span className="site-highlight">combinam com você</span>,
          sem nota inventada
        </h1>
        <p className="site-lead">
          Pesquise vagas reais em 14 fontes públicas, compare cada
          oportunidade com o seu perfil e acompanhe suas candidaturas em um
          só lugar. Sem conta, sem cadastro: seu perfil, seu currículo e
          suas candidaturas ficam só no seu navegador.
        </p>
        <div className="site-actions">
          <Link className="site-button" href="/app">
            Buscar vagas agora
          </Link>
          <Link className="site-button-secondary" href="/demo">
            Ver demonstração
          </Link>
          <Link className="site-button-secondary" href="/como-funciona">
            Como funciona
          </Link>
        </div>
        <ul className="site-proof">
          <li>
            <strong>14 fontes</strong> de vagas e freelance
          </li>
          <li>
            Score <strong>sem nota inventada</strong>
          </li>
          <li>
            Dados <strong>só no seu navegador</strong>
          </li>
          <li>
            <strong>Sem IA externa</strong>
          </li>
        </ul>
      </section>

      <h2 className="site-section-title">Por que usar o Match Vagas</h2>
      <p className="site-section-lead">
        Procurar vaga espalha a gente por dezenas de sites, cada um com uma
        conta e uma caixa de entrada nova. Aqui a busca, a comparação e o
        acompanhamento moram juntos — e continuam seus.
      </p>
      <div className="site-grid">
        <article className="site-card">
          <h3>Compatibilidade explicada</h3>
          <p>
            Cada vaga recebe uma nota de compatibilidade calculada a partir
            das habilidades do seu perfil e do que a vaga pede. Quando não
            há informação suficiente, o app diz isso em vez de inventar uma
            nota.
          </p>
        </article>
        <article className="site-card">
          <h3>Currículo que vira perfil</h3>
          <p>
            Anexe seu currículo e o app sugere as habilidades encontradas
            para você confirmar. A leitura acontece no seu navegador: o
            arquivo não é enviado para servidor nenhum.
          </p>
        </article>
        <article className="site-card">
          <h3>Candidaturas acompanhadas</h3>
          <p>
            Registre onde se candidatou, em que etapa está e o que falta
            fazer, com comparador de vagas e um plano de estudos a partir
            das habilidades que mais aparecem nas vagas que você quer.
          </p>
        </article>
        <article className="site-card">
          <h3>Privacidade por desenho</h3>
          <p>
            Não há conta nem banco de dados com seus dados pessoais. Perfil,
            currículo e candidaturas ficam salvos localmente, com backup
            exportável quando você quiser levar tudo para outro aparelho.
          </p>
        </article>
      </div>

      <section className="site-cta-band">
        <h2>Pronto para ver o que combina com você?</h2>
        <p>
          Monte seu perfil em minutos, busque nas 14 fontes e deixe a
          compatibilidade separar o que vale a sua candidatura.
        </p>
        <div className="site-actions">
          <Link className="site-button" href="/app">
            Abrir o Match Vagas
          </Link>
          <Link className="site-button-secondary" href="/demo">
            Ver a demonstração com dados fictícios
          </Link>
        </div>
      </section>
    </SiteShell>
  )
}
