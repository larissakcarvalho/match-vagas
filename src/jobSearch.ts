// Busca de vagas nas fontes do Match Vagas e normalização dos resultados.
//
// Cada fonte tem um formato próprio (JSON com nomes diferentes, RSS/XML,
// comentários do Hacker News...). Este módulo esconde essa bagunça atrás de
// um modelo único de vaga (ver normalizeJob): um adaptador `parse*` por
// fonte traduz a resposta dela para esse modelo, e o restante do app
// (filtros, compatibilidade, cartões) nunca precisa saber de onde a vaga
// veio. Fontes com CORS liberado são chamadas direto do navegador; as sem
// CORS ou com chave secreta passam pelas funções serverless em api/
// (Adzuna, Himalayas, Working Nomads e Jobspresso). As páginas oficiais
// de carreiras das empresas brasileiras também passam pelo servidor
// (api/companies.ts), que consulta cada ATS público e devolve as vagas
// agrupadas por empresa — sem agregadores no meio. Projetos freelance do
// 99Freelas entram pela mesma busca (api/freelance.ts), marcados com
// kind 'freelance' para a interface separar de vaga CLT; é só
// descoberta, a proposta é enviada pela pessoa na plataforma.
//
// Princípio importante: falha de uma fonte não derruba a busca. searchJobs
// devolve as vagas das fontes que responderam e o status de cada fonte,
// para a interface avisar quais falharam sem esconder o que deu certo.
import type { Job, JobSourceId, SearchJobsResult } from './types.ts'

// Resposta bruta de uma fonte: formato externo e não confiável, que cada
// adaptador valida em tempo de execução antes de usar (formato inesperado
// vira erro da fonte; item inválido é descartado). Por isso os payloads
// entram como `any` nesta fronteira — o que sai daqui, porém, é sempre
// Job[] no modelo único de types.ts, e é isso que o resto do app consome.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type RawPayload = any

const CACHE_DURATION = 30 * 60 * 1000
const REQUEST_TIMEOUT = 15000
const providerCache = new Map<string, { jobs: Job[]; loadedAt: number }>()
// Domínio oficial de cada fonte, usado por safeHttpsUrl para só aceitar
// link de vaga que realmente pertence à fonte que o anunciou.
const SOURCE_HOSTS: Record<JobSourceId, string> = {
  // 'empresas' não tem um domínio só: os hosts oficiais dos ATS estão em
  // COMPANY_HOSTS, conferidos à parte em safeHttpsUrl.
  empresas: '',
  freelance99: '99freelas.com.br',
  freelanceGuru: 'guru.com',
  arbeitnow: 'arbeitnow.com',
  remoteok: 'remoteok.com',
  jobicy: 'jobicy.com',
  remotejobs: 'remotejobs.org',
  weworkremotely: 'weworkremotely.com',
  adzuna: 'adzuna.com.br',
  remotive: 'remotive.com',
  himalayas: 'himalayas.app',
  workingnomads: 'workingnomads.com',
  hackernews: 'ycombinator.com',
  jobspresso: 'jobspresso.co',
}

// Valida o link da vaga antes de ele virar clicável na interface: precisa
// ser HTTPS e estar no domínio da própria fonte (ou subdomínio dela). Um
// feed comprometido ou um anúncio malicioso não consegue plantar um link
// para outro site no cartão da vaga. A Adzuna ainda devolve alguns links
// em http://; nesses casos promovemos para https:// em vez de descartar a
// vaga. Devolver '' faz normalizeJob descartar o item inteiro.
// Domínios oficiais onde a vaga de uma empresa pode estar publicada: o
// ATS que hospeda a página de carreiras dela. Link fora daqui é
// descartado, igual ao critério das outras fontes.
const COMPANY_HOSTS = [
  'greenhouse.io',
  'ashbyhq.com',
  'lever.co',
  'inhire.app',
  'gupy.io',
  'mindsight.com.br',
]

function safeHttpsUrl(value: unknown, sourceId: JobSourceId): string {
  try {
    const url = new URL(value as string)
    const allowedHost = SOURCE_HOSTS[sourceId]
    const isAllowedHost =
      sourceId === 'empresas'
        ? COMPANY_HOSTS.some(
            (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
          )
        : allowedHost &&
          (url.hostname === allowedHost ||
            url.hostname.endsWith(`.${allowedHost}`))

    if (sourceId === 'adzuna' && url.protocol === 'http:' && isAllowedHost) {
      url.protocol = 'https:'
    }

    return url.protocol === 'https:' && isAllowedHost ? url.toString() : ''
  } catch {
    return ''
  }
}

// As fontes são inconsistentes: o mesmo campo (tags, tipos) vem ora como
// texto único, ora como lista. Aqui vira sempre lista de textos não vazios.
function stringList(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value] : []
  if (!Array.isArray(value)) return []
  return value.filter(
    (item): item is string => typeof item === 'string' && Boolean(item.trim()),
  )
}

