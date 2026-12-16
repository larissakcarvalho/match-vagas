import {
  isValidResumeReference,
  normalizeResumeReference,
} from './resume.js'

// A chave mantém o nome antigo do app (Trilha de Vagas) por
// compatibilidade: renomear apagaria os dados já salvos no navegador.
export const STORAGE_KEY = 'trilha-de-vagas.applications.v1'

export const APPLICATION_STATUSES = [
  { id: 'saved', label: 'Para me candidatar' },
  { id: 'applied', label: 'Candidatura enviada' },
  { id: 'interview', label: 'Entrevista' },
  { id: 'offer', label: 'Oferta' },
  { id: 'closed', label: 'Encerrada' },
]

const validStatusIds = new Set(
  APPLICATION_STATUSES.map((status) => status.id),
)

// Exportada para o backup (backup.js) validar registros importados com a
// mesma regra usada ao carregar os dados salvos.
export function isValidApplication(application) {
  return (
    application !== null &&
    typeof application === 'object' &&
    typeof application.id === 'string' &&
    typeof application.title === 'string' &&
    typeof application.company === 'string' &&
    validStatusIds.has(application.status) &&
    typeof application.appliedAt === 'string' &&
    typeof application.url === 'string' &&
    typeof application.notes === 'string' &&
    // Descrição da vaga é opcional: candidaturas salvas antes da Fase 3
    // não têm o campo e continuam válidas.
    (application.description === undefined ||
      typeof application.description === 'string') &&
    // Currículo usado é opcional: candidaturas salvas antes da Fase 2
    // não têm o campo e continuam válidas.
    isValidResumeReference(application.resume) &&
    typeof application.createdAt === 'string' &&
    typeof application.updatedAt === 'string'
  )
}

export function createApplication(
  fields,
  {
    id = globalThis.crypto.randomUUID(),
    now = new Date(),
    createdAt = now.toISOString(),
  } = {},
) {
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
    createdAt,
    updatedAt: now.toISOString(),
  }
}

export function filterApplications(applications, query = '', status = 'all') {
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

export function getDashboardStats(applications) {
  return applications.reduce(
    (stats, application) => {
      if (application.status === 'saved') stats.saved += 1
      if (['applied', 'interview'].includes(application.status)) {
        stats.active += 1
      }
      if (application.status === 'interview') stats.interviews += 1
      if (application.status === 'offer') stats.offers += 1
      return stats
    },
    { saved: 0, active: 0, interviews: 0, offers: 0 },
  )
}

export function loadApplications(storage = globalThis.localStorage) {
  try {
    const serialized = storage.getItem(STORAGE_KEY)
    if (serialized === null) return []

    const applications = JSON.parse(serialized)
    if (
      !Array.isArray(applications) ||
      !applications.every(isValidApplication)
    ) {
      throw new Error('O formato dos dados salvos não é reconhecido.')
    }

    return applications
  } catch (error) {
    throw new Error(
      `Não foi possível carregar os dados: ${
        error instanceof Error ? error.message : 'erro desconhecido'
      }`,
      { cause: error },
    )
  }
}

export function saveApplications(applications, storage = globalThis.localStorage) {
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
