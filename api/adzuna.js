const ADZUNA_API_URL = 'https://api.adzuna.com/v1/api/jobs/br/search/1'
const REQUEST_TIMEOUT = 12000

function respond(response, status, payload) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(payload))
}

export async function handleAdzunaRequest(
  request,
  response,
  { env = process.env, fetcher = globalThis.fetch } = {},
) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET')
    respond(response, 405, { error: 'Método não permitido.' })
    return
  }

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

  const url = new URL(ADZUNA_API_URL)
  url.searchParams.set('app_id', appId)
  url.searchParams.set('app_key', appKey)
  url.searchParams.set('results_per_page', '50')
  url.searchParams.set('what', query)
  url.searchParams.set('content-type', 'application/json')
  if (location) url.searchParams.set('where', location)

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

    const payload = await upstream.json()
    if (!Array.isArray(payload?.results)) {
      respond(response, 502, { error: 'A resposta da Adzuna é inválida.' })
      return
    }

    respond(response, 200, payload)
  } catch (error) {
    respond(response, error?.name === 'AbortError' ? 504 : 502, {
      error:
        error?.name === 'AbortError'
          ? 'A Adzuna demorou demais para responder.'
          : 'Não foi possível consultar a Adzuna.',
    })
  } finally {
    clearTimeout(timeout)
  }
}

export default handleAdzunaRequest
