// Ferramentas de carreira geradas localmente: carta de apresentação,
// preparação para entrevista, alerta de vagas novas, exportação em CSV
// e meta semanal. Tudo é lógica pura a partir do perfil e das vagas já
// carregadas — nenhuma IA externa, nenhuma requisição de rede e nenhum
// fato inventado sobre a pessoa: os textos usam só habilidades, cargos
// desejados e LinkedIn que ela mesma informou no perfil.

import { APPLICATION_STATUSES } from './applications.ts'
import { getSkillLabel } from './skills.ts'
import type {
  Application,
  Job,
  Profile,
  SeenJobsState,
} from './types.ts'

function listInPortuguese(items: (string | null | undefined)[] | null | undefined): string {
  const clean = [...new Set((items ?? []).filter(Boolean))] as string[]
  if (clean.length === 0) return ''
  if (clean.length === 1) return clean[0]!
  return `${clean.slice(0, -1).join(', ')} e ${clean[clean.length - 1]}`
}

function profileSkillLabels(
  profile: Partial<Profile> | null | undefined,
): string[] {
  return (profile?.skills ?? []).map((skill) => getSkillLabel(skill))
}

// Vaga no formato mínimo que os textos usam; a vaga completa (Job)
// satisfaz este tipo, e a interface pode passar só título e empresa.
export interface CareerJobLike {
  title?: string
  company?: string
}

// Compatibilidade no formato mínimo dos textos: rótulos que a pessoa
// tem e os que faltam. O MatchResult completo satisfaz este tipo.
export interface CareerMatchLike {
  have?: string[]
  missing?: string[]
}

export interface CoverLetterInput {
  profile?: Partial<Profile> | null
  job?: CareerJobLike | null
  match?: CareerMatchLike | null
}

export interface InterviewPrepInput {
  profile?: Partial<Profile> | null
  job?: CareerJobLike | null
  match?: CareerMatchLike | null
  projects?: unknown[]
}

export interface InterviewQuestion {
  question: string
  tip: string
}

export interface InterviewPrep {
  skillQuestions: InterviewQuestion[]
  classicQuestions: InterviewQuestion[]
  pitch: string
}

// Carta de apresentação pronta para editar e colar na candidatura.
// `job` é { title, company } e `match` é o resultado de matchJob (ou
// null): as habilidades citadas são as que ela tem E a vaga pede; sem
// match, usa as habilidades do perfil. Sem nome no perfil, a assinatura
// fica como marcador editável — nada é inventado.
export function buildCoverLetter({ profile, job, match }: CoverLetterInput = {}): string {
  const title = job?.title?.trim() || 'a vaga anunciada'
  const company = job?.company?.trim()
  const desiredRole = profile?.desiredRoles?.[0]?.trim()
  const have = match?.have ?? []
  const matchedSkills =
    have.length > 0 ? have : profileSkillLabels(profile)
  const skillsText = listInPortuguese(matchedSkills.slice(0, 6))

  const paragraphs = [
    company
      ? `Olá, equipe da ${company}!`
      : 'Olá!',
    `Me candidato à vaga de ${title}${company ? ` na ${company}` : ''}${
      desiredRole
        ? `, que combina com o meu objetivo de atuar como ${desiredRole}`
        : ''
    }.`,
  ]

  if (skillsText) {
    paragraphs.push(
      have.length > 0
        ? `Tenho experiência prática com ${skillsText}, habilidades que a vaga pede e que uso nos meus projetos.`
        : `Trabalho com ${skillsText} e sigo me desenvolvendo nessas tecnologias em projetos próprios.`,
    )
  }

  paragraphs.push(
    'Busco uma oportunidade para contribuir com a equipe, aprender com pessoas mais experientes e entregar com responsabilidade. Fico à disposição para uma conversa e para mostrar meus projetos.',
  )

  if (profile?.linkedinUrl) {
    paragraphs.push(`Meu LinkedIn: ${profile.linkedinUrl}`)
  }

  paragraphs.push('Atenciosamente,\n[seu nome]')

  return paragraphs.join('\n\n')
}

