// Proxy das fontes remotas sem CORS liberado para o navegador (Himalayas,
// Working Nomads e Jobspresso). Só repassa feeds públicos de uma lista fixa de fontes,
// sem chave e sem receber dados da pessoa usuária.
const REQUEST_TIMEOUT = 12000

const UPSTREAM_SOURCES = {
  himalayas: {
    name: 'Himalayas',
    url: 'https://himalayas.app/jobs/api?limit=100',
    isValid: (payload) => Array.isArray(payload?.jobs),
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

function respond(response, status, payload) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(payload))
}

export async function handleSourcesRequest(
  request,
  response,
  { fetcher = globalThis.fetch } = {},
) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    respond(response, 405, { error: 'Método não permitido.' })
    return
  }

  const params = new URL(request.url || '/', 'http://localhost').searchParams
  const source = UPSTREAM_SOURCES[params.get('source')]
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

    const payload =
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
      response.end(payload)
      return
    }

    respond(response, 200, payload)
  } catch (error) {
    respond(response, error?.name === 'AbortError' ? 504 : 502, {
      error:
        error?.name === 'AbortError'
          ? `A ${source.name} demorou demais para responder.`
          : `Não foi possível consultar a ${source.name}.`,
    })
  } finally {
    clearTimeout(timeout)
  }
}

export default handleSourcesRequest