// Datas chegam em segundos desde a época, em milissegundos (texto de 13
// dígitos) ou em ISO. Normaliza tudo para ISO; data ilegível vira '' (a
// interface mostra "Data não informada" em vez de uma data inventada).
function normalizeDate(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value * 1000)
    return Number.isNaN(date.getTime()) ? '' : date.toISOString()
  }
  if (typeof value !== 'string' || !value.trim()) return ''

  const timestamp = value.trim()
  if (/^\d{10,13}$/.test(timestamp)) {
    const numericValue = Number(timestamp)
    const date = new Date(timestamp.length === 10 ? numericValue * 1000 : numericValue)
    return Number.isNaN(date.getTime()) ? '' : date.toISOString()
  }

  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

/**
 * Modelo único de vaga do app. Todo adaptador passa por aqui.
 *
 * Título, empresa e link seguro são obrigatórios: sem eles o item é
 * descartado (retorna null), porque um cartão sem saber o cargo, quem
 * contrata ou para onde o clique leva não ajuda ninguém. `searchText` é a
 * descrição em texto puro (HTML removido): serve só para busca textual e
 * cálculo de compatibilidade, nunca é exibida — assim nenhum HTML vindo
 * da fonte é renderizado na página. Salário ausente ou inválido vira null
 * ("não informado"), nunca zero, para o filtro de salário não tratar vaga
 * sem salário como vaga que paga nada.
 */
// Entrada bruta de um adaptador: campos ainda sem garantia nenhuma
// (podem faltar ou vir com tipo errado); normalizeJob é quem valida e
// converte para o modelo Job, ou descarta devolvendo null.
interface RawJobInput {
  id: string
  title?: unknown
  company?: unknown
  location?: unknown
  remote?: unknown
  tags?: unknown
  jobType?: unknown
  postedAt?: unknown
  expiresAt?: unknown
  description?: unknown
  salaryMin?: unknown
  salaryMax?: unknown
  salaryCurrency?: unknown
  salaryPeriod?: unknown
  salaryText?: unknown
  sourceId: JobSourceId
  sourceName: string
  sourceUrl?: unknown
  kind?: unknown
  budgetText?: unknown
  deadlineText?: unknown
  proposalsCount?: unknown
}

function normalizeJob({
  id,
  title,
  company,
  location,
  remote,
  tags,
  jobType,
  postedAt,
  expiresAt,
  description,
  salaryMin,
  salaryMax,
  salaryCurrency,
  salaryPeriod,
  salaryText,
  sourceId,
  sourceName,
  sourceUrl,
  kind,
  budgetText,
  deadlineText,
  proposalsCount,
}: RawJobInput): Job | null {
  const safeUrl = safeHttpsUrl(sourceUrl, sourceId)
  if (!safeUrl || !title || !company) return null

  return {
    id,
    title: String(title),
    company: String(company),
    location: String(location || (remote ? 'Remoto' : 'Local não informado')),
    remote: Boolean(remote),
    tags: stringList(tags),
    jobType: String(jobType || ''),
    postedAt: normalizeDate(postedAt),
    expiresAt: normalizeDate(expiresAt),
    searchText: String(description || '').replace(/<[^>]*>/g, ' '),
    salaryMin:
      Number.isFinite(salaryMin) && (salaryMin as number) > 0
        ? (salaryMin as number)
        : null,
    salaryMax:
      Number.isFinite(salaryMax) && (salaryMax as number) > 0
        ? (salaryMax as number)
        : null,
    salaryCurrency: String(salaryCurrency || ''),
    salaryPeriod: salaryPeriod === 'year' ? 'year' : 'month',
    salaryText: String(salaryText || ''),
    sourceId,
    sourceName,
    sourceUrl: safeUrl,
    ...(kind === 'freelance'
      ? {
          kind: 'freelance' as const,
          budgetText: String(budgetText || 'Orçamento a combinar'),
          deadlineText: String(deadlineText || ''),
          proposalsCount:
            typeof proposalsCount === 'number' &&
            Number.isFinite(proposalsCount) &&
            proposalsCount >= 0
              ? proposalsCount
              : null,
        }
      : {}),
  }
}

// ---------------------------------------------------------------------------
// Adaptadores por fonte: um `parse*` para cada fonte.
//
// Contrato comum: se a resposta não tem o formato esperado, o adaptador
// lança Error — searchJobs marca aquela fonte como erro e segue com as
// outras, em vez de fingir que ela simplesmente não tinha vagas. Já um
// item individual inválido dentro de uma resposta válida é só descartado
// (normalizeJob devolve null e o filtro remove). Fontes que
// informam data de expiração têm as vagas vencidas descartadas aqui.
// ---------------------------------------------------------------------------
export function parseArbeitnowJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload?.data)) {
    throw new Error('A resposta do Arbeitnow está em formato inesperado.')
  }

  return payload.data
    .filter((job: RawPayload) => job && typeof job === 'object')
    .map((job: RawPayload) =>
      normalizeJob({
        id: `arbeitnow:${job.slug || job.url}`,
        title: job.title,
        company: job.company_name,
        location: job.location,
        remote: job.remote,
        tags: job.tags,
        jobType: Array.isArray(job.job_types)
          ? job.job_types.join(', ')
          : job.job_types,
        postedAt: job.created_at,
        description: job.description,
        sourceId: 'arbeitnow',
        sourceName: 'Arbeitnow',
        sourceUrl: job.url,
      }),
    )
    .filter((job: Job | null): job is Job => job !== null)
}

