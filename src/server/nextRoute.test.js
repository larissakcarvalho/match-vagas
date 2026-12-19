import assert from 'node:assert/strict'
import test from 'node:test'
import { runServerHandler } from './nextRoute.ts'

test('adaptador entrega método e URL e devolve status, cabeçalhos e corpo do handler', async () => {
  let received
  const handler = async (request, response) => {
    received = request
    response.statusCode = 400
    response.setHeader('Content-Type', 'application/json; charset=utf-8')
    response.setHeader('Cache-Control', 'no-store')
    response.end(JSON.stringify({ error: 'entrada inválida' }))
  }

  const response = await runServerHandler(
    handler,
    new Request('http://localhost/api/adzuna?query=', { method: 'GET' }),
  )

  assert.equal(received.method, 'GET')
  assert.equal(received.url, 'http://localhost/api/adzuna?query=')
  assert.equal(response.status, 400)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { error: 'entrada inválida' })
})

test('adaptador preserva corpo não-JSON e cabeçalho Allow do handler', async () => {
  const handler = async (request, response) => {
    response.setHeader('Allow', 'GET')
    response.statusCode = 405
    response.setHeader('Content-Type', 'application/rss+xml; charset=utf-8')
    response.end('<rss></rss>')
  }

  const response = await runServerHandler(
    handler,
    new Request('http://localhost/api/sources', { method: 'POST' }),
  )

  assert.equal(response.status, 405)
  assert.equal(response.headers.get('allow'), 'GET')
  assert.match(response.headers.get('content-type'), /rss\+xml/)
  assert.equal(await response.text(), '<rss></rss>')
})
