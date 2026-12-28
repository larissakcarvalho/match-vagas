// Projetos freelance do 99Freelas e do Guru (listagens públicas).
//
// Fontes dentro, verificadas em 20/12/2026: 99Freelas (listagem pública
// sem login, robots.txt libera /projects) e Guru (páginas públicas de
// categoria em /m/find/freelance-jobs/, robots.txt não bloqueia esse
// caminho e os termos não trazem proibição de leitura automatizada da
// listagem pública). As demais ficaram fora, sem forçar:
// - Workana: os termos proíbem acesso por meios automáticos e o login
//   já apresentou Cloudflare.
// - Freelancer.com: a API oficial exige OAuth/permissão escrita para
//   acesso automatizado.
// - PeoplePerHour: a API live exige chave de conta (a sandbox é fictícia).
// - Contra e Upwork: feed de oportunidades só com conta/API aprovada.
// - GetNinjas: vitrine de profissionais e pedidos por moedas no app,
//   sem listagem pública de projetos comparável.
// - Twine: proíbe explicitamente bot/extração automatizada de vagas.
// - Truelancer: responde checkpoint anti-bot (429) à leitura simples.
// - Hubstaff Talent: robots.txt bloqueia as páginas de skill e a busca
//   de vagas não é renderizada no servidor.
// - Trampos: tem freelas, mas a listagem é um app JS sem feed público;
//   o HTML público não traz link/id dos freelas (só destaques de
//   emprego/estágio), então não dá para ler sem API interna.
// - Remotar, SkipTheDrive, Remote.co: agregadores/curadoria de vagas de
//   terceiros (Remote.co ainda trava candidatura atrás de cadastro) —
//   agregador ficou fora por decisão de produto.
// - Authentic Jobs: página de contract vazia na verificação e o RSS
//   público não informa o tipo de contratação.
// - DesignCrowd: concursos de design (trabalho especulativo), fora do
//   recorte dev/suporte.
// Se alguma abrir uma fonte pública oficial, é só acrescentar aqui.
//
// Só descoberta: este handler lê a primeira página pública da categoria
// Web, Mobile & Software (mais recentes, com a palavra-chave da busca
// quando houver) e devolve os projetos simplificados. Nada de login,
// proposta automática ou contorno de proteção: quem decide e envia a
// proposta é a pessoa, na página do projeto. O orçamento do cliente é
// omitido pela própria plataforma na listagem, então budgetText só traz
// valor quando o anúncio o declara explicitamente; no resto é
// "Orçamento a combinar", nunca um número inventado.
import type { ApiRequest, ApiResponse, Fetcher } from './sources.ts'
import { dentroDoLimite, lerTextoComLimite } from './_protecao.ts'

// Teto do corpo de cada listagem pública lida (HTML real tem no
// máximo alguns MB); acima disso a fonte volta como erro.
const MAX_UPSTREAM_BYTES = 5 * 1024 * 1024
// Sucesso fica 10 min no cache compartilhado por URL (fonte+palavra-
// chave): listagem pública igual para todo mundo, sem repetir a
// leitura externa a cada visitante.
const CACHE_SUCESSO =
  'public, s-maxage=600, stale-while-revalidate=1800'

const REQUEST_TIMEOUT = 12000
const LISTING_URL = 'https://www.99freelas.com.br/projects'

export interface FreelanceOptions {
  fetcher?: Fetcher
}

// Projeto simplificado que este handler devolve; quem normaliza para o
// modelo Job do app é src/jobSearch.ts (parseFreelanceProjects).
export interface FreelanceProject {
  id: string
  title: string
  client: string
  category: string
  level: string
  description: string
  tags: string[]
  budgetText: string
  deadlineText: string
  postedAt: string
  proposalsCount: number | null
  url: string
}

const NAMED_ENTITIES: Record<string, string> = {
  aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', auml: 'ä',
  eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë',
  iacute: 'í', igrave: 'ì', icirc: 'î', iuml: 'ï',
  oacute: 'ó', ograve: 'ò', ocirc: 'ô', otilde: 'õ', ouml: 'ö',
  uacute: 'ú', ugrave: 'ù', ucirc: 'û', uuml: 'ü',
  ccedil: 'ç', ntilde: 'ñ',
  Aacute: 'Á', Agrave: 'À', Acirc: 'Â', Atilde: 'Ã',
  Eacute: 'É', Ecirc: 'Ê', Iacute: 'Í',
  Oacute: 'Ó', Ocirc: 'Ô', Otilde: 'Õ', Uacute: 'Ú', Ccedil: 'Ç',
  hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»',
}