// O Remote OK mistura um item de aviso legal na lista; itens sem `position`
// não são vagas e ficam de fora.
export function parseRemoteOkJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload)) {
    throw new Error('A resposta do Remote OK está em formato inesperado.')
  }

  return payload
    .filter((job: RawPayload) => job && typeof job === 'object' && job.position)
    .map((job: RawPayload) =>
      normalizeJob({
        id: `remoteok:${job.id || job.slug}`,
        title: job.position,
        company: job.company,
        location: job.location || 'Remoto',
        remote: true,
        tags: job.tags,
        salaryMin: job.salary_min,
        salaryMax: job.salary_max,
        salaryCurrency: 'US$',
        salaryPeriod: 'year',
        postedAt: job.date,
        description: job.description,
        sourceId: 'remoteok',
        sourceName: 'Remote OK',
        sourceUrl: job.url,
      }),
    )
    .filter((job: Job | null): job is Job => job !== null)
}

export function parseJobicyJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload?.jobs)) {
    throw new Error('A resposta do Jobicy está em formato inesperado.')
  }

  return payload.jobs
    .filter((job: RawPayload) => job && typeof job === 'object')
    .map((job: RawPayload) =>
      normalizeJob({
        id: `jobicy:${job.id}`,
        title: job.jobTitle,
        company: job.companyName,
        location: job.jobGeo,
        remote: true,
        tags: [...stringList(job.jobIndustry), ...stringList(job.jobLevel)],
        jobType: stringList(job.jobType).join(', '),
        salaryMin: job.annualSalaryMin,
        salaryMax: job.annualSalaryMax,
        salaryCurrency: job.salaryCurrency,
        salaryPeriod: 'year',
        postedAt: job.pubDate,
        expiresAt: job.expiryDate,
        description: job.jobDescription || job.jobExcerpt,
        sourceId: 'jobicy',
        sourceName: 'Jobicy',
        sourceUrl: job.url,
      }),
    )
    .filter((job: Job | null): job is Job => job !== null)
    .filter((job: Job) => !job.expiresAt || Date.parse(job.expiresAt) > Date.now())
}

export function parseRemoteJobsOrgJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload?.data)) {
    throw new Error('A resposta do RemoteJobs.org está em formato inesperado.')
  }

  return payload.data
    .filter((job: RawPayload) => job && typeof job === 'object')
    .map((job: RawPayload) =>
      normalizeJob({
        id: `remotejobs:${job.id}`,
        title: job.title,
        company: job.company?.name,
        location: job.location,
        remote: true,
        tags: [job.category?.name, ...stringList(job.employment_types)],
        jobType: job.type,
        postedAt: job.posted_at,
        description: job.description,
        sourceId: 'remotejobs',
        sourceName: 'RemoteJobs.org',
        sourceUrl: job.url,
      }),
    )
    .filter((job: Job | null): job is Job => job !== null)
}

// Feed RSS: o título vem como "Empresa: Cargo" e a empresa é o trecho antes
// dos dois-pontos. `Parser` é injetável porque o Node dos testes não tem
// DOMParser.
export function parseWeWorkRemotelyFeed(
  xml: unknown,
  Parser: typeof DOMParser = globalThis.DOMParser,
): Job[] {
  if (typeof xml !== 'string' || typeof Parser !== 'function') {
    throw new Error('Não foi possível interpretar o feed da We Work Remotely.')
  }

  const document = new Parser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) {
    throw new Error('O feed da We Work Remotely contém XML inválido.')
  }

  return Array.from(document.querySelectorAll('item'))
    .map((item) => {
      const get = (field: string): string =>
        item.querySelector(field)?.textContent?.trim() || ''
      const skills = get('skills')
        .split(',')
        .map((skill) => skill.trim())
        .filter(Boolean)

      return normalizeJob({
        id: `weworkremotely:${get('guid') || get('link')}`,
        title: get('title'),
        company: get('title').split(':')[0],
        location: [get('region'), get('country'), get('state')]
          .filter(Boolean)
          .join(', '),
        remote: true,
        tags: [get('category'), ...skills],
        jobType: get('type'),
        postedAt: get('pubDate'),
        expiresAt: get('expires_at'),
        description: get('description'),
        sourceId: 'weworkremotely',
        sourceName: 'We Work Remotely',
        sourceUrl: get('link') || get('guid'),
      })
    })
    .filter((job: Job | null): job is Job => job !== null)
    .filter((job: Job) => !job.expiresAt || Date.parse(job.expiresAt) > Date.now())
}

