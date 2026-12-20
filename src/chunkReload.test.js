import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CHUNK_RELOAD_FLAG,
  clearSessionFlag,
  createChunkLoadError,
  decideChunkRecovery,
  friendlyFileErrorMessage,
  isChunkLoadError,
  PENDING_RESUME_READ_FLAG,
  readSessionFlag,
  writeSessionFlag,
} from './chunkReload.ts'

// O erro exato reportado no site publicado após o deploy.
const reportedError = new TypeError(
  'Failed to fetch dynamically imported module: ' +
    'https://match-vagas-tau.vercel.app/assets/pdfText-BT_soJ0S.js',
)

test('detects the reported stale-chunk error', () => {
  assert.equal(isChunkLoadError(reportedError), true)
})

test('detects chunk errors from other browsers and bundlers', () => {
  const messages = [
    'error loading dynamically imported module',
    'Importing a module script failed.',
    'Failed to load module script: Expected a JavaScript module script',
    'Loading chunk 42 failed.',
  ]
  for (const message of messages) {
    assert.equal(isChunkLoadError(new Error(message)), true, message)
  }

  const named = new Error('whatever')
  named.name = 'ChunkLoadError'
  assert.equal(isChunkLoadError(named), true)
})

test('detects a chunk error wrapped as cause', () => {
  const wrapped = createChunkLoadError(reportedError)
  assert.equal(isChunkLoadError(wrapped), true)
  assert.equal(isChunkLoadError(new Error('falhou', { cause: wrapped })), true)
})

test('does not flag ordinary file errors as chunk errors', () => {
  assert.equal(
    isChunkLoadError(new Error('Não foi possível ler este PDF.')),
    false,
  )
  assert.equal(isChunkLoadError(null), false)
  assert.equal(isChunkLoadError(undefined), false)
  assert.equal(isChunkLoadError('Failed to fetch dynamically imported module'), false)
})

test('reloads once for a chunk error, then offers the button', () => {
  assert.equal(
    decideChunkRecovery({ error: reportedError, alreadyReloaded: false }),
    'reload-once',
  )
  assert.equal(
    decideChunkRecovery({ error: reportedError, alreadyReloaded: true }),
    'show-reload-button',
  )
  assert.equal(
    decideChunkRecovery({
      error: new Error('Não foi possível ler este PDF.'),
      alreadyReloaded: false,
    }),
    'none',
  )
})

test('chunk error message is friendly pt-BR and keeps the resume safe', () => {
  const message = friendlyFileErrorMessage(reportedError, 'reserva')
  assert.match(message, /recarregue a página/i)
  assert.match(message, /currículo foi anexado/i)
  assert.doesNotMatch(message, /Failed to fetch|https?:\/\//)
})

test('technical browser messages become the pt-BR fallback', () => {
  const fallback = 'Não foi possível ler este arquivo.'
  const technical = [
    new TypeError('Failed to fetch'),
    new Error('NetworkError when attempting to fetch resource.'),
    new Error('Cannot read properties of undefined'),
    // Erro exato reportado ao anexar o PDF do currículo em 20/12/2026.
    new Error('Invalid `workerSrc` type.'),
    new Error('algo em https://exemplo.com/arquivo.js quebrou'),
    'erro sem objeto',
    null,
  ]
  for (const error of technical) {
    assert.equal(friendlyFileErrorMessage(error, fallback), fallback)
  }
})

test('app messages in pt-BR pass through unchanged', () => {
  const message =
    'Este PDF está protegido por senha. Remova a senha ou cole o texto do currículo abaixo.'
  assert.equal(friendlyFileErrorMessage(new Error(message), 'reserva'), message)
})

function fakeStorage() {
  const values = new Map()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
}

test('session flags round-trip and clear', () => {
  const storage = fakeStorage()
  assert.equal(readSessionFlag(CHUNK_RELOAD_FLAG, storage), false)
  assert.equal(writeSessionFlag(CHUNK_RELOAD_FLAG, storage), true)
  assert.equal(readSessionFlag(CHUNK_RELOAD_FLAG, storage), true)
  clearSessionFlag(CHUNK_RELOAD_FLAG, storage)
  assert.equal(readSessionFlag(CHUNK_RELOAD_FLAG, storage), false)
  assert.notEqual(CHUNK_RELOAD_FLAG, PENDING_RESUME_READ_FLAG)
})

test('session flags tolerate unavailable or throwing storage', () => {
  const throwing = {
    getItem() {
      throw new Error('denied')
    },
    setItem() {
      throw new Error('denied')
    },
    removeItem() {
      throw new Error('denied')
    },
  }
  assert.equal(readSessionFlag(CHUNK_RELOAD_FLAG, throwing), false)
  assert.equal(writeSessionFlag(CHUNK_RELOAD_FLAG, throwing), false)
  assert.equal(writeSessionFlag(CHUNK_RELOAD_FLAG, null), false)
  clearSessionFlag(CHUNK_RELOAD_FLAG, throwing)
})
