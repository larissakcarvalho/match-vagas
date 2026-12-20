// Modelo e persistência das candidaturas acompanhadas pela pessoa.
//
// As funções daqui são puras: recebem a candidatura, devolvem uma nova (sem
// mutar a original), o que mantém o estado do React previsível. A
// persistência é só localStorage — nenhum dado sai do navegador — e todo
// registro carregado/importado passa pela mesma validação
// (isValidApplication), com campos novos sempre opcionais para dados
// salvos por versões antigas continuarem válidos.
import {
  isValidResumeReference,
  normalizeResumeReference,
} from './resume.ts'
import type {
  Application,
  ApplicationStatus,
  ApplicationStatusId,
  TimelineEvent,
  TimelineEventType,
} from './types.ts'

// A chave mantém o nome antigo do app (Trilha de Vagas) por
// compatibilidade: renomear apagaria os dados já salvos no navegador.
export const STORAGE_KEY = 'trilha-de-vagas.applications.v1'

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  { id: 'saved', label: 'Para me candidatar' },
  { id: 'applied', label: 'Candidatura enviada' },
  { id: 'screening', label: 'Em análise' },
  { id: 'test', label: 'Teste' },
  { id: 'interview', label: 'Entrevista' },
  { id: 'answered', label: 'Resposta recebida' },
  { id: 'offer', label: 'Oferta' },
  { id: 'closed', label: 'Encerrada' },
]

const validStatusIds = new Set(
  APPLICATION_STATUSES.map((status) => status.id),
)

// Linha do tempo da candidatura: eventos com data guardados junto do
// registro (criada, status mudou, anotação manual). Candidaturas antigas
// não têm o campo e continuam válidas; a interface sintetiza o evento
// inicial a partir das datas que já existem (ensureApplicationEvents).
export const TIMELINE_EVENT_TYPES: TimelineEventType[] = [
  'created',
  'status',
  'note',
]

export function isValidTimelineEvent(
  event: unknown,
): event is TimelineEvent {
  const candidate = event as Partial<TimelineEvent> | null
  return (
    candidate !== null &&
    typeof candidate === 'object' &&
    typeof candidate.id === 'string' &&
    TIMELINE_EVENT_TYPES.includes(candidate.type as TimelineEventType) &&
    typeof candidate.at === 'string' &&
    !Number.isNaN(new Date(candidate.at).getTime()) &&
    (candidate.text === undefined || typeof candidate.text === 'string') &&
    (candidate.from === undefined ||
      validStatusIds.has(candidate.from)) &&
    (candidate.to === undefined || validStatusIds.has(candidate.to))
  )
}

export interface TimelineEventOptions {
  id?: string
  at?: string
  text?: string
  from?: ApplicationStatusId
  to?: ApplicationStatusId
}