// A Adzuna Brasil é a fonte com vagas locais (presenciais/híbridas também),
// então ela não marca tudo como remoto: a modalidade é inferida do texto e
// refinada depois por classifyJobModality (jobFilters.ts). Empresa ausente
// vira "Empresa não informada" porque normalizeJob exige empresa.
export function parseAdzunaJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload?.results)) {
    throw new Error('A resposta da Adzuna está em formato inesperado.')
  }

  return payload.results
    .filter((job: RawPayload) => job && typeof job === 'object')
    .map((job: RawPayload) =>
      normalizeJob({
        id: `adzuna:${job.id}`,
        title: job.title,
        company: job.company?.display_name || 'Empresa não informada',
        location: job.location?.display_name || 'Brasil',
        remote: /\b(remote|remoto|home office)\b/i.test(
          `${job.title || ''} ${job.description || ''}`,
        ),
        tags: [job.category?.label, job.contract_type],
        jobType: [job.contract_time, job.contract_type]
          .filter(Boolean)
          .join(', '),
        salaryMin: job.salary_min,
        salaryMax: job.salary_max,
        salaryCurrency: 'R$',
        postedAt: job.created,
        description: job.description,
        sourceId: 'adzuna',
        sourceName: 'Adzuna Brasil',
        sourceUrl: job.redirect_url,
      }),
    )
    .filter((job: Job | null): job is Job => job !== null)
}

export function parseRemotiveJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload?.jobs)) {
    throw new Error('A resposta da Remotive está em formato inesperado.')
  }

  return payload.jobs
    .filter((job: RawPayload) => job && typeof job === 'object')
    .map((job: RawPayload) =>
      normalizeJob({
        id: `remotive:${job.id}`,
        title: job.title,
        company: job.company_name,
        location: job.candidate_required_location || 'Remoto',
        remote: true,
        tags: [job.category, ...stringList(job.tags)],
        jobType: String(job.job_type || '').replace(/_/g, ' '),
        salaryText: job.salary,
        postedAt: job.publication_date,
        description: job.description,
        sourceId: 'remotive',
        sourceName: 'Remotive',
        sourceUrl: job.url,
      }),
    )
    .filter((job: Job | null): job is Job => job !== null)
}

export function parseHimalayasJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload?.jobs)) {
    throw new Error('A resposta da Himalayas está em formato inesperado.')
  }

  return payload.jobs
    .filter((job: RawPayload) => job && typeof job === 'object')
    .map((job: RawPayload) =>
      normalizeJob({
        id: `himalayas:${job.guid || job.applicationLink}`,
        title: job.title,
        company: job.companyName,
        location: stringList(job.locationRestrictions).join(', ') || 'Remoto',
        remote: true,
        tags: [
          ...stringList(job.categories).map((category) =>
            category.replace(/-/g, ' '),
          ),
          ...stringList(job.seniority),
        ],
        jobType: job.employmentType,
        salaryMin: job.minSalary,
        salaryMax: job.maxSalary,
        salaryCurrency: 'US$',
        salaryPeriod: 'year',
        postedAt: job.pubDate,
        expiresAt: job.expiryDate,
        description: job.description || job.excerpt,
        sourceId: 'himalayas',
        sourceName: 'Himalayas',
        sourceUrl: job.guid || job.applicationLink,
      }),
    )
    .filter((job: Job | null): job is Job => job !== null)
    .filter((job: Job) => !job.expiresAt || Date.parse(job.expiresAt) > Date.now())
}

export function parseWorkingNomadsJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload)) {
    throw new Error('A resposta da Working Nomads está em formato inesperado.')
  }

  return payload
    .filter((job: RawPayload) => job && typeof job === 'object')
    .map((job: RawPayload) =>
      normalizeJob({
        id: `workingnomads:${job.url}`,
        title: job.title,
        company: job.company_name,
        location: job.location || 'Remoto',
        remote: true,
        tags: [
          job.category_name,
          ...String(job.tags || '')
            .split(',')
            .map((tag) => tag.trim())
            .filter(Boolean),
        ],
        postedAt: job.pub_date,
        description: job.description,
        sourceId: 'workingnomads',
        sourceName: 'Working Nomads',
        sourceUrl: job.url,
      }),
    )
    .filter((job: Job | null): job is Job => job !== null)
}

