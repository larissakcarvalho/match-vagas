const CACHE_DURATION = 30 * 60 * 1000
const REQUEST_TIMEOUT = 15000
const providerCache = new Map()
const SOURCE_HOSTS = {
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

function safeHttpsUrl(value, sourceId) {
  try {
    const url = new URL(value)
    const allowedHost = SOURCE_HOSTS[sourceId]
    const isAllowedHost =
      allowedHost &&
      (url.hostname === allowedHost || url.hostname.endsWith(`.${allowedHost}`))

    if (sourceId === 'adzuna' && url.protocol === 'http:' && isAllowedHost) {
      url.protocol = 'https:'
    }

    return url.protocol === 'https:' && isAllowedHost ? url.toString() : ''
  } catch {
    return ''
  }
}

function stringList(value) {
  if (typeof value === 'string') return value.trim() ? [value] : []
  if (!Array.isArray(value)) return []
  return value.filter((item) => typeof item === 'string' && item.trim())
}

function normalizeDate(value) {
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
}) {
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
    salaryMin: Number.isFinite(salaryMin) && salaryMin > 0 ? salaryMin : null,
    salaryMax: Number.isFinite(salaryMax) && salaryMax > 0 ? salaryMax : null,
    salaryCurrency: String(salaryCurrency || ''),
    salaryPeriod: salaryPeriod === 'year' ? 'year' : 'month',
    salaryText: String(salaryText || ''),
    sourceId,
    sourceName,
    sourceUrl: safeUrl,
  }
}

