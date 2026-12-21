// Dados do modo demonstração (/demo): um retrato fictício e fechado do
// Match Vagas para quem quer conhecer o produto antes de montar o
// próprio perfil — por exemplo, uma pessoa recrutadora avaliando o
// projeto.
//
// Por que um módulo separado, sem reaproveitar o estado do app real:
// a demonstração não pode ler nem escrever perfil, currículo ou
// candidaturas de quem visita. Por isso este arquivo não importa
// nenhum módulo de persistência (profile.ts, applications.ts,
// resumeStorage.ts...) e não toca em localStorage/IndexedDB: os dados
// abaixo vivem só na memória da página e somem ao sair. As chaves
// legadas trilha-de-vagas.* continuam existindo apenas para os dados
// reais, intocadas.
//
// As notas de compatibilidade também não são números escritos à mão:
// elas são calculadas pelo mesmo matchJob do app real, a partir do
// perfil e das vagas fictícias abaixo. Assim a demonstração mostra o
// comportamento verdadeiro do cálculo — inclusive o caso "sem dados",
// em que nenhuma nota é inventada — sem fingir que vaga ou empresa de
// exemplo é uma oportunidade real.
import { matchJob } from './match.ts'
import { buildStudyPlan } from './studyPlan.ts'
import type { StudyPlanItem } from './studyPlan.ts'
import type {
  ApplicationStatusId,
  MatchResult,
  Profile,
} from './types.ts'

// Perfil fictício: nome genérico de propósito, para nunca ser
// confundido com a autora do projeto nem com quem está visitando.
export const DEMO_PROFILE_NAME = 'Pessoa de exemplo'

export const DEMO_PROFILE: Profile = {
  skills: [
    'html',
    'css',
    'javascript',
    'react',
    'nodejs',
    'rest-api',
    'mysql',
    'git',
    'technical-support',
    'customer-support',
  ],
  desiredRoles: ['Desenvolvedora Front-end', 'Desenvolvedora Full Stack'],
  // Sem LinkedIn: a demonstração não aponta para pessoa real nenhuma.
  linkedinUrl: '',
}

// Vaga fictícia da demonstração. Não tem URL de propósito: não existe
// anúncio real para abrir, e um link inventado passaria impressão
// contrária. `description` é o texto que alimenta o matchJob, igual à
// descrição que uma fonte real entregaria.
export interface DemoJob {
  id: string
  title: string
  company: string
  location: string
  modality: string
  description: string
}

// Quatro vagas cobrem as quatro respostas possíveis do cálculo: alta,
// média, baixa e "sem dados para comparar". Empresa e título carregam
// o selo de exemplo no próprio texto, para a marcação sobreviver a
// qualquer recorte de tela.
export const DEMO_JOBS: DemoJob[] = [
  {
    id: 'demo-vaga-frontend',
    title: 'Desenvolvedora Front-end Júnior (exemplo)',
    company: 'Empresa Exemplo A (fictícia)',
    location: 'Remoto (exemplo)',
    modality: 'Remoto',
    description:
      'Vaga fictícia de demonstração. Requisitos de exemplo: HTML, CSS, React, TypeScript, Git e acessibilidade.',
  },
  {
    id: 'demo-vaga-fullstack',
    title: 'Desenvolvedora Full Stack Júnior (exemplo)',
    company: 'Empresa Exemplo B (fictícia)',
    location: 'Remoto (exemplo)',
    modality: 'Remoto',
    description:
      'Vaga fictícia de demonstração. Requisitos de exemplo: React, Node.js, API REST, MySQL, TypeScript, Docker e PostgreSQL.',
  },
  {
    id: 'demo-vaga-suporte',
    title: 'Analista de Suporte Técnico N1 (exemplo)',
    company: 'Empresa Exemplo C (fictícia)',
    location: 'Híbrido (exemplo)',
    modality: 'Híbrido',
    description:
      'Vaga fictícia de demonstração. Requisitos de exemplo: suporte técnico, atendimento ao cliente, Windows, CRM, redes de computadores, GLPI e ITIL.',
  },
  {
    id: 'demo-vaga-sem-dados',
    title: 'Analista de Operações (exemplo)',
    company: 'Empresa Exemplo D (fictícia)',
    location: 'Presencial (exemplo)',
    modality: 'Presencial',
    // Sem nenhuma habilidade do dicionário de propósito: é o caso em
    // que o app diz "sem dados" em vez de inventar uma nota.
    description:
      'Vaga fictícia de demonstração para pessoa organizada e proativa acompanhar rotinas internas e prazos da equipe.',
  },
]