export function createTimelineEvent(
  type: TimelineEventType,
  {
    id = globalThis.crypto.randomUUID(),
    at = new Date().toISOString(),
    text,
    from,
    to,
  }: TimelineEventOptions = {},
): TimelineEvent {
  return {
    id,
    type,
    at,
    ...(text ? { text } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  }
}

// Eventos da candidatura, sintetizando o inicial para registros antigos
// sem linha do tempo (a partir da criação e da data de candidatura).
export function ensureApplicationEvents(
  application: Application,
): TimelineEvent[] {
  if (Array.isArray(application?.events) && application.events.length > 0) {
    return [...application.events].sort((a, b) => a.at.localeCompare(b.at))
  }
  const events = [
    createTimelineEvent('created', {
      id: `${application.id}-created`,
      at: application.createdAt,
      to: application.status,
    }),
  ]
  if (application.appliedAt) {
    events.push(
      createTimelineEvent('note', {
        id: `${application.id}-applied`,
        at: `${application.appliedAt}T12:00:00.000Z`,
        text: 'Data de candidatura registrada.',
      }),
    )
  }
  return events.sort((a, b) => a.at.localeCompare(b.at))
}

// Acrescenta um evento e atualiza o updatedAt da candidatura.
export function appendApplicationEvent(
  application: Application,
  event: TimelineEvent,
  now: Date = new Date(),
): Application {
  return {
    ...application,
    events: [...ensureApplicationEvents(application), event],
    updatedAt: now.toISOString(),
  }
}

// Muda o status registrando o evento na linha do tempo. Sem mudança de
// status, devolve a candidatura como está.
export function changeApplicationStatus(
  application: Application,
  status: ApplicationStatusId,
  now: Date = new Date(),
): Application {
  if (!validStatusIds.has(status) || application.status === status) {
    return application
  }
  return appendApplicationEvent(
    { ...application, status },
    createTimelineEvent('status', {
      at: now.toISOString(),
      from: application.status,
      to: status,
    }),
    now,
  )
}

// Anotação manual na linha do tempo (texto vazio é ignorado).
export function addApplicationNote(
  application: Application,
  text: unknown,
  now: Date = new Date(),
): Application {
  const trimmed = String(text ?? '').trim()
  if (!trimmed) return application
  return appendApplicationEvent(
    application,
    createTimelineEvent('note', { at: now.toISOString(), text: trimmed }),
    now,
  )
}

// Exportada para o backup (backup.ts) validar registros importados com a
// mesma regra usada ao carregar os dados salvos.
export function isValidApplication(
  application: unknown,
): application is Application {
  const candidate = application as Partial<Application> | null
  return (
    candidate !== null &&
    typeof candidate === 'object' &&
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.company === 'string' &&
    validStatusIds.has(candidate.status as ApplicationStatusId) &&
    typeof candidate.appliedAt === 'string' &&
    typeof candidate.url === 'string' &&
    typeof candidate.notes === 'string' &&
    // Descrição da vaga é opcional: candidaturas salvas antes da Fase 3
    // não têm o campo e continuam válidas.
    (candidate.description === undefined ||
      typeof candidate.description === 'string') &&
    // Currículo usado é opcional: candidaturas salvas antes da Fase 2
    // não têm o campo e continuam válidas.
    isValidResumeReference(candidate.resume) &&
    // Linha do tempo é opcional: candidaturas antigas não têm o campo.
    (candidate.events === undefined ||
      (Array.isArray(candidate.events) &&
        candidate.events.every(isValidTimelineEvent))) &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  )
}

// Cria ou edita uma candidatura validando a entrada com mensagens em pt-BR
// prontas para a tela. É a única porta de entrada de registro novo, então a
// validação mora aqui e não espalhada pela interface.
// Campos do formulário de candidatura, como a interface os entrega;
// createApplication valida e normaliza antes de virar Application.
export interface ApplicationFields {
  title: string
  company: string
  status: ApplicationStatusId
  appliedAt: string
  url: string
  notes: string
  description?: unknown
  resume?: unknown
  events?: unknown
}

export interface CreateApplicationOptions {
  id?: string
  now?: Date
  createdAt?: string
}

export function createApplication(
  fields: ApplicationFields,
  {
    id = globalThis.crypto.randomUUID(),
    now = new Date(),
    createdAt = now.toISOString(),
  }: CreateApplicationOptions = {},
): Application {
  const title = fields.title.trim()
  const company = fields.company.trim()
  const status = fields.status
  const appliedAt = fields.appliedAt.trim()
  const url = fields.url.trim()
  const notes = fields.notes.trim()
  const description =
    typeof fields.description === 'string' ? fields.description.trim() : ''

  if (!title || !company) {
    throw new Error('Preencha o cargo e o nome da empresa.')
  }
  if (!validStatusIds.has(status)) {
    throw new Error('Escolha um status válido.')
  }
  if (appliedAt && !/^\d{4}-\d{2}-\d{2}$/.test(appliedAt)) {
    throw new Error('Informe uma data de candidatura válida.')
  }
  if (url && !/^https?:\/\/\S+$/i.test(url)) {
    throw new Error('O link da vaga precisa começar com http:// ou https://.')
  }

  const resume = normalizeResumeReference(fields.resume)
  // Ao editar, os eventos existentes são preservados; candidatura nova
  // nasce com o evento de criação na linha do tempo.
  const events =
    Array.isArray(fields.events) && fields.events.length > 0
      ? fields.events.filter(isValidTimelineEvent)
      : [
          createTimelineEvent('created', {
            at: createdAt,
            to: status,
          }),
        ]

  return {
    id,
    title,
    company,
    status,
    appliedAt,
    url,
    notes,
    ...(description ? { description } : {}),
    ...(resume ? { resume } : {}),
    events,
    createdAt,
    updatedAt: now.toISOString(),
  }
}

export function filterApplications(
  applications: Application[],
  query: string = '',
  status: ApplicationStatusId | 'all' = 'all',
): Application[] {
  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR')

  return applications.filter((application) => {
    const matchesStatus = status === 'all' || application.status === status
    const searchableText = [
      application.title,
      application.company,
      application.notes,
      application.description,
      application.resume?.name,
      APPLICATION_STATUSES.find((item) => item.id === application.status)?.label,
    ]
      .join(' ')
      .toLocaleLowerCase('pt-BR')

    return matchesStatus && searchableText.includes(normalizedQuery)
  })
}

export interface DashboardStats {
  saved: number
  active: number
  interviews: number
  offers: number
}

export function getDashboardStats(
  applications: Application[],
): DashboardStats {
  return applications.reduce(
    (stats, application) => {
      if (application.status === 'saved') stats.saved += 1
      if (['applied', 'screening', 'test', 'interview'].includes(application.status)) {
        stats.active += 1
      }
      if (application.status === 'interview') stats.interviews += 1
      if (application.status === 'offer') stats.offers += 1
      return stats
    },
    { saved: 0, active: 0, interviews: 0, offers: 0 },
  )
}

// Diferente do perfil, candidatura salva em formato não reconhecido lança
// erro: são os dados principais da pessoa, e o app avisa em vez de fingir
// que ela não tem nenhuma e sobrescrever o que estava salvo.
// Armazenamento no formato mínimo usado aqui; o localStorage do
// navegador satisfaz, e os testes injetam um falso.
export interface ApplicationsStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export function loadApplications(
  storage: ApplicationsStorage = globalThis.localStorage,
): Application[] {
  try {
    const serialized = storage.getItem(STORAGE_KEY)
    if (serialized === null) return []

    const applications = JSON.parse(serialized) as unknown
    if (
      !Array.isArray(applications) ||
      !applications.every(isValidApplication)
    ) {
      throw new Error('O formato dos dados salvos não é reconhecido.')
    }

    return applications as Application[]
  } catch (error) {
    throw new Error(
      `Não foi possível carregar os dados: ${
        error instanceof Error ? error.message : 'erro desconhecido'
      }`,
      { cause: error },
    )
  }
}

export function saveApplications(
  applications: Application[],
  storage: ApplicationsStorage = globalThis.localStorage,
): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(applications))
  } catch (error) {
    throw new Error(
      `Não foi possível salvar os dados: ${
        error instanceof Error ? error.message : 'erro desconhecido'
      }`,
      { cause: error },
    )
  }
}