// Preparação para entrevista a partir das habilidades da vaga: o que ela
// tem vira pergunta de aprofundamento; o que falta vira pergunta com dica
// de resposta honesta (sem fingir experiência). O roteiro "fale sobre
// você" usa cargos desejados e habilidades do perfil; projetos só entram
// se forem passados explicitamente em `projects`.
export function buildInterviewPrep({ profile, job, match, projects = [] }: InterviewPrepInput = {}): InterviewPrep {
  const title = job?.title?.trim() || 'esta vaga'
  const company = job?.company?.trim()
  const have = match?.have ?? []
  const missing = match?.missing ?? []

  const skillQuestions = [
    ...have.slice(0, 4).map((skill) => ({
      question: `Como você já usou ${skill} na prática?`,
      tip: 'Conte um exemplo concreto: o problema, o que você fez e o resultado. Projeto pessoal vale — o importante é mostrar o raciocínio.',
    })),
    ...missing.slice(0, 3).map((skill) => ({
      question: `A vaga pede ${skill}. Qual é a sua experiência com isso?`,
      tip: `Seja honesta: diga que ainda está aprendendo ${skill}, conte o que já estudou ou testou e como pretende evoluir nas primeiras semanas. Honestidade com plano vale mais que exagero.`,
    })),
  ]

  const classicQuestions = [
    {
      question: 'Fale sobre você.',
      tip: 'Use o roteiro abaixo: objetivo, habilidades principais e um projeto. Dois minutos no máximo.',
    },
    {
      question: 'Conte sobre um projeto desafiador.',
      tip: 'Escolha um projeto seu, explique o desafio, suas decisões e o que aprendeu — inclusive o que faria diferente.',
    },
    {
      question: company
        ? `Por que você quer trabalhar na ${company}?`
        : 'Por que você quer esta vaga?',
      tip: 'Conecte a vaga com seu objetivo e com as habilidades que você já tem. Evite falar só de salário ou benefícios.',
    },
    {
      question: 'Você tem alguma pergunta para nós?',
      tip: 'Pergunte sobre a equipe, como é o dia a dia da função e quais são os próximos passos do processo.',
    },
  ]

  const desiredRole = profile?.desiredRoles?.[0]?.trim()
  const skillsText = listInPortuguese(profileSkillLabels(profile).slice(0, 5))
  const pitchParts = [
    desiredRole
      ? `Sou ${desiredRole} em início de carreira`
      : 'Estou em início de carreira na área de tecnologia',
  ]
  if (skillsText) pitchParts.push(`trabalho com ${skillsText}`)
  const cleanProjects = (projects ?? []).filter(
    (project): project is string =>
      typeof project === 'string' && project.trim() !== '',
  )
  if (cleanProjects.length > 0) {
    pitchParts.push(
      `e construí projetos como ${listInPortuguese(cleanProjects.slice(0, 3))}`,
    )
  }
  pitchParts.push(
    `e agora busco uma oportunidade como ${title}${company ? ` na ${company}` : ''} para contribuir e continuar evoluindo.`,
  )

  return {
    skillQuestions,
    classicQuestions,
    pitch: `${pitchParts.join(', ')}`,
  }
}

// --- Alerta de vagas novas ---------------------------------------------
// Guarda localmente os identificadores das vagas já vistas e a data da
// última visita. Na primeira visita nada é marcado como novo (seria a
// busca inteira); depois, vaga nunca vista — e publicada depois da
// última visita, quando a fonte informa a data — ganha o selo "Nova".

export const SEEN_JOBS_STORAGE_KEY = 'trilha-de-vagas.seen-jobs.v1'
// Teto do histórico de vagas vistas: sem ele, o localStorage cresceria para
// sempre. Ao passar do limite, as mais antigas saem (slice final em
// markNewJobs) — vaga vista há muito tempo voltar como "nova" é aceitável.
const MAX_SEEN_JOBS = 3000

