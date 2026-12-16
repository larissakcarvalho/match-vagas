import assert from 'node:assert/strict'
import test from 'node:test'
import { handleSourcesRequest } from '../api/sources.js'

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

test('proxies only the allowlisted public job feeds', async () => {
  const response = createResponse()
  let upstreamUrl
  const payload = { jobs: [{ title: 'Developer' }] }

  await handleSourcesRequest(
    { method: 'GET', url: '/api/sources?source=himalayas' },
    response,
    {
      fetcher: async (url) => {
        upstreamUrl = url
        return { ok: true, status: 200, json: async () => payload }
      },
    },
  )

  assert.equal(response.statusCode, 200)
  assert.equal(upstreamUrl, 'https://himalayas.app/jobs/api?limit=100')
  assert.deepEqual(JSON.parse(response.body), payload)
})

test('rejects unknown sources without calling upstream', async () => {
  const response = createResponse()
  let fetchCalled = false

  await handleSourcesRequest(
    { method: 'GET', url: '/api/sources?source=example' },
    response,
    {
      fetcher: async () => {
        fetchCalled = true
      },
    },
  )

  assert.equal(response.statusCode, 400)
  assert.equal(fetchCalled, false)
})

test('reports upstream failures with the source name', async () => {
  const response = createResponse()

  await handleSourcesRequest(
    { method: 'GET', url: '/api/sources?source=workingnomads' },
    response,
    {
      fetcher: async () => ({ ok: false, status: 503 }),
    },
  )

  assert.equal(response.statusCode, 502)
  assert.match(JSON.parse(response.body).error, /Working Nomads/)
})
