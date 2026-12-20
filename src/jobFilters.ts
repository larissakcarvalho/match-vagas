// Filtros de modalidade e salário + agrupamento de vagas duplicadas.
//
// Modalidade: inferida só do que a fonte informou (campo remote, local,
// tipo e tags). Quando não dá para saber, a vaga é "não informado" e
// NÃO é escondida pelo filtro — esconder por falta de dado faria a pessoa
// perder vaga boa; a interface avisa quantas ficaram visíveis assim.
// Salário: idem — vaga sem salário reconhecível continua visível e é
// contada à parte. A comparação usa o equivalente mensal do maior valor
// informado, na moeda da própria vaga (sem conversão inventada).

import { normalizeText } from './skills.ts'
import type { Job } from './types.ts'

// Modalidade inferida da vaga; 'unknown' é "a fonte não informou" e
// nunca esconde a vaga no filtro (ver classifyJobModality).
export type JobModality = 'remote' | 'hybrid' | 'onsite' | 'unknown'

// Valor do filtro de modalidade: 'all' não filtra.
export type ModalityFilter = 'all' | Exclude<JobModality, 'unknown'>

export const MODALITY_OPTIONS: { value: ModalityFilter; label: string }[] = [
  { value: 'all', label: 'Qualquer modalidade' },
  { value: 'remote', label: 'Remoto' },
  { value: 'hybrid', label: 'Híbrido' },
  { value: 'onsite', label: 'Presencial' },
]

export const MODALITY_LABELS: Record<JobModality, string> = {
  remote: 'Remoto',
  hybrid: 'Híbrido',
  onsite: 'Presencial',
  unknown: 'Modalidade não informada',
}

// Classificação conservadora: só afirma remoto/híbrido/presencial com
// evidência no texto da fonte; na dúvida, 'unknown' (e o filtro mantém a
// vaga visível). Errar para "não informado" é melhor que esconder vaga.
export function classifyJobModality(
  job: Partial<Job> | null | undefined,
): JobModality {
  const text = normalizeText(
    [job?.location, job?.jobType, ...(job?.tags ?? [])].join(' '),
  )
  if (/\b(hibrido|hybrid)\b/.test(text)) return 'hybrid'
  if (job?.remote) return 'remote'
  if (/\b(remoto|remote|home office|teletrabalho)\b/.test(text)) {
    return 'remote'
  }
  if (
    /\b(presencial|on-?site|in-?office|no escritorio)\b/.test(text) ||
    (job?.location && !/n[aã]o informado/i.test(job.location))
  ) {
    // Local concreto sem qualquer menção a remoto: a fonte está dizendo
    // onde o trabalho acontece.
    return 'onsite'
  }
  return 'unknown'
}

// Salário em texto livre ("R$ 5.000 - 7.000/mês", "$120k/year") vira número
// mensal comparável. Formatos não reconhecidos devolvem null — nunca um
// valor chutado que o filtro usaria para esconder a vaga.
interface ParsedSalary {
  min: number
  max: number
  period: 'month' | 'year'
}

function parseSalaryText(text: unknown): ParsedSalary | null {
  if (typeof text !== 'string' || !text.trim()) return null
  const numbers = [...text.matchAll(/(\d[\d.,]*)\s*(k)?/gi)]
    .map((match) => {
      const raw = (match[1] ?? '').replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.')
      const value = Number.parseFloat(raw)
      if (!Number.isFinite(value) || value <= 0) return null
      return match[2] ? value * 1000 : value
    })
    .filter((value): value is number => value !== null)
  if (numbers.length === 0) return null
  const period = /(\/ ?(ano|year|yr)|anual|annual|per year)/i.test(text)
    ? 'year'
    : 'month'
  return { min: Math.min(...numbers), max: Math.max(...numbers), period }
}

