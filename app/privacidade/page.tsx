// Página pública de privacidade, renderizada no servidor: descreve com
// precisão onde cada dado fica. Se o comportamento do app mudar, esta
// página precisa mudar junto — ela é um compromisso, não um enfeite.
import type { Metadata } from 'next'
import Link from 'next/link'
import { SiteShell } from '../_components/site-shell.tsx'

export const metadata: Metadata = {
  title: 'Privacidade',
  description:
    'No Match Vagas, perfil, currículo e candidaturas ficam só no seu navegador. Entenda o que é enviado na busca de vagas e o que nunca sai do seu aparelho.',
  alternates: { canonical: '/privacidade' },
  openGraph: {
    title: 'Privacidade · Match Vagas',
    description:
      'Sem conta e sem banco de dados pessoal: seus dados ficam no seu navegador.',
    url: '/privacidade',
  },
}

export default function PrivacidadePage() {
  return (
    <SiteShell>
      <div className="site-page">
        <span className="site-eyebrow">Privacidade</span>
        <h1>Seus dados ficam no seu navegador</h1>
        <p>
          O Match Vagas não tem conta de usuário nem banco de dados com
          dados pessoais. Esta página explica, sem juridiquês, onde cada
          informação fica e o que sai do seu aparelho quando você busca
          vagas.
        </p>

        <h2>O que fica só no seu aparelho</h2>
        <ul>
          <li>
            <strong>Seu perfil e suas habilidades</strong>, salvos no
            armazenamento local do navegador.
          </li>
          <li>
            <strong>Seu currículo anexado</strong> e o texto extraído dele:
            a leitura do PDF acontece no seu navegador e o arquivo não é
            enviado para servidor nenhum.
          </li>
          <li>
            <strong>Suas candidaturas</strong>, etapas, anotações, vagas
            favoritas, comparações e plano de estudos.
          </li>
          <li>
            <strong>Suas preferências</strong> de acessibilidade e de busca.
          </li>
        </ul>
        <p>
          Como esses dados moram no navegador, limpar os dados do site ou
          trocar de aparelho sem exportar o backup apaga tudo. O app oferece
          exportação e importação de backup justamente para você controlar
          essa cópia.
        </p>

        <h2>O que sai do seu aparelho na busca</h2>
        <p>
          Para buscar vagas, o app consulta fontes públicas de vagas. O que
          viaja nessa consulta é apenas o <strong>cargo e o local</strong>{' '}
          que você digitou na busca — nunca seu perfil, seu currículo ou
          suas candidaturas. Algumas fontes são consultadas por meio de
          funções no servidor do próprio Match Vagas, que só repassam a
          consulta e guardam as credenciais dessas fontes longe do
          navegador.
        </p>
        <p>
          A nota de compatibilidade é calculada no seu navegador, a partir
          das vagas recebidas e do seu perfil local. Nenhuma IA externa
          recebe seus dados para isso.
        </p>

        <h2>IA local e o download do modelo</h2>
        <p>
          Os recursos de IA do Match Vagas — carta de apresentação, análise
          de vaga e leitura de currículo — rodam{' '}
          <strong>no seu próprio aparelho</strong>, com um modelo pequeno
          que o navegador baixa do{' '}
          <a href="https://huggingface.co">Hugging Face</a> na primeira vez
          que você ativa o recurso. Esse download tem cerca de 460 MB, fica
          guardado em cache no seu navegador para não baixar de novo e é o
          único momento em que o recurso fala com um servidor externo: o
          que viaja é o pedido do modelo, nunca o seu perfil, o seu
          currículo ou os textos gerados. Se você nunca ativar a IA, esse
          download nunca acontece.
        </p>

        <h2>O que o Match Vagas não faz</h2>
        <ul>
          <li>Não cria conta nem pede senha.</li>
          <li>
            Não usa cookies nem ferramenta de analytics: ninguém mede o que
            você faz aqui dentro, por isso também não há banner de
            consentimento para aceitar.
          </li>
          <li>Não vende nem compartilha seus dados pessoais.</li>
          <li>
            Não envia seu currículo para empresas: candidatar-se continua
            sendo uma ação sua, no site de cada vaga.
          </li>
        </ul>

        <h2>Quem faz</h2>
        <p>
          O Match Vagas é um projeto de{' '}
          <a href="https://github.com/larissakcarvalho">Larissa Carvalho</a>,
          desenvolvedora full stack júnior de Jaguaruana/CE. Dúvidas sobre
          privacidade podem ser enviadas pelo GitHub do projeto.
        </p>

        <p>
          <Link href="/app">Abrir o Match Vagas</Link>
          {' · '}
          <Link href="/como-funciona">Como funciona</Link>
        </p>
      </div>
    </SiteShell>
  )
}
