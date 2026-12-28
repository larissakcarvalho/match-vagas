// Fontes diretas das páginas oficiais de carreiras de empresas brasileiras.
//
// Por que um handler próprio: essas empresas não têm um feed único nem
// liberam CORS para o navegador, e cada ATS (Greenhouse, Ashby, Lever,
// InHire, Gupy e Mindsight) fala um formato. O servidor consulta só a
// lista fixa abaixo — nunca uma URL vinda da pessoa usuária, para o
// endpoint não virar proxy aberto — e devolve as vagas já simplificadas
// num formato comum. Quem normaliza para o modelo Job do app, deduplica
// e calcula compatibilidade continua sendo src/jobSearch.ts.
//
// Só leitura pública, sem login e sem chave: são os mesmos dados que a
// página de carreiras de cada empresa mostra para qualquer visitante.
// Agregadores de vagas ficam fora de propósito: a vaga vem da página
// oficial da empresa, com link direto para ela.
import type { ApiRequest, ApiResponse, Fetcher } from './sources.ts'
import { dentroDoLimite, lerTextoComLimite } from './_protecao.ts'

// Teto do corpo de cada ATS/página de carreiras (listagens reais têm
// no máximo alguns MB); acima disso a empresa volta como erro parcial.
const MAX_UPSTREAM_BYTES = 5 * 1024 * 1024
// A resposta junta 24 empresas e é igual para todo mundo: 30 min de
// cache compartilhado (e mais 1 h servindo a cópia enquanto renova)
// evita disparar as 24 consultas a cada visitante.
const CACHE_SUCESSO =
  'public, s-maxage=1800, stale-while-revalidate=3600'

const REQUEST_TIMEOUT = 12000
// Consultar 24 empresas de uma vez seria abuso com os ATS e risco de
// rate limit; em lotes pequenos a busca continua rápida sem martelar
// ninguém. O cache de 30 minutos do navegador (jobSearch.ts) evita
// repetir a consulta a cada busca da mesma sessão.
const CONCURRENCY = 6

export interface CompaniesOptions {
  fetcher?: Fetcher
}

// Vaga simplificada que este handler devolve: só o que a página oficial
// expõe publicamente na listagem. Descrição completa nem sempre está na
// listagem (Gupy/InHire, por exemplo, só mostram título e local), então
// `description` pode vir vazia — o link leva à vaga completa.
export interface CompanyJob {
  id: string
  title: string
  location: string
  remote: boolean
  tags: string[]
  jobType: string
  postedAt: string
  description: string
  url: string
}

export interface CompanyResult {
  id: string
  name: string
  website: string
  status: 'loaded' | 'error'
  jobs: CompanyJob[]
  error?: string
}

type AtsKind = 'greenhouse' | 'ashby' | 'lever' | 'inhire' | 'gupy' | 'mindsight'

interface CompanySource {
  id: string
  name: string
  website: string
  ats: AtsKind
  // Identificador público da empresa no ATS (board/tenant/slug da página
  // oficial de carreiras).
  slug: string
}