// Decodifica as entidades HTML mais comuns dos textos do Hacker News e da
// Jobspresso. O &amp; é decodificado por último de propósito: se fosse o
// primeiro, um "&amp;lt;" do texto original viraria "<" em duas passadas.
function decodeEntities(text: unknown): string {
  return String(text || '')
    .replace(/&#x([0-9a-f]+);/gi, (_: string, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_: string, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

// Hacker News "Who is hiring": cada vaga é um comentário de topo na thread
// mensal, no formato "Empresa | Cargo | Local | Tipo" na primeira linha.
export function parseHackerNewsJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload?.hits)) {
    throw new Error('A resposta do Hacker News está em formato inesperado.')
  }

  return payload.hits
    .filter((hit: RawPayload) => hit && typeof hit === 'object' && hit.comment_text)
    .filter(
      (hit: RawPayload) =>
        hit.parent_id == null ||
        hit.story_id == null ||
        String(hit.parent_id) === String(hit.story_id),
    )
    .map((hit: RawPayload) => {
      const [firstLine = ''] = decodeEntities(hit.comment_text).split(/<p>/i)
      const parts = firstLine
        .replace(/<[^>]*>/g, ' ')
        .split('|')
        .map((part) => part.trim())
        .filter(Boolean)
      if (parts.length < 2) return null

      const [company, title, location, ...rest] = parts
      return normalizeJob({
        id: `hackernews:${hit.objectID}`,
        title,
        company,
        location: location || 'Remoto',
        remote: /\bremote\b/i.test(firstLine),
        tags: rest,
        jobType: rest.find((part) => /full[- ]?time|part[- ]?time|contract/i.test(part)) || '',
        postedAt: hit.created_at,
        description: decodeEntities(hit.comment_text),
        sourceId: 'hackernews',
        sourceName: 'Hacker News (Who is hiring)',
        sourceUrl: `https://news.ycombinator.com/item?id=${hit.objectID}`,
      })
    })
    .filter((job: Job | null): job is Job => job !== null)
}

// O Hacker News não tem feed de vagas pronto: primeiro descobrimos a thread
// mensal "Who is hiring" mais recente e depois lemos os comentários dela
// (no máximo 2 páginas de 200, para a busca não ficar lenta nem abusar da
// API pública do Algolia).
async function fetchHackerNewsJobs(
  fetcher: typeof fetch,
  signal: AbortSignal,
): Promise<Job[]> {
  const storiesResponse = await fetcher(
    'https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=5',
    { signal },
  )
  if (!storiesResponse.ok) {
    throw new Error(`O site respondeu com o código ${storiesResponse.status}.`)
  }
  const stories = await storiesResponse.json()
  const thread = (stories?.hits || []).find((hit: RawPayload) =>
    /who is hiring/i.test(hit.title || ''),
  )
  if (!thread) throw new Error('Thread "Who is hiring" não encontrada.')

  const hits: RawPayload[] = []
  for (let page = 0; page < 2; page += 1) {
    const response = await fetcher(
      `https://hn.algolia.com/api/v1/search_by_date?tags=comment,story_${thread.objectID}&hitsPerPage=200&page=${page}`,
      { signal },
    )
    if (!response.ok) {
      throw new Error(`O site respondeu com o código ${response.status}.`)
    }
    const payload = await response.json()
    hits.push(...(payload?.hits || []))
    if (page + 1 >= (payload?.nbPages || 1)) break
  }
  return parseHackerNewsJobs({ hits })
}

// Feed RSS do WordPress: empresa e local vêm juntos no campo com namespace
// dc:creator ("Empresa<br>⚲ Local"), por isso a busca tenta a tag comum e
// depois a versão com namespace.
export function parseJobspressoFeed(
  xml: unknown,
  Parser: typeof DOMParser = globalThis.DOMParser,
): Job[] {
  if (typeof xml !== 'string' || typeof Parser !== 'function') {
    throw new Error('Não foi possível interpretar o feed da Jobspresso.')
  }

  const document = new Parser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) {
    throw new Error('O feed da Jobspresso contém XML inválido.')
  }

  return Array.from(document.querySelectorAll('item'))
    .map((item) => {
      const get = (field: string): string =>
        (
          item.querySelector(field) ||
          item.getElementsByTagName?.(`dc:${field}`)?.[0]
        )?.textContent?.trim() || ''
      // dc:creator vem como "Empresa<br>⚲ Local".
      const [company = '', location = ''] = get('creator')
        .split(/<br\s*\/?>/i)
        .map((part) =>
          decodeEntities(part.replace(/<[^>]*>/g, ''))
            .replace(/⚲/g, '')
            .trim(),
        )

      return normalizeJob({
        id: `jobspresso:${get('guid') || get('link')}`,
        title: get('title'),
        company,
        location: location || 'Remoto',
        remote: true,
        tags: [],
        postedAt: get('pubDate'),
        description: get('description'),
        sourceId: 'jobspresso',
        sourceName: 'Jobspresso',
        sourceUrl: get('link') || get('guid'),
      })
    })
    .filter((job: Job | null): job is Job => job !== null)
}