// Maior salário mensal equivalente que a vaga informa, ou null.
export function monthlySalary(
  job: Partial<Job> | null | undefined,
): number | null {
  const structured = [job?.salaryMax, job?.salaryMin].find(
    (value) => typeof value === 'number' && Number.isFinite(value) && value > 0,
  )
  if (structured) {
    return job?.salaryPeriod === 'year' ? structured / 12 : structured
  }
  const parsed = parseSalaryText(job?.salaryText)
  if (!parsed) return null
  return parsed.period === 'year' ? parsed.max / 12 : parsed.max
}

export function formatSalary(job: Partial<Job> | null | undefined): string {
  const monthly = monthlySalary(job)
  if (monthly === null) return ''
  const currency = job?.salaryCurrency || ''
  const formatted = new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 0,
  }).format(Math.round(monthly))
  return `${currency ? `${currency} ` : ''}${formatted}/mês`
}

// Filtra por modalidade e salário mensal mínimo. Vagas sem a informação
// continuam visíveis (contadas em keptWithoutInfo) para o filtro não
// esconder oportunidade por falta de dado da fonte.
export interface JobFilterOptions {
  modality?: ModalityFilter
  minSalary?: number
}

export interface FilterJobsResult {
  visible: Job[]
  hiddenCount: number
  keptWithoutInfo: number
}

export function filterJobs(
  jobs: Job[] | null | undefined,
  { modality = 'all', minSalary = 0 }: JobFilterOptions = {},
): FilterJobsResult {
  const minimum = Number(minSalary) || 0
  let keptWithoutInfo = 0
  let hiddenCount = 0

  const visible = (jobs ?? []).filter((job) => {
    if (modality !== 'all') {
      const jobModality = classifyJobModality(job)
      if (jobModality === 'unknown') keptWithoutInfo += 1
      else if (jobModality !== modality) {
        hiddenCount += 1
        return false
      }
    }
    if (minimum > 0) {
      const salary = monthlySalary(job)
      if (salary === null) keptWithoutInfo += 1
      else if (salary < minimum) {
        hiddenCount += 1
        return false
      }
    }
    return true
  })

  return { visible, hiddenCount, keptWithoutInfo }
}

function normalizeKeyPart(value: string): string {
  return normalizeText(value)
    .replace(/\b(ltda|inc|llc|ltd|sa|s\/a|eireli|me|epp)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

// Agrupa a mesma vaga publicada em fontes diferentes. Critério
// conservador: tipo (vaga/freelance), empresa e título normalizados
// idênticos — projeto freelance nunca agrupa com vaga CLT homônima. O cartão
// principal é o de descrição mais completa; os demais viram links
// "também em" no cartão, sem esconder nenhuma fonte.
export interface GroupDuplicateJobsResult {
  jobs: Job[]
  duplicatesRemoved: number
}

export function groupDuplicateJobs(
  jobs: Job[] | null | undefined,
): GroupDuplicateJobsResult {
  const groups = new Map<string, Job[]>()
  const order: string[] = []

  for (const job of jobs ?? []) {
    const key = `${job.kind ?? 'vaga'}|${normalizeKeyPart(job.company)}|${normalizeKeyPart(job.title)}`
    if (!groups.has(key)) {
      groups.set(key, [])
      order.push(key)
    }
    groups.get(key)?.push(job)
  }

  const grouped = order.map((key) => {
    const group = groups.get(key) ?? []
    if (group.length === 1) return group[0] as Job
    // A página oficial da empresa (fonte 'empresas') é o cartão
    // principal quando existe: é para lá que a candidatura vai. Sem
    // ela, vale a descrição mais completa, como antes.
    const [primary, ...rest] = [...group].sort((first, second) => {
      const official =
        Number(second.sourceId === 'empresas') -
        Number(first.sourceId === 'empresas')
      if (official) return official
      return (second.searchText?.length ?? 0) - (first.searchText?.length ?? 0)
    })
    const alsoOn = rest
      .filter((job) => job.sourceUrl !== primary?.sourceUrl)
      .map((job) => ({ sourceName: job.sourceName, sourceUrl: job.sourceUrl }))
    return alsoOn.length > 0
      ? { ...(primary as Job), alsoOn }
      : (primary as Job)
  })

  return { jobs: grouped, duplicatesRemoved: (jobs?.length ?? 0) - grouped.length }
}