// Lista fixa das empresas acompanhadas. Fora daqui, por não terem fonte
// pública viável hoje (site próprio sem feed/API pública identificada):
// Senior Sistemas, CloudWalk, PicPay (Oracle HCM) e ilegra. Se alguma
// abrir um feed público, é só acrescentar uma linha aqui.
export const COMPANY_SOURCES: CompanySource[] = [
  { id: 'contaazul', name: 'Conta Azul', website: 'https://contaazul.inhire.app/vagas', ats: 'inhire', slug: 'contaazul' },
  { id: 'omie', name: 'Omie', website: 'https://carreirasomie.gupy.io/', ats: 'gupy', slug: 'carreirasomie' },
  { id: 'rdstation', name: 'RD Station', website: 'https://job-boards.greenhouse.io/rdstation', ats: 'greenhouse', slug: 'rdstation' },
  { id: 'hotmart', name: 'Hotmart', website: 'https://hotmart.inhire.app/vagas', ats: 'inhire', slug: 'hotmart' },
  { id: 'vtex', name: 'VTEX', website: 'https://job-boards.greenhouse.io/vtex', ats: 'greenhouse', slug: 'vtex' },
  // A Wellhub ainda publica no board antigo da Gympass.
  { id: 'wellhub', name: 'Wellhub', website: 'https://job-boards.greenhouse.io/gympass', ats: 'greenhouse', slug: 'gympass' },
  { id: 'ciandt', name: 'CI&T', website: 'https://jobs.lever.co/ciandt', ats: 'lever', slug: 'ciandt' },
  { id: 'softplan', name: 'Softplan', website: 'https://softplan.gupy.io/', ats: 'gupy', slug: 'softplan' },
  { id: 'sankhya', name: 'Sankhya', website: 'https://oportunidades.mindsight.com.br/sankhya', ats: 'mindsight', slug: 'sankhya' },
  { id: 'stone', name: 'Stone', website: 'https://job-boards.greenhouse.io/stone', ats: 'greenhouse', slug: 'stone' },
  { id: 'ifood', name: 'iFood', website: 'https://job-boards.greenhouse.io/ifoodcarreiras', ats: 'greenhouse', slug: 'ifoodcarreiras' },
  { id: 'nubank', name: 'Nubank', website: 'https://jobs.ashbyhq.com/nubank', ats: 'ashby', slug: 'nubank' },
  { id: 'creditas', name: 'Creditas', website: 'https://creditas.inhire.app/vagas', ats: 'inhire', slug: 'creditas' },
  { id: 'quintoandar', name: 'QuintoAndar', website: 'https://job-boards.greenhouse.io/quintoandar', ats: 'greenhouse', slug: 'quintoandar' },
  { id: 'loggi', name: 'Loggi', website: 'https://loggi.inhire.app/vagas', ats: 'inhire', slug: 'loggi' },
  { id: 'asaas', name: 'Asaas', website: 'https://asaas.gupy.io/', ats: 'gupy', slug: 'asaas' },
  // A Bling faz parte do ecossistema LWSA e publica na página dele.
  { id: 'bling', name: 'Bling (LWSA)', website: 'https://lwsa.inhire.app/vagas', ats: 'inhire', slug: 'lwsa' },
  { id: 'pagarme', name: 'Pagar.me', website: 'https://pagarme.gupy.io/', ats: 'gupy', slug: 'pagarme' },
  { id: 'dock', name: 'Dock', website: 'https://dock.inhire.app/vagas', ats: 'inhire', slug: 'dock' },
  { id: 'celcoin', name: 'Celcoin', website: 'https://celcoin.inhire.app/vagas', ats: 'inhire', slug: 'celcoin' },
  { id: 'monuv', name: 'Monuv', website: 'https://monuv.inhire.app/vagas', ats: 'inhire', slug: 'monuv' },
  { id: 'clicksign', name: 'Clicksign', website: 'https://clicksign.gupy.io/', ats: 'gupy', slug: 'clicksign' },
  { id: 'qive', name: 'Qive', website: 'https://qive.inhire.app/vagas', ats: 'inhire', slug: 'qive' },
  { id: 'nasajon', name: 'Nasajon', website: 'https://nasajon.gupy.io/', ats: 'gupy', slug: 'nasajon' },
]

// Payload externo é não confiável: cada extrator valida o formato mínimo
// e descarta item inválido, igual aos adaptadores de src/jobSearch.ts.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function tagsOf(...values: unknown[]): string[] {
  return values
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .map((value) => text(value))
    .filter(Boolean)
}

// Greenhouse: API pública de boards. Sem `content=true` de propósito: a
// descrição completa de centenas de vagas pesaria megabytes por busca;
// departamento e local bastam para filtrar e pontuar, e o link abre a
// vaga completa na página oficial.
export function extractGreenhouseJobs(payload: Raw): CompanyJob[] {
  if (!Array.isArray(payload?.jobs)) throw new Error('formato inesperado')
  return payload.jobs
    .filter((job: Raw) => job && typeof job === 'object' && job.title && job.absolute_url)
    .map((job: Raw) => ({
      id: String(job.id ?? job.absolute_url),
      title: text(job.title),
      location: text(job.location?.name) || 'Local não informado',
      remote: /remote|remoto/i.test(text(job.location?.name)),
      tags: tagsOf((job.departments ?? []).map((d: Raw) => d?.name)),
      jobType: '',
      postedAt: text(job.updated_at || job.first_published),
      description: '',
      url: text(job.absolute_url),
    }))
}

// Ashby: API pública de job boards.
export function extractAshbyJobs(payload: Raw): CompanyJob[] {
  if (!Array.isArray(payload?.jobs)) throw new Error('formato inesperado')
  return payload.jobs
    .filter((job: Raw) => job && typeof job === 'object' && job.title && job.jobUrl)
    .map((job: Raw) => ({
      id: String(job.id ?? job.jobUrl),
      title: text(job.title),
      location: text(job.location) || 'Local não informado',
      remote: Boolean(job.isRemote) || /remote/i.test(text(job.workplaceType)),
      tags: tagsOf(job.department, job.team),
      jobType: text(job.employmentType),
      postedAt: text(job.publishedAt),
      description: '',
      url: text(job.jobUrl),
    }))
}