// Páginas oficiais de carreiras das empresas brasileiras: o servidor
// (api/companies.ts) já simplificou cada ATS para um formato comum e
// agrupou por empresa; aqui cada vaga vira Job com o nome da empresa
// como fonte exibida, para o cartão mostrar de onde ela veio. Empresa
// que falhou no servidor simplesmente não traz vagas — as outras seguem.
export function parseCompanyJobs(payload: RawPayload): Job[] {
  if (!Array.isArray(payload?.companies)) {
    throw new Error(
      'A resposta das páginas oficiais das empresas está em formato inesperado.',
    )
  }

  const jobs: Job[] = []
  for (const company of payload.companies) {
    if (!company || typeof company !== 'object' || !Array.isArray(company.jobs)) {
      continue
    }
    for (const job of company.jobs) {
      if (!job || typeof job !== 'object') continue
      const normalized = normalizeJob({
        id: `empresas:${company.id}:${job.id || job.url}`,
        title: job.title,
        company: company.name,
        location: job.location,
        remote: job.remote,
        tags: job.tags,
        jobType: job.jobType,
        postedAt: job.postedAt,
        description: job.description,
        sourceId: 'empresas',
        sourceName: company.name,
        sourceUrl: job.url,
      })
      if (normalized) jobs.push(normalized)
    }
  }
  return jobs
}

// Projetos freelance (99Freelas e Guru): o servidor
// (api/freelance.ts) leu a listagem pública e simplificou cada
// projeto; aqui ele vira Job com kind 'freelance',
// orçamento/prazo/propostas próprios e o cliente como "empresa" do
// cartão. Sem data de publicação confiável na listagem, postedAt fica
// vazio (a interface mostra o prazo no lugar de inventar uma data).
const FREELANCE_SOURCES = {
  freelance99: { name: '99Freelas', clientFallback: 'Cliente no 99Freelas' },
  freelanceGuru: { name: 'Guru', clientFallback: 'Cliente no Guru' },
} as const

export function parseFreelanceProjects(
  payload: RawPayload,
  sourceId: keyof typeof FREELANCE_SOURCES = 'freelance99',
): Job[] {
  const source = FREELANCE_SOURCES[sourceId]
  if (!Array.isArray(payload?.projects)) {
    throw new Error(
      `A resposta do ${source.name} está em formato inesperado.`,
    )
  }

  return payload.projects
    .filter((project: RawPayload) => project && typeof project === 'object')
    .map((project: RawPayload) =>
      normalizeJob({
        id: `${sourceId}:${project.id || project.url}`,
        title: project.title,
        company: project.client || source.clientFallback,
        location: 'Remoto',
        remote: true,
        tags: project.tags,
        jobType: 'Freelance',
        postedAt: project.postedAt,
        description: project.description,
        sourceId,
        sourceName: source.name,
        sourceUrl: project.url,
        kind: 'freelance',
        budgetText: project.budgetText,
        deadlineText: project.deadlineText,
        proposalsCount: project.proposalsCount,
      }),
    )
    .filter((job: Job | null): job is Job => job !== null)
}

// Registro das fontes consultadas em cada busca. Três jeitos de carregar:
// `api` (URL fixa do feed), `buildUrl(query, location)` (a fonte já filtra
// pela consulta no servidor) e `fetchJobs` (fluxo próprio, caso do Hacker
// News). `cacheKey` só existe nas fontes cuja resposta depende da consulta;
// nas demais o feed inteiro é baixado uma vez, guardado em cache e filtrado
// localmente a cada busca. Para adicionar uma fonte nova: escrever o
// adaptador parse*, registrar aqui e incluir o domínio em SOURCE_HOSTS.
interface JobSource {
  id: JobSourceId
  name: string
  website: string
  api?: string
  responseType?: 'text'
  buildUrl?: (query: string, location: string) => string
  cacheKey?: (query: string, location: string) => string
  parse?: (payload: RawPayload) => Job[]
  fetchJobs?: (fetcher: typeof fetch, signal: AbortSignal) => Promise<Job[]>
}