// Identidade estável da vaga entre buscas: o link na fonte. É o que permite
// reconhecer "esta vaga eu já vi" mesmo que título/tags mudem um pouco.
export function jobIdentity(
  job: Pick<Job, 'id' | 'sourceUrl'> | null | undefined,
): string {
  return job?.sourceUrl || job?.id || ''
}

// Estado como pode estar salvo: conferido antes de usar, então os
// campos entram como unknown.
interface StoredSeenJobsState {
  seenIds?: unknown
  lastVisitAt?: unknown
  initialized?: unknown
}

export function parseSeenJobsState(value: unknown): SeenJobsState {
  try {
    const parsed: unknown =
      typeof value === 'string' ? JSON.parse(value) : value
    const candidate = parsed as StoredSeenJobsState | null
    if (
      candidate &&
      typeof candidate === 'object' &&
      Array.isArray(candidate.seenIds) &&
      candidate.seenIds.every((id) => typeof id === 'string')
    ) {
      return {
        seenIds: (candidate.seenIds as string[]).slice(-MAX_SEEN_JOBS),
        lastVisitAt:
          typeof candidate.lastVisitAt === 'string'
            ? candidate.lastVisitAt
            : null,
        initialized: candidate.initialized === true,
      }
    }
  } catch {
    // Estado corrompido volta ao início, sem quebrar o app.
  }
  return { seenIds: [], lastVisitAt: null, initialized: false }
}

// Armazenamento no formato mínimo usado aqui; o localStorage do
// navegador satisfaz, e os testes injetam um falso.
export interface CareerToolsStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function loadSeenJobsState(
  storage: CareerToolsStorage = globalThis.localStorage,
): SeenJobsState {
  try {
    return parseSeenJobsState(storage.getItem(SEEN_JOBS_STORAGE_KEY))
  } catch {
    return parseSeenJobsState(null)
  }
}