// Lever: API pública de postings.
export function extractLeverJobs(payload: Raw): CompanyJob[] {
  if (!Array.isArray(payload)) throw new Error('formato inesperado')
  return payload
    .filter((job: Raw) => job && typeof job === 'object' && job.text && job.hostedUrl)
    .map((job: Raw) => ({
      id: String(job.id ?? job.hostedUrl),
      title: text(job.text),
      location: text(job.categories?.location) || 'Local não informado',
      remote: /remote|remoto/i.test(
        `${text(job.workplaceType)} ${text(job.categories?.location)}`,
      ),
      tags: tagsOf(job.categories?.department, job.categories?.team),
      jobType: text(job.categories?.commitment),
      postedAt: job.createdAt ? new Date(job.createdAt).toISOString() : '',
      description: '',
      url: text(job.hostedUrl),
    }))
}

// InHire: a página pública de carreiras lê de api.inhire.app com o header
// X-Tenant da empresa. A listagem traz título, local e modalidade.
export function extractInhireJobs(payload: Raw, slug: string): CompanyJob[] {
  if (!Array.isArray(payload?.jobsPage)) throw new Error('formato inesperado')
  return payload.jobsPage
    .filter(
      (job: Raw) =>
        job && typeof job === 'object' && job.displayName && job.jobId,
    )
    .map((job: Raw) => ({
      id: String(job.jobId),
      title: text(job.displayName),
      location: text(job.location) || 'Local não informado',
      remote: /remote/i.test(text(job.workplaceType)),
      tags: tagsOf(job.workplaceType),
      jobType: '',
      postedAt: '',
      description: '',
      url: `https://${slug}.inhire.app/vagas/${job.jobId}`,
    }))
}

// Gupy e Mindsight não têm API pública de busca; a página oficial de
// carreiras, porém, já entrega a listagem embutida no HTML (Next.js,
// __NEXT_DATA__). Lemos só esse JSON público da própria página — sem
// login, sem contornar proteção nenhuma.
export function extractNextData(html: unknown): Raw {
  if (typeof html !== 'string') throw new Error('formato inesperado')
  const match = html.match(
    /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/,
  )
  if (!match?.[1]) throw new Error('formato inesperado')
  return JSON.parse(match[1])
}

export function extractGupyJobs(payload: Raw, slug: string): CompanyJob[] {
  const jobs = payload?.props?.pageProps?.jobs
  if (!Array.isArray(jobs)) throw new Error('formato inesperado')
  return jobs
    .filter((job: Raw) => job && typeof job === 'object' && job.title && job.id)
    .map((job: Raw) => {
      const address = job.workplace?.address ?? {}
      const location = [address.city, address.stateShortName, address.country]
        .map(text)
        .filter(Boolean)
        .join(', ')
      return {
        id: String(job.id),
        title: text(job.title),
        location: location || 'Local não informado',
        remote: /remote/i.test(text(job.workplace?.workplaceType)),
        tags: tagsOf(job.department),
        jobType: text(job.type).replace(/^vacancy_type_/, ''),
        postedAt: '',
        description: '',
        url: `https://${slug}.gupy.io/jobs/${job.id}`,
      }
    })
}

export function extractMindsightJobs(payload: Raw, slug: string): CompanyJob[] {
  const jobs = payload?.props?.pageProps?.publicJobPostings
  if (!Array.isArray(jobs)) throw new Error('formato inesperado')
  return jobs
    .filter((job: Raw) => job && typeof job === 'object' && job.name && job.id)
    .map((job: Raw) => ({
      id: String(job.id),
      title: text(job.name),
      location:
        [job.city, job.state, job.country].map(text).filter(Boolean).join(', ') ||
        'Local não informado',
      remote: /remote/i.test(text(job.work_model)),
      tags: tagsOf(job.work_model),
      jobType: text(job.hire_model),
      postedAt: text(job.external_publication_start_at || job.created_at),
      description: '',
      url: `https://oportunidades.mindsight.com.br/${slug}/${job.id}/`,
    }))
}

