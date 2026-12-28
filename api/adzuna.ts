// Proxy serverless da Adzuna Brasil (função em api/, executada na Vercel
// em produção).
//
// Por que existe: a Adzuna exige app_id/app_key, e chave secreta nunca pode
// ir para o navegador (qualquer pessoa a leria no código da página e
// gastaria a cota). O navegador chama /api/adzuna?query=...&location=... e
// só esta função, no servidor, acrescenta as credenciais das variáveis de
// ambiente ADZUNA_APP_ID/ADZUNA_APP_KEY. Nenhum dado do perfil ou do
// currículo passa por aqui — só cargo e local digitados na busca.
import { dentroDoLimite, lerTextoComLimite } from './_protecao.ts'

const ADZUNA_API_URL = 'https://api.adzuna.com/v1/api/jobs/br/search/1'
const REQUEST_TIMEOUT = 12000
// Teto do corpo da resposta da Adzuna (50 vagas cabem folgadas).
const MAX_UPSTREAM_BYTES = 5 * 1024 * 1024
// Sucesso fica 10 min no cache compartilhado por URL (cargo+local):
// buscas repetidas do mesmo cargo não gastam a cota da chave de novo.
const CACHE_SUCESSO =
  'public, s-maxage=600, stale-while-revalidate=1800'

// Requisição/resposta no formato mínimo que o handler usa. Na Vercel e
// na Vercel são os objetos do Node (IncomingMessage e
// ServerResponse), que satisfazem estes tipos; declarar o mínimo aqui
// evita depender de @types/node ou @vercel/node só para tipar a função.
export interface ApiRequest {
  method?: string
  url?: string
  headers?: Record<string, string | string[] | undefined>
}

export interface ApiResponse {
  statusCode: number
  setHeader(name: string, value: string): void
  end(body?: string): void
}

// Resposta da consulta externa, no mínimo usado: status, ok e o corpo
// em JSON ainda não conferido (unknown até a validação abaixo).
export interface UpstreamResponse {
  ok: boolean
  status: number
  headers?: { get(name: string): string | null }
  body?: { getReader(): unknown } | null
  json(): Promise<unknown>
  text(): Promise<string>
}

export type Fetcher = (
  input: string | URL,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<UpstreamResponse>

// Variáveis de ambiente que esta função lê. As credenciais existem só
// no servidor; nenhum valor delas volta na resposta.
export interface AdzunaEnv {
  ADZUNA_APP_ID?: string
  ADZUNA_APP_KEY?: string
}

export interface AdzunaOptions {
  env?: AdzunaEnv
  fetcher?: Fetcher
}

// process.env lido via globalThis para tipar sem @types/node; em
// execução é o mesmo objeto de variáveis de ambiente do Node.
function runtimeEnv(): AdzunaEnv {
  const runtime = globalThis as {
    process?: { env?: Record<string, string | undefined> }
  }
  return runtime.process?.env ?? {}
}

// Erro sempre com no-store; sucesso usa o cache compartilhado curto
// (CACHE_SUCESSO) para não gastar cota repetindo a mesma busca.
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
 * Trata GET /api/adzuna?query=<cargo>&location=<local opcional>.
 *
 * `env` e `fetcher` são injetáveis para os testes rodarem sem rede e sem
 * credenciais reais. Os códigos de erro distinguem o problema para a
 * interface mostrar a mensagem certa: 400 entrada inválida, 503 servidor
 * sem credenciais/configuração, 502 a Adzuna falhou ou respondeu algo
 * inesperado, 504 ela demorou demais. O limite de 100 caracteres por campo
 * evita consulta abusiva gastando a cota da chave.
 */
export async function handleAdzunaRequest(
  request: ApiRequest,
  response: ApiResponse,
  { env = runtimeEnv(), fetcher = globalThis.fetch as Fetcher }: AdzunaOptions = {},
): Promise<void> {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    respond(response, 405, { error: 'Método não permitido.' })
    return
  }

  // Limite por IP antes de gastar cota da chave (30/min é muito acima
  // do uso real de uma pessoa buscando vagas).
  if (!dentroDoLimite(request, response, 'adzuna', 30)) return

  const params = new URL(request.url || '/', 'http://localhost').searchParams
  const query = (params.get('query') || '').trim()
  const location = (params.get('location') || '').trim()

  if (!query || query.length > 100 || location.length > 100) {
    respond(response, 400, {
      error: 'Informe um cargo e use até 100 caracteres por campo.',
    })
    return
  }

  const appId = env.ADZUNA_APP_ID
  const appKey = env.ADZUNA_APP_KEY
  if (!appId || !appKey) {
    respond(response, 503, {
      error: 'Configure ADZUNA_APP_ID e ADZUNA_APP_KEY no backend.',
    })
    return
  }

  if (typeof fetcher !== 'function') {
    respond(response, 503, { error: 'O backend não pode consultar a Adzuna.' })
    return
  }

  // Só cargo e local vêm da pessoa usuária; credenciais e tamanho da
  // página são definidos aqui, no servidor, nunca aceitos da requisição.
  const url = new URL(ADZUNA_API_URL)
  url.searchParams.set('app_id', appId)
  url.searchParams.set('app_key', appKey)
  url.searchParams.set('results_per_page', '50')
  url.searchParams.set('what', query)
  url.searchParams.set('content-type', 'application/json')
  if (location) url.searchParams.set('where', location)

  // Sem timeout, uma Adzuna travada seguraria a função serverless (e a
  // busca na tela) até o limite da plataforma.
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)

  try {
    const upstream = await fetcher(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })

    if (!upstream.ok) {
      respond(response, 502, {
        error: `A Adzuna respondeu com o código ${upstream.status}.`,
      })
      return
    }

    const payload = JSON.parse(
      await lerTextoComLimite(upstream, MAX_UPSTREAM_BYTES, 'json'),
    ) as { results?: unknown } | null
    if (!Array.isArray(payload?.results)) {
      respond(response, 502, { error: 'A resposta da Adzuna é inválida.' })
      return
    }

    respond(response, 200, payload, CACHE_SUCESSO)
  } catch (error) {
    const aborted =
      (error as { name?: unknown } | null)?.name === 'AbortError'
    respond(response, aborted ? 504 : 502, {
      error: aborted
        ? 'A Adzuna demorou demais para responder.'
        : 'Não foi possível consultar a Adzuna.',
    })
  } finally {
    clearTimeout(timeout)
  }
}

export default handleAdzunaRequest