function decodeEntities(value: string): string {
  return value
    .replace(/&([A-Za-z]+);/g, (match, name: string) =>
      NAMED_ENTITIES[name] ?? match,
    )
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    )
}

function stripTags(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
}

// Extrai os projetos da listagem pública. A página é HTML renderizado no
// servidor e cada projeto é um link /project/<slug>-<id>; o trecho entre
// um link e o próximo traz categoria, nível, propostas, descrição,
// habilidades e cliente em texto. O parser é tolerante de propósito:
// campo que não aparece vira vazio/null, e item sem título/link válido é
// descartado — formato totalmente inesperado (nenhum projeto e sem a
// marca da listagem) lança erro para a fonte ser marcada como falha, em
// vez de fingir que simplesmente não havia projeto.
export function extractFreelanceProjects(html: string): FreelanceProject[] {
  if (typeof html !== 'string' || !html.includes('99Freelas')) {
    throw new Error('formato inesperado')
  }

  const anchorPattern =
    /<a[^>]+href="(?:https:\/\/www\.99freelas\.com\.br)?(\/project\/([a-z0-9-]+)-(\d+))(?:\?[^"]*)?"[^>]*>([\s\S]*?)<\/a>/gi
  const anchors = [...html.matchAll(anchorPattern)]
  const projects: FreelanceProject[] = []
  const seen = new Set<string>()

  for (let index = 0; index < anchors.length; index += 1) {
    const anchor = anchors[index] as RegExpMatchArray
    const path = anchor[1] as string
    const id = anchor[3] as string
    const title = stripTags(anchor[4] as string)
    if (!title || seen.has(id)) continue
    seen.add(id)

    const start = (anchor.index ?? 0) + anchor[0].length
    const end =
      index + 1 < anchors.length
        ? (anchors[index + 1]?.index ?? html.length)
        : html.length
    const rawSegment = html.slice(start, end)
    const text = stripTags(rawSegment)
    // Publicado/tempo restante vêm como epoch em cp-datetime; o texto
    // visível é preenchido por JS no site, então lemos o atributo.
    const datetimes = [
      ...rawSegment.matchAll(/cp-datetime="(\d{10,13})"/g),
    ].map((match) => Number(match[1]))
    const toIso = (value: number | undefined) => {
      if (!value) return ''
      const date = new Date(value < 1e12 ? value * 1000 : value)
      return Number.isNaN(date.getTime()) ? '' : date.toISOString()
    }
    const postedAt = toIso(datetimes[0])
    const deadlineAt = toIso(datetimes[1])

    const proposals = text.match(/Propostas:\s*(\d+)/i)
    const level =
      text.match(/\b(Iniciante|Intermediário|Especialista)\b/i)?.[1] ?? ''
    const category =
      text.match(
        /(Desenvolvimento Web|Desenvolvimento Mobile|Desenvolvimento Desktop|Desenvolvimento de Games|Banco de Dados|Cloud Computing|Criação & Integração com IA|Teste de Software|UX\/UI & Web Design|Outra - Web, Mobile & Software)/i,
      )?.[1] ?? ''
    const deadlineFromText =
      text.match(/Tempo restante:\s*([^|]+?)(?=\s*\|\s*Propostas:|\s+Propostas:|$)/i)?.[1]?.trim() ??
      ''
    const deadline = deadlineAt
      ? `Propostas até ${new Intl.DateTimeFormat('pt-BR', {
          day: '2-digit',
          month: '2-digit',
          timeZone: 'America/Fortaleza',
        }).format(new Date(deadlineAt))}`
      : deadlineFromText
        ? `Tempo restante: ${deadlineFromText}`
        : ''
    const client =
      text.match(/Cliente:\s*(.+?)(?:\s*\(|$)/i)?.[1]?.trim() ?? ''
    // Orçamento só quando o anúncio declara; a plataforma omite o valor
    // do cliente na listagem, então o padrão honesto é "a combinar".
    const budget =
      text.match(
        /Orçamento(?:\s+de|\s*:)?\s*(R\$\s*[\d.,]+(?:\s*(?:a|-|–)\s*R\$\s*[\d.,]+)?)/i,
      )?.[1] ?? ''

    // Descrição: o texto do cartão sem o cabeçalho de metadados e sem o
    // rodapé do cliente. Serve para busca e compatibilidade, nunca é
    // exibida como HTML.
    const description = text
      .replace(/^.*?Interessados:\s*\d+\s*/i, '')
      .replace(/\s*Cliente:.*$/i, '')
      .slice(0, 4000)
      .trim()

    projects.push({
      id,
      title,
      client: client && !/^\(?sem\b/i.test(client) ? client : '',
      category,
      level,
      description,
      tags: [category, level].filter(Boolean),
      budgetText: budget ? `Orçamento: ${budget}` : 'Orçamento a combinar',
      deadlineText: deadline,
      postedAt,
      proposalsCount: proposals ? Number(proposals[1]) : null,
      url: `https://www.99freelas.com.br${path}`,
    })
  }

  return projects
}

// Páginas públicas de categoria do Guru lidas por busca. São os
// recortes de dev/suporte mais próximos do perfil do app; cada página
// mostra os projetos mais recentes da categoria. Três páginas por
// busca, com cache de 30 minutos no cliente, é leitura leve e não
// abusa da plataforma.
const GURU_LISTING_URLS = [
  'https://www.guru.com/m/find/freelance-jobs/programming-development/',
  'https://www.guru.com/m/find/freelance-jobs/api-developer/',
  'https://www.guru.com/m/find/freelance-jobs/software-testing/',
]

const GURU_MONTHS: Record<string, string> = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
}

