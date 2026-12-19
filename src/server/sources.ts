// Proxy das fontes remotas sem CORS liberado para o navegador (Himalayas,
// Working Nomads e Jobspresso). Só repassa feeds públicos de uma lista fixa de fontes,
// sem chave e sem receber dados da pessoa usuária.
const REQUEST_TIMEOUT = 12000

// Requisição/resposta no formato mínimo que o handler usa. O adaptador
// do Next (src/server/nextRoute.ts) e os testes satisfazem estes tipos;
// declarar o mínimo aqui evita depender de tipos de framework só para
// tipar a função.
export interface ApiRequest {
  method?: string
  url?: string
}

export interface ApiResponse {
  statusCode: number
  setHeader(name: string, value: string): void
  end(body?: string): void
}

// Resposta da consulta externa, no mínimo usado: status, ok e o corpo
// ainda não conferido (unknown até o isValid de cada fonte).
export interface UpstreamResponse {
  ok: boolean
  status: number
  json(): Promise<unknown>
  text(): Promise<string>
}

export type Fetcher = (
  input: string | URL,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<UpstreamResponse>

export interface SourcesOptions {
  fetcher?: Fetcher
}

// Uma fonte da allowlist: destino fixo, formato esperado e, no feed
// RSS, a marca de que o corpo é texto (XML), não JSON.
interface UpstreamSource {
  name: string
  url: string
  responseType?: 'text'
  isValid: (payload: unknown) => boolean
}

// Lista fixa (allowlist) das fontes que este proxy aceita repassar. É o que
// impede o endpoint de virar um proxy aberto/SSRF: a pessoa usuária só
// escolhe a chave (?source=himalayas), nunca a URL de destino. `isValid`
// confere o formato mínimo esperado de cada fonte antes de repassar, para
// uma resposta quebrada da fonte virar erro 502 aqui — e não lixo que a
// interface tentaria interpretar como vaga. `responseType: 'text'` marca o
// feed RSS (XML), que não é JSON.
const UPSTREAM_SOURCES: Record<string, UpstreamSource> = {
  himalayas: {
    name: 'Himalayas',
    url: 'https://himalayas.app/jobs/api?limit=100',
    isValid: (payload) =>
      Array.isArray((payload as { jobs?: unknown } | null)?.jobs),
  },
  workingnomads: {
    name: 'Working Nomads',
    url: 'https://www.workingnomads.com/api/exposed_jobs/',
    isValid: (payload) => Array.isArray(payload),
  },
  jobspresso: {
    name: 'Jobspresso',
    url: 'https://jobspresso.co/feed/?post_type=job_listing',
    responseType: 'text',
    isValid: (payload) =>
      typeof payload === 'string' && payload.includes('<rss'),
  },
}

function respond(response: ApiResponse, status: number, payload: unknown): void {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(payload))
}

/**
 * Trata GET /api/sources?source=<chave da allowlist>.
 *
 * `fetcher` é injetável para os testes. Mesmo contrato de erros do
 * src/server/adzuna.ts: 400 fonte desconhecida, 503 backend sem fetch, 502 fonte
 * falhou/respondeu formato inesperado, 504 timeout. A validação do payload
 * acontece antes de repassar, então o navegador só recebe dado no formato
 * que o adaptador correspondente em src/jobSearch.ts sabe ler.
 */
export async function handleSourcesRequest(
  request: ApiRequest,
  response: ApiResponse,
  { fetcher = globalThis.fetch as Fetcher }: SourcesOptions = {},
): Promise<void> {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    respond(response, 405, { error: 'Método não permitido.' })
    return
  }

  const params = new URL(request.url || '/', 'http://localhost').searchParams
  const source = UPSTREAM_SOURCES[params.get('source') ?? '']
  if (!source) {
    respond(response, 400, { error: 'Fonte de vagas desconhecida.' })
    return
  }

  if (typeof fetcher !== 'function') {
    respond(response, 503, {
      error: `O backend não pode consultar a ${source.name}.`,
    })
    return
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)

  try {
    const upstream = await fetcher(source.url, {
      headers: {
        Accept:
          source.responseType === 'text'
            ? 'application/rss+xml, application/xml, text/xml'
            : 'application/json',
      },
      signal: controller.signal,
    })

    if (!upstream.ok) {
      respond(response, 502, {
        error: `A ${source.name} respondeu com o código ${upstream.status}.`,
      })
      return
    }

    const payload: unknown =
      source.responseType === 'text'
        ? await upstream.text()
        : await upstream.json()
    if (!source.isValid(payload)) {
      respond(response, 502, {
        error: `A resposta da ${source.name} é inválida.`,
      })
      return
    }

    if (source.responseType === 'text') {
      response.statusCode = 200
      response.setHeader(
        'Content-Type',
        'application/rss+xml; charset=utf-8',
      )
      response.setHeader('Cache-Control', 'no-store')
      // isValid já conferiu que o corpo do feed é texto (XML).
      response.end(payload as string)
      return
    }

    respond(response, 200, payload)
  } catch (error) {
    const aborted =
      (error as { name?: unknown } | null)?.name === 'AbortError'
    respond(response, aborted ? 504 : 502, {
      error: aborted
        ? `A ${source.name} demorou demais para responder.`
        : `Não foi possível consultar a ${source.name}.`,
    })
  } finally {
    clearTimeout(timeout)
  }
}

export default handleSourcesRequest