export function parseArbeitnowJobs(payload) {
  if (!Array.isArray(payload?.data)) {
    throw new Error('A resposta do Arbeitnow está em formato inesperado.')
  }

  return payload.data
    .filter((job) => job && typeof job === 'object')
    .map((job) =>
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
    .filter(Boolean)
}

export function parseRemoteOkJobs(payload) {
  if (!Array.isArray(payload)) {
    throw new Error('A resposta do Remote OK está em formato inesperado.')
  }

  return payload
    .filter((job) => job && typeof job === 'object' && job.position)
    .map((job) =>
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
    .filter(Boolean)
}

export function parseJobicyJobs(payload) {
  if (!Array.isArray(payload?.jobs)) {
    throw new Error('A resposta do Jobicy está em formato inesperado.')
  }

  return payload.jobs
    .filter((job) => job && typeof job === 'object')
    .map((job) =>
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
    .filter(Boolean)
    .filter((job) => !job.expiresAt || Date.parse(job.expiresAt) > Date.now())
}

export function parseRemoteJobsOrgJobs(payload) {
  if (!Array.isArray(payload?.data)) {
    throw new Error('A resposta do RemoteJobs.org está em formato inesperado.')
  }

  return payload.data
    .filter((job) => job && typeof job === 'object')
    .map((job) =>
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
    .filter(Boolean)
}

export function parseWeWorkRemotelyFeed(xml, Parser = globalThis.DOMParser) {
  if (typeof xml !== 'string' || typeof Parser !== 'function') {
    throw new Error('Não foi possível interpretar o feed da We Work Remotely.')
  }

  const document = new Parser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) {
    throw new Error('O feed da We Work Remotely contém XML inválido.')
  }

  return Array.from(document.querySelectorAll('item'))
    .map((item) => {
      const get = (field) => item.querySelector(field)?.textContent?.trim() || ''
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
    .filter(Boolean)
    .filter((job) => !job.expiresAt || Date.parse(job.expiresAt) > Date.now())
}

export function parseAdzunaJobs(payload) {
  if (!Array.isArray(payload?.results)) {
    throw new Error('A resposta da Adzuna está em formato inesperado.')
  }

  return payload.results
    .filter((job) => job && typeof job === 'object')
    .map((job) =>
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
    .filter(Boolean)
}

export function parseRemotiveJobs(payload) {
  if (!Array.isArray(payload?.jobs)) {
    throw new Error('A resposta da Remotive está em formato inesperado.')
  }

  return payload.jobs
    .filter((job) => job && typeof job === 'object')
    .map((job) =>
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
    .filter(Boolean)
}

export function parseHimalayasJobs(payload) {
  if (!Array.isArray(payload?.jobs)) {
    throw new Error('A resposta da Himalayas está em formato inesperado.')
  }

  return payload.jobs
    .filter((job) => job && typeof job === 'object')
    .map((job) =>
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
    .filter(Boolean)
    .filter((job) => !job.expiresAt || Date.parse(job.expiresAt) > Date.now())
}

export function parseWorkingNomadsJobs(payload) {
  if (!Array.isArray(payload)) {
    throw new Error('A resposta da Working Nomads está em formato inesperado.')
  }

  return payload
    .filter((job) => job && typeof job === 'object')
    .map((job) =>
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
    .filter(Boolean)
}

function decodeEntities(text) {
  return String(text || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

// Hacker News "Who is hiring": cada vaga é um comentário de topo na thread
// mensal, no formato "Empresa | Cargo | Local | Tipo" na primeira linha.
export function parseHackerNewsJobs(payload) {
  if (!Array.isArray(payload?.hits)) {
    throw new Error('A resposta do Hacker News está em formato inesperado.')
  }

  return payload.hits
    .filter((hit) => hit && typeof hit === 'object' && hit.comment_text)
    .filter(
      (hit) =>
        hit.parent_id == null ||
        hit.story_id == null ||
        String(hit.parent_id) === String(hit.story_id),
    )
    .map((hit) => {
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
    .filter(Boolean)
}

async function fetchHackerNewsJobs(fetcher, signal) {
  const storiesResponse = await fetcher(
    'https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=5',
    { signal },
  )
  if (!storiesResponse.ok) {
    throw new Error(`O site respondeu com o código ${storiesResponse.status}.`)
  }
  const stories = await storiesResponse.json()
  const thread = (stories?.hits || []).find((hit) =>
    /who is hiring/i.test(hit.title || ''),
  )
  if (!thread) throw new Error('Thread "Who is hiring" não encontrada.')

  const hits = []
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

export function parseJobspressoFeed(xml, Parser = globalThis.DOMParser) {
  if (typeof xml !== 'string' || typeof Parser !== 'function') {
    throw new Error('Não foi possível interpretar o feed da Jobspresso.')
  }

  const document = new Parser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) {
    throw new Error('O feed da Jobspresso contém XML inválido.')
  }

  return Array.from(document.querySelectorAll('item'))
    .map((item) => {
      const get = (field) =>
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
    .filter(Boolean)
}

const SOURCES = [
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
    buildUrl: (query, location) => {
      const params = new URLSearchParams({ query })
      if (location) params.set('location', location)
      return `/api/adzuna?${params.toString()}`
    },
    cacheKey: (query, location) =>
      `adzuna:${normalizeText(query)}:${normalizeText(location)}`,
    parse: parseAdzunaJobs,
  },
  {
    id: 'remotive',
    name: 'Remotive',
    website: 'https://remotive.com/',
    buildUrl: (query) => {
      const params = new URLSearchParams({ search: query, limit: '50' })
      return `https://remotive.com/api/remote-jobs?${params.toString()}`
    },
    cacheKey: (query) => `remotive:${normalizeText(query)}`,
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

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function getRelevance(job, queryTerms) {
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

export function filterJobs(jobs, query, location = '') {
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

async function loadProvider(source, fetcher, query, location) {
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

    const url = source.buildUrl
      ? source.buildUrl(query, location)
      : source.api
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
    const jobs = source.parse(payload)
    providerCache.set(cacheKey, { jobs, loadedAt: Date.now() })
    return jobs
  } finally {
    clearTimeout(timeout)
  }
}

export async function searchJobs(query, location = '', fetcher = globalThis.fetch) {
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
          status: 'loaded',
          count: matches.length,
          jobs: matches,
        }
      } catch (error) {
        return {
          id: source.id,
          name: source.name,
          website: source.website,
          status: 'error',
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
