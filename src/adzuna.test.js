import assert from 'node:assert/strict'
import test from 'node:test'
import { handleAdzunaRequest } from './server/adzuna.ts'

function createResponse() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value
    },
    end(body) {
      this.body = body
    },
  }
}

test('requires Adzuna credentials without exposing them to the client', async () => {
  const response = createResponse()

  await handleAdzunaRequest(
    { method: 'GET', url: '/api/adzuna?query=designer' },
    response,
    { env: {} },
  )

  assert.equal(response.statusCode, 503)
  assert.match(JSON.parse(response.body).error, /ADZUNA_APP_ID/)
})

test('queries only the Brazil Adzuna API and returns its listings', async () => {
  const response = createResponse()
  let upstreamUrl
  const payload = { results: [{ id: 'job-1' }] }

  await handleAdzunaRequest(
    {
      method: 'GET',
      url: '/api/adzuna?query=analista%20de%20dados&location=S%C3%A3o%20Paulo',
    },
    response,
    {
      env: { ADZUNA_APP_ID: 'test-app-id', ADZUNA_APP_KEY: 'test-app-key' },
      fetcher: async (url) => {
        upstreamUrl = new URL(url)
        return {
          ok: true,
          status: 200,
          json: async () => payload,
        }
      },
    },
  )

  assert.equal(response.statusCode, 200)
  assert.deepEqual(JSON.parse(response.body), payload)
  assert.equal(upstreamUrl.pathname, '/v1/api/jobs/br/search/1')
  assert.equal(upstreamUrl.searchParams.get('what'), 'analista de dados')
  assert.equal(upstreamUrl.searchParams.get('where'), 'São Paulo')
  assert.equal(upstreamUrl.searchParams.get('app_id'), 'test-app-id')
  assert.equal(upstreamUrl.searchParams.get('app_key'), 'test-app-key')
  assert.doesNotMatch(response.body, /test-app-(?:id|key)/)
})

test('rejects invalid Adzuna requests before making an upstream call', async () => {
  const response = createResponse()
  let fetchCalled = false

  await handleAdzunaRequest(
    { method: 'GET', url: '/api/adzuna?query=' },
    response,
    {
      env: { ADZUNA_APP_ID: 'test-app-id', ADZUNA_APP_KEY: 'test-app-key' },
      fetcher: async () => {
        fetchCalled = true
      },
    },
  )

  assert.equal(response.statusCode, 400)
  assert.equal(fetchCalled, false)
})