const SOURCES: JobSource[] = [
  {
    // Primeira da lista de propósito: na deduplicação por link e no
    // agrupamento de duplicadas, a vaga da página oficial da empresa
    // tem prioridade sobre a mesma vaga republicada em outro feed.
    id: 'empresas',
    name: 'Empresas brasileiras (páginas oficiais)',
    website: 'https://match-vagas-tau.vercel.app/',
    api: '/api/companies',
    parse: parseCompanyJobs,
  },
  {
    // Freelance separado das vagas CLT pelo kind; a palavra-chave vai
    // para a busca pública do 99Freelas no servidor, porque a listagem
    // geral muda rápido demais para filtrar só localmente.
    id: 'freelance99',
    name: '99Freelas (freelance)',
    website: 'https://www.99freelas.com.br/projects',
    buildUrl: (query: string) => {
      const params = new URLSearchParams({ query })
      return `/api/freelance?${params.toString()}`
    },
    cacheKey: (query: string) => `freelance99:${normalizeText(query)}`,
    parse: parseFreelanceProjects,
  },
  {
    // Guru: páginas públicas de categoria fixas (programação, API e
    // testes), sem palavra-chave no servidor — o filtro local cuida
    // do recorte, e o cache de 30 minutos evita reler a cada busca.
    id: 'freelanceGuru',
    name: 'Guru (freelance)',
    website: 'https://www.guru.com/m/find/freelance-jobs/programming-development/',
    api: '/api/freelance?source=guru',
    parse: (payload: RawPayload) =>
      parseFreelanceProjects(payload, 'freelanceGuru'),
  },
  {
    id: 'arbeitnow',
    name: 'Arbeitnow',
    website: 'https://www.arbeitnow.com/',
    api: 'https://www.arbeitnow.com/api/job-board-api',
    parse: parseArbeitnowJobs,
  },
  {
    id: 'remoteok',
    name: 'Remote OK',
    website: 'https://remoteok.com/',
    api: 'https://remoteok.com/api',
    parse: parseRemoteOkJobs,
  },
  {
    id: 'jobicy',
    name: 'Jobicy',
    website: 'https://jobicy.com/',
    api: 'https://jobicy.com/api/jobs?count=100',
    parse: parseJobicyJobs,
  },
  {
    id: 'remotejobs',
    name: 'RemoteJobs.org',
    website: 'https://remotejobs.org/',
    api: 'https://remotejobs.org/api/v1/jobs?limit=50',
    parse: parseRemoteJobsOrgJobs,
  },
  {
    id: 'weworkremotely',
    name: 'We Work Remotely',
    website: 'https://weworkremotely.com/',
    api: 'https://weworkremotely.com/remote-jobs.rss',
    responseType: 'text',
    parse: parseWeWorkRemotelyFeed,
  },
  {
    id: 'adzuna',
    name: 'Adzuna Brasil',
    website: 'https://www.adzuna.com.br/',
    buildUrl: (query: string, location: string) => {
      const params = new URLSearchParams({ query })
      if (location) params.set('location', location)
      return `/api/adzuna?${params.toString()}`
    },
    cacheKey: (query: string, location: string) =>
      `adzuna:${normalizeText(query)}:${normalizeText(location)}`,
    parse: parseAdzunaJobs,
  },
  {
    id: 'remotive',
    name: 'Remotive',
    website: 'https://remotive.com/',
    buildUrl: (query: string) => {
      const params = new URLSearchParams({ search: query, limit: '50' })
      return `https://remotive.com/api/remote-jobs?${params.toString()}`
    },
    cacheKey: (query: string) => `remotive:${normalizeText(query)}`,
    parse: parseRemotiveJobs,
  },
  {
    id: 'himalayas',
    name: 'Himalayas',
    website: 'https://himalayas.app/',
    api: '/api/sources?source=himalayas',
    parse: parseHimalayasJobs,
  },
  {
    id: 'workingnomads',
    name: 'Working Nomads',
    website: 'https://www.workingnomads.com/',
    api: '/api/sources?source=workingnomads',
    parse: parseWorkingNomadsJobs,
  },
  {
    id: 'hackernews',
    name: 'Hacker News (Who is hiring)',
    website: 'https://news.ycombinator.com/',
    fetchJobs: fetchHackerNewsJobs,
  },
  {
    id: 'jobspresso',
    name: 'Jobspresso',
    website: 'https://jobspresso.co/',
    api: '/api/sources?source=jobspresso',
    responseType: 'text',
    parse: parseJobspressoFeed,
  },
]

// Nomes das fontes para a interface listar ("Ver as 14 fontes" no hero).
// Deriva do registro acima de propósito: lista escrita à mão na tela já
// dessincronizou uma vez (ficou com 11 nomes quando a fonte das empresas
// entrou), então a tela lê daqui e nunca fica para trás.
export const JOB_SOURCE_NAMES: string[] = SOURCES.map((source) => source.name)