// Extrai os projetos de uma página pública de categoria do Guru. Cada
// projeto é um cartão com link /jobs/<slug>/<id>; antes do link vêm
// "Posted <data> | Send before <data>" e depois o tipo/orçamento
// declarado ("Fixed Price Under $250", "Hourly $30 - $80", "Not Sure"),
// a descrição curta e as habilidades. Orçamento "Not Sure" ou ausente
// vira "Orçamento a combinar" — nunca um valor inventado. O cliente
// não aparece no cartão público, então client fica vazio.
export function extractGuruProjects(html: string): FreelanceProject[] {
  if (typeof html !== 'string' || !html.includes('Guru')) {
    throw new Error('formato inesperado')
  }

  const anchorPattern =
    /<a[^>]+href="(?:https:\/\/www\.guru\.com)?(\/jobs\/([a-z0-9-]+)\/(\d+))"[^>]*>([\s\S]*?)<\/a>/gi
  const anchors = [...html.matchAll(anchorPattern)]
  const projects: FreelanceProject[] = []
  const seen = new Set<string>()

  for (let index = 0; index < anchors.length; index += 1) {
    const anchor = anchors[index] as RegExpMatchArray
    const path = anchor[1] as string
    const id = anchor[3] as string
    const title = stripTags(anchor[4] as string)
    if (!title || seen.has(id)) continue
    seen.add(id)

    const start = (anchor.index ?? 0) + anchor[0].length
    const end =
      index + 1 < anchors.length
        ? (anchors[index + 1]?.index ?? html.length)
        : html.length
    const text = stripTags(html.slice(start, end))
    // O "Send before" fica no cartão, antes do título.
    const before = stripTags(
      html.slice(Math.max(0, (anchor.index ?? 0) - 800), anchor.index ?? 0),
    )
    const sendBefore = before.match(
      /Send before\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})/i,
    )
    const deadline = sendBefore
      ? `Propostas até ${String(sendBefore[2]).padStart(2, '0')}/${GURU_MONTHS[sendBefore[1] as string] ?? ''}`
      : ''

    const budget = text.match(
      /^(Fixed Price(?: or Hourly)?|Hourly)\s*\|?\s*(Under \$[\d,]+|\$[\d.,]+k?(?:\s*-\s*\$?[\d.,]+k?)?|Not Sure)?/i,
    )
    const budgetAmount =
      budget?.[2] && !/not sure/i.test(budget[2]) ? budget[2] : ''
    const budgetText = budgetAmount
      ? `Orçamento: ${budget?.[1]} ${budgetAmount}`
      : 'Orçamento a combinar'

    const description = (
      html
        .slice(start, end)
        .match(/landing-job-desc[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? ''
    )
    const tags = [
      ...html
        .slice(start, end)
        .matchAll(/c-token[^>]*>([^<]+)</g),
    ]
      .map((match) => stripTags(match[1] as string))
      .filter(Boolean)
      .slice(0, 8)

    projects.push({
      id,
      title,
      client: '',
      category: tags[0] ?? '',
      level: '',
      description: stripTags(description).slice(0, 4000),
      tags,
      budgetText,
      deadlineText: deadline,
      postedAt: '',
      proposalsCount: null,
      url: `https://www.guru.com${path}`,
    })
  }

  return projects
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
 * Trata GET /api/freelance?source=99freelas|guru&query=<palavra-chave>.
 *
 * Sem `source`, o padrão é o 99Freelas (compatibilidade com o cliente
 * anterior). A palavra-chave é repassada à busca pública do 99Freelas
 * (limitada a 100 caracteres); no Guru as páginas de categoria são
 * fixas e o filtro por palavra-chave acontece no cliente. Nenhum dado
 * da pessoa usuária vai junto. Mesmo contrato de erros dos outros
 * handlers: 405 método, 503 backend sem fetch, 502 fonte
 * falhou/formato inesperado, 504 timeout. No Guru, falha de uma
 * categoria não derruba as outras; só falha tudo se nenhuma responder.
 */
export async function handleFreelanceRequest(
  request: ApiRequest,
  response: ApiResponse,
  { fetcher = globalThis.fetch as Fetcher }: FreelanceOptions = {},
): Promise<void> {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    respond(response, 405, { error: 'Método não permitido.' })
    return
  }

  // Limite por IP antes de ler as listagens externas.
  if (!dentroDoLimite(request, response, 'freelance', 30)) return

  const params = new URL(request.url || '/', 'http://localhost').searchParams
  const source = params.get('source') === 'guru' ? 'guru' : '99freelas'
  const sourceName = source === 'guru' ? 'Guru' : '99Freelas'

  if (typeof fetcher !== 'function') {
    respond(response, 503, {
      error: `O backend não pode consultar o ${sourceName}.`,
    })
    return
  }

  const query = (params.get('query') ?? '').trim().slice(0, 100)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)

  try {
    if (source === 'guru') {
      const pages = await Promise.allSettled(
        GURU_LISTING_URLS.map(async (url) => {
          const upstream = await fetcher(url, {
            headers: { Accept: 'text/html' },
            signal: controller.signal,
          })
          if (!upstream.ok) {
            throw new Error(`código ${upstream.status}`)
          }
          return extractGuruProjects(
            await lerTextoComLimite(upstream, MAX_UPSTREAM_BYTES),
          )
        }),
      )
      const loaded = pages.filter(
        (page): page is PromiseFulfilledResult<FreelanceProject[]> =>
          page.status === 'fulfilled',
      )
      if (!loaded.length) {
        const aborted = pages.some(
          (page) =>
            page.status === 'rejected' &&
            (page.reason as { name?: unknown } | null)?.name ===
              'AbortError',
        )
        respond(response, aborted ? 504 : 502, {
          error: aborted
            ? 'O Guru demorou demais para responder.'
            : 'Não foi possível consultar o Guru.',
        })
        return
      }
      const byId = new Map<string, FreelanceProject>()
      for (const page of loaded) {
        for (const project of page.value) byId.set(project.id, project)
      }
      // Cache só com todas as categorias lidas; parcial não congela.
      respond(
        response,
        200,
        { projects: [...byId.values()] },
        loaded.length === pages.length ? CACHE_SUCESSO : 'no-store',
      )
      return
    }

    const listing = new URL(LISTING_URL)
    listing.searchParams.set('categoria', 'web-mobile-e-software')
    listing.searchParams.set('order', 'mais-recentes')
    if (query) listing.searchParams.set('q', query)

    const upstream = await fetcher(listing.toString(), {
      headers: { Accept: 'text/html' },
      signal: controller.signal,
    })
    if (!upstream.ok) {
      respond(response, 502, {
        error: `O 99Freelas respondeu com o código ${upstream.status}.`,
      })
      return
    }

    const projects = extractFreelanceProjects(
      await lerTextoComLimite(upstream, MAX_UPSTREAM_BYTES),
    )
    respond(response, 200, { projects }, CACHE_SUCESSO)
  } catch (error) {
    const aborted =
      (error as { name?: unknown } | null)?.name === 'AbortError'
    respond(response, aborted ? 504 : 502, {
      error: aborted
        ? `O ${sourceName} demorou demais para responder.`
        : `Não foi possível consultar o ${sourceName}.`,
    })
  } finally {
    clearTimeout(timeout)
  }
}

export default handleFreelanceRequest