// Candidatura fictícia do painel de acompanhamento. Datas viram texto
// relativo de exemplo ("há 3 dias") porque uma data fixa envelheceria
// e passaria a parecer registro real antigo.
export interface DemoApplication {
  id: string
  jobId: string
  title: string
  company: string
  status: ApplicationStatusId
  nextStep: string
  updatedLabel: string
}

export const DEMO_APPLICATIONS: DemoApplication[] = [
  {
    id: 'demo-candidatura-frontend',
    jobId: 'demo-vaga-frontend',
    title: 'Desenvolvedora Front-end Júnior (exemplo)',
    company: 'Empresa Exemplo A (fictícia)',
    status: 'interview',
    nextStep: 'Preparar entrevista (exemplo)',
    updatedLabel: 'Atualizada há 2 dias (exemplo)',
  },
  {
    id: 'demo-candidatura-fullstack',
    jobId: 'demo-vaga-fullstack',
    title: 'Desenvolvedora Full Stack Júnior (exemplo)',
    company: 'Empresa Exemplo B (fictícia)',
    status: 'applied',
    nextStep: 'Aguardar retorno (exemplo)',
    updatedLabel: 'Enviada há 5 dias (exemplo)',
  },
  {
    id: 'demo-candidatura-suporte',
    jobId: 'demo-vaga-suporte',
    title: 'Analista de Suporte Técnico N1 (exemplo)',
    company: 'Empresa Exemplo C (fictícia)',
    status: 'saved',
    nextStep: 'Revisar requisitos antes de enviar (exemplo)',
    updatedLabel: 'Salva há 1 dia (exemplo)',
  },
]

// Estado de uma visita à demonstração. Cada entrada cria cópias novas:
// mexer nos status ou acompanhar uma vaga de exemplo altera só esta
// cópia em memória, nunca as constantes do módulo — sair e voltar
// mostra a demonstração do zero, como na primeira vez.
export interface DemoState {
  profile: Profile
  jobs: DemoJob[]
  applications: DemoApplication[]
}

export function createDemoState(): DemoState {
  return {
    profile: {
      skills: [...DEMO_PROFILE.skills],
      desiredRoles: [...DEMO_PROFILE.desiredRoles],
      linkedinUrl: DEMO_PROFILE.linkedinUrl,
    },
    jobs: DEMO_JOBS.map((job) => ({ ...job })),
    applications: DEMO_APPLICATIONS.map((application) => ({
      ...application,
    })),
  }
}

// Compatibilidade de cada vaga de exemplo, calculada na hora pelo
// mesmo motor do app real (match.ts) — nenhum percentual mora nos
// dados acima.
export function getDemoMatches(
  state: DemoState,
): { job: DemoJob; match: MatchResult }[] {
  return state.jobs.map((job) => ({
    job,
    match: matchJob(state.profile, {
      title: job.title,
      description: job.description,
    }),
  }))
}

// Plano de estudos de exemplo: mesma agregação do app real
// (studyPlan.ts) sobre as lacunas das vagas fictícias.
export function getDemoStudyPlan(state: DemoState): StudyPlanItem[] {
  return buildStudyPlan(
    getDemoMatches(state).map(({ match }) => match),
    { limit: 5 },
  )
}

// Muda o status de uma candidatura de exemplo devolvendo uma lista
// nova (sem mutar a anterior), no mesmo espírito puro de
// applications.ts — mas sem persistir nada em lugar nenhum.
export function moveDemoApplication(
  applications: DemoApplication[],
  applicationId: string,
  status: ApplicationStatusId,
): DemoApplication[] {
  return applications.map((application) =>
    application.id === applicationId
      ? { ...application, status, updatedLabel: 'Atualizada agora (exemplo)' }
      : application,
  )
}

// "Acompanhar" uma vaga de exemplo: entra no painel fictício como
// "Para me candidatar". Se já estiver lá, devolve a lista como está,
// para o clique repetido não duplicar o cartão.
export function trackDemoJob(
  applications: DemoApplication[],
  job: DemoJob,
): DemoApplication[] {
  if (applications.some((application) => application.jobId === job.id)) {
    return applications
  }
  return [
    {
      id: `demo-candidatura-${job.id}`,
      jobId: job.id,
      title: job.title,
      company: job.company,
      status: 'saved',
      nextStep: 'Revisar requisitos antes de enviar (exemplo)',
      updatedLabel: 'Adicionada agora (exemplo)',
    },
    ...applications,
  ]
}