export function saveSeenJobsState(
  state: SeenJobsState,
  storage: CareerToolsStorage = globalThis.localStorage,
): void {
  try {
    storage.setItem(SEEN_JOBS_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Sem armazenamento o alerta só não persiste; a busca segue normal.
  }
}

export interface MarkedJob {
  job: Job
  isNew: boolean
}

export interface MarkNewJobsResult {
  marked: MarkedJob[]
  newCount: number
  nextState: SeenJobsState
}

// Marca as vagas novas e devolve o estado atualizado para guardar.
export function markNewJobs(
  jobs: Job[] | null | undefined,
  state: unknown,
  now: Date = new Date(),
): MarkNewJobsResult {
  const current = parseSeenJobsState(state)
  const seen = new Set(current.seenIds)
  const lastVisit = current.lastVisitAt
    ? new Date(current.lastVisitAt).getTime()
    : null

  const marked = (jobs ?? []).map((job) => {
    const identity = jobIdentity(job)
    const posted = job?.postedAt ? new Date(job.postedAt).getTime() : null
    const publishedAfterVisit =
      posted === null || Number.isNaN(posted) || lastVisit === null
        ? true
        : posted > lastVisit
    const isNew =
      current.initialized &&
      identity !== '' &&
      !seen.has(identity) &&
      publishedAfterVisit
    return { job, isNew }
  })

  const nextSeen = [...current.seenIds]
  for (const job of jobs ?? []) {
    const identity = jobIdentity(job)
    if (identity && !seen.has(identity)) {
      seen.add(identity)
      nextSeen.push(identity)
    }
  }

  return {
    marked,
    newCount: marked.filter((item) => item.isNew).length,
    nextState: {
      seenIds: nextSeen.slice(-MAX_SEEN_JOBS),
      lastVisitAt: now.toISOString(),
      initialized: true,
    },
  }
}

// --- Exportação em CSV --------------------------------------------------

// Escapa a célula no padrão CSV (RFC 4180): aspas só quando há vírgula,
// aspas ou quebra de linha, e aspas internas duplicadas. Sem isso, uma
// anotação com vírgula quebraria as colunas da planilha.
function csvCell(value: unknown): string {
  const text = String(value ?? '')
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

// Candidaturas em CSV (separador vírgula, aspas escapadas no padrão).
// `scoreById` é um Map opcional id -> nota de compatibilidade.
export function applicationsToCsv(
  applications: Application[] | null | undefined,
  scoreById: Map<string, number | null> = new Map(),
): string {
  const header = [
    'Empresa',
    'Cargo',
    'Status',
    'Data da candidatura',
    'Link',
    'Compatibilidade (%)',
    'Anotações',
  ]
  const rows = (applications ?? []).map((application) => {
    const statusLabel =
      APPLICATION_STATUSES.find((status) => status.id === application.status)
        ?.label ?? application.status
    const score = scoreById?.get?.(application.id)
    return [
      application.company,
      application.title,
      statusLabel,
      application.appliedAt || '',
      application.url || '',
      typeof score === 'number' ? score : '',
      application.notes || '',
    ]
      .map(csvCell)
      .join(',')
  })
  return [header.map(csvCell).join(','), ...rows].join('\n')
}

export function applicationsCsvFileName(date: Date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `match-vagas-candidaturas-${day}.csv`
}

// --- Meta semanal -------------------------------------------------------

export const WEEKLY_GOAL_STORAGE_KEY = 'trilha-de-vagas.weekly-goal.v1'
export const DEFAULT_WEEKLY_GOAL = 10

export function parseWeeklyGoal(value: unknown): number {
  const goal = Number(value)
  if (!Number.isFinite(goal)) return DEFAULT_WEEKLY_GOAL
  return Math.min(100, Math.max(1, Math.round(goal)))
}

export function loadWeeklyGoal(
  storage: CareerToolsStorage = globalThis.localStorage,
): number {
  try {
    return parseWeeklyGoal(storage.getItem(WEEKLY_GOAL_STORAGE_KEY))
  } catch {
    return DEFAULT_WEEKLY_GOAL
  }
}

export function saveWeeklyGoal(
  goal: unknown,
  storage: CareerToolsStorage = globalThis.localStorage,
): number {
  const normalized = parseWeeklyGoal(goal)
  try {
    storage.setItem(WEEKLY_GOAL_STORAGE_KEY, String(normalized))
  } catch {
    // Sem armazenamento a meta vale só nesta sessão.
  }
  return normalized
}

// Segunda-feira (início) e domingo (fim) da semana da data, em horário
// local — a meta é da rotina da pessoa, não do UTC.
export interface WeekRange {
  start: Date
  end: Date
}

export function getWeekRange(now: Date = new Date()): WeekRange {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const day = start.getDay() || 7
  start.setDate(start.getDate() - (day - 1))
  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  return { start, end }
}

// Progresso da meta: conta candidaturas criadas ou enviadas nesta semana
// (data da candidatura quando informada; senão, data de criação).
export interface WeeklyGoalProgress {
  count: number
  goal: number
  remaining: number
  percent: number
  reached: boolean
  weekStart: Date
  weekEnd: Date
}

export function getWeeklyGoalProgress(
  applications: Application[] | null | undefined,
  goal: unknown,
  now: Date = new Date(),
): WeeklyGoalProgress {
  const normalizedGoal = parseWeeklyGoal(goal)
  const { start, end } = getWeekRange(now)

  const count = (applications ?? []).filter((application) => {
    const reference = application.appliedAt
      ? new Date(`${application.appliedAt}T12:00:00`)
      : new Date(application.createdAt)
    return (
      !Number.isNaN(reference.getTime()) &&
      reference >= start &&
      reference < end
    )
  }).length

  return {
    count,
    goal: normalizedGoal,
    remaining: Math.max(0, normalizedGoal - count),
    percent: Math.min(100, Math.round((count / normalizedGoal) * 100)),
    reached: count >= normalizedGoal,
    weekStart: start,
    weekEnd: new Date(end.getTime() - 1),
  }
}