// URL pública de consulta de cada ATS. Gupy/Mindsight são a própria
// página de carreiras (HTML com a listagem embutida).
function upstreamRequest(company: CompanySource): {
  url: string
  headers: Record<string, string>
  responseType: 'json' | 'text'
  extract: (payload: Raw) => CompanyJob[]
} {
  switch (company.ats) {
    case 'greenhouse':
      return {
        url: `https://boards-api.greenhouse.io/v1/boards/${company.slug}/jobs`,
        headers: { Accept: 'application/json' },
        responseType: 'json',
        extract: extractGreenhouseJobs,
      }
    case 'ashby':
      return {
        url: `https://api.ashbyhq.com/posting-api/job-board/${company.slug}`,
        headers: { Accept: 'application/json' },
        responseType: 'json',
        extract: extractAshbyJobs,
      }
    case 'lever':
      return {
        url: `https://api.lever.co/v0/postings/${company.slug}?mode=json`,
        headers: { Accept: 'application/json' },
        responseType: 'json',
        extract: extractLeverJobs,
      }
    case 'inhire':
      return {
        url: 'https://api.inhire.app/job-posts/public/pages',
        headers: { Accept: 'application/json', 'X-Tenant': company.slug },
        responseType: 'json',
        extract: (payload) => extractInhireJobs(payload, company.slug),
      }
    case 'gupy':
      return {
        url: `https://${company.slug}.gupy.io/`,
        headers: { Accept: 'text/html' },
        responseType: 'text',
        extract: (html) => extractGupyJobs(extractNextData(html), company.slug),
      }
    case 'mindsight':
      return {
        url: `https://oportunidades.mindsight.com.br/${company.slug}`,
        headers: { Accept: 'text/html' },
        responseType: 'text',
        extract: (html) =>
          extractMindsightJobs(extractNextData(html), company.slug),
      }
  }
}

async function loadCompany(
  company: CompanySource,
  fetcher: Fetcher,
): Promise<CompanyResult> {
  const upstream = upstreamRequest(company)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)
  try {
    const response = await fetcher(upstream.url, {
      headers: upstream.headers,
      signal: controller.signal,
    })
    if (!response.ok) {
      throw new Error(`respondeu com o código ${response.status}`)
    }
    const corpo = await lerTextoComLimite(
      response,
      MAX_UPSTREAM_BYTES,
      upstream.responseType === 'text' ? 'texto' : 'json',
    )
    const payload =
      upstream.responseType === 'text' ? corpo : JSON.parse(corpo)
    return {
      id: company.id,
      name: company.name,
      website: company.website,
      status: 'loaded',
      jobs: upstream.extract(payload),
    }
  } catch (error) {
    // Falha de uma empresa não derruba as outras: ela volta como erro e
    // a interface segue com o que carregou, igual às demais fontes.
    return {
      id: company.id,
      name: company.name,
      website: company.website,
      status: 'error',
      jobs: [],
      error:
        error instanceof Error
          ? `Não foi possível consultar a ${company.name}: ${error.message}.`
          : `Não foi possível consultar a ${company.name}.`,
    }
  } finally {
    clearTimeout(timeout)
  }
}

function respond(
  response: ApiResponse,
  status: number,
  payload: unknown,
  cache = 'no-store',
): void {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', cache)
  response.end(JSON.stringify(payload))
}

/**
 * Trata GET /api/companies: vagas das páginas oficiais das empresas da
 * lista fixa, agrupadas por empresa, com falha parcial por empresa.
 * `fetcher` é injetável para os testes rodarem sem rede.
 */
export async function handleCompaniesRequest(
  request: ApiRequest,
  response: ApiResponse,
  { fetcher = globalThis.fetch as Fetcher }: CompaniesOptions = {},
): Promise<void> {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    respond(response, 405, { error: 'Método não permitido.' })
    return
  }
  // Limite por IP: cada chamada sem cache dispara 24 consultas
  // externas, então o teto aqui é o mais apertado dos endpoints.
  if (!dentroDoLimite(request, response, 'companies', 20)) return
  if (typeof fetcher !== 'function') {
    respond(response, 503, {
      error: 'O backend não pode consultar as empresas.',
    })
    return
  }

  const companies: CompanyResult[] = []
  for (let start = 0; start < COMPANY_SOURCES.length; start += CONCURRENCY) {
    const batch = COMPANY_SOURCES.slice(start, start + CONCURRENCY)
    companies.push(
      ...(await Promise.all(batch.map((company) => loadCompany(company, fetcher)))),
    )
  }

  // Só guarda no cache compartilhado se todas as empresas responderam:
  // falha parcial transitória não pode ficar congelada por 30 min.
  const completo = companies.every((company) => company.status === 'loaded')
  respond(response, 200, { companies }, completo ? CACHE_SUCESSO : 'no-store')
}

export default handleCompaniesRequest