// Cópia local da normalização de skills.ts: este módulo nasceu
// independente do dicionário de habilidades e continua assim nesta
// etapa; unificar as duas é limpeza futura, sem mudança de comportamento.
function normalizeText(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

// Relevância textual simples: termo no título vale mais que nas tags/tipo,
// que vale mais que na descrição. O else-if evita contar o mesmo termo duas
// vezes — um título certeiro não perde para uma descrição que repete a
// palavra-chave muitas vezes.
function getRelevance(job: Job, queryTerms: string[]): number {
  const title = normalizeText(job.title)
  const details = normalizeText(
    [job.company, job.jobType, job.tags.join(' ')].join(' '),
  )
  const description = normalizeText(job.searchText)
  let score = 0

  for (const term of queryTerms) {
    if (title.includes(term)) score += 4
    else if (details.includes(term)) score += 2
    else if (description.includes(term)) score += 1
  }

  return score
}

// Filtro local aplicado sobre o que as fontes devolveram: todos os termos da
// consulta precisam aparecer (E, não OU), sem diferenciar acento/caixa, e o
// local é conferido à parte. Vagas remotas ganham os sinônimos
// "remote/remoto/worldwide" no texto pesquisável, para buscar "remoto"
// encontrar vaga anunciada como "Remote" e vice-versa. Ordena por
// relevância e, no empate, pela vaga mais recente.
export function filterJobs(
  jobs: Job[],
  query: unknown,
  location: unknown = '',
): Job[] {
  const queryTerms = normalizeText(query).trim().split(/\s+/).filter(Boolean)
  const locationTerms = normalizeText(location)
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  return jobs
    .filter((job) => {
      const searchableText = normalizeText(
        [
          job.title,
          job.company,
          job.location,
          job.jobType,
          job.tags.join(' '),
          job.searchText,
          job.remote ? 'remote remoto worldwide' : '',
        ].join(' '),
      )
      const searchableLocation = normalizeText(
        `${job.location} ${job.remote ? 'remote remoto worldwide' : ''}`,
      )

      return (
        queryTerms.every((term) => searchableText.includes(term)) &&
        locationTerms.every((term) => searchableLocation.includes(term))
      )
    })
    .sort(
      (first, second) => {
        const relevance =
          getRelevance(second, queryTerms) - getRelevance(first, queryTerms)
        if (relevance) return relevance

        const firstDate = new Date(first.postedAt).getTime() || 0
        const secondDate = new Date(second.postedAt).getTime() || 0
        return secondDate - firstDate
      },
    )
}

// Carrega uma fonte com cache em memória de 30 minutos: repetir a busca (ou
// abrir o app de novo na mesma sessão) não refaz as requisições nem gasta a
// cota das fontes. Só sucesso entra no cache — fonte que falhou é tentada de
// novo na próxima busca. O timeout de 15s impede uma fonte travada de
// segurar o resultado das outras. Quando o erro vem das nossas funções
// serverless, a mensagem em pt-BR delas é repassada para a interface.
async function loadProvider(
  source: JobSource,
  fetcher: typeof fetch,
  query: string,
  location: string,
): Promise<Job[]> {
  const cacheKey = source.cacheKey?.(query, location) || source.id
  const cached = providerCache.get(cacheKey)
  if (cached && Date.now() - cached.loadedAt < CACHE_DURATION) {
    return cached.jobs
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)

  try {
    if (source.fetchJobs) {
      const jobs = await source.fetchJobs(fetcher, controller.signal)
      providerCache.set(cacheKey, { jobs, loadedAt: Date.now() })
      return jobs
    }

    // Toda fonte sem fetchJobs tem buildUrl ou api (ver SOURCES).
    const url = source.buildUrl
      ? source.buildUrl(query, location)
      : (source.api as string)
    const response = await fetcher(url, { signal: controller.signal })
    if (!response.ok) {
      if (
        response.headers?.get('content-type')?.includes('application/json')
      ) {
        const payload = await response.json()
        if (typeof payload?.error === 'string') {
          throw new Error(payload.error)
        }
      }
      throw new Error(`O site respondeu com o código ${response.status}.`)
    }

    const payload =
      source.responseType === 'text' ? await response.text() : await response.json()
    const jobs = (source.parse as NonNullable<JobSource['parse']>)(payload)
    providerCache.set(cacheKey, { jobs, loadedAt: Date.now() })
    return jobs
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * Busca em todas as fontes em paralelo e devolve { jobs, sources }.
 *
 * Falha parcial é o comportamento esperado: cada fonte entra em `sources`
 * com status 'loaded' (e quantas vagas casaram) ou 'error' (com a mensagem),
 * e `jobs` traz o que deu certo, deduplicado pelo link da vaga e já
 * filtrado/ordenado por filterJobs. `fetcher` é injetável para os testes
 * rodarem sem rede.
 */
export async function searchJobs(
  query: unknown,
  location: unknown = '',
  fetcher: typeof fetch = globalThis.fetch,
): Promise<SearchJobsResult> {
  const normalizedQuery = String(query || '').trim()
  const normalizedLocation = String(location || '').trim()

  if (!normalizedQuery) {
    throw new Error('Digite um cargo ou palavra-chave para buscar.')
  }
  if (typeof fetcher !== 'function') {
    throw new Error('Este navegador não permite carregar vagas online.')
  }

  const providerResults = await Promise.all(
    SOURCES.map(async (source) => {
      try {
        const jobs = await loadProvider(
          source,
          fetcher,
          normalizedQuery,
          normalizedLocation,
        )
        const matches = filterJobs(jobs, normalizedQuery, normalizedLocation)
        return {
          id: source.id,
          name: source.name,
          website: source.website,
          status: 'loaded' as const,
          count: matches.length,
          jobs: matches,
        }
      } catch (error) {
        return {
          id: source.id,
          name: source.name,
          website: source.website,
          status: 'error' as const,
          error:
            error instanceof Error
              ? error.message
              : 'Não foi possível carregar esta fonte.',
          count: 0,
          jobs: [],
        }
      }
    }),
  )

  const jobs = new Map()
  for (const result of providerResults) {
    for (const job of result.jobs) jobs.set(job.sourceUrl, job)
  }

  return {
    jobs: filterJobs([...jobs.values()], normalizedQuery, normalizedLocation),
    sources: providerResults.map(({ jobs: _jobs, ...source }) => source),
  }
}
