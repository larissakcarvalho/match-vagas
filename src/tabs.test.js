import assert from 'node:assert/strict'
import test from 'node:test'
import { hashForTab, isValidTab, nextTabId, tabFromHash, TABS } from './tabs.ts'

test('abas principais na ordem do fluxo', () => {
  assert.deepEqual(
    TABS.map((tab) => tab.id),
    ['buscar', 'perfil', 'candidaturas', 'acompanhamento'],
  )
})

test('hash da URL escolhe a aba, incluindo âncoras antigas', () => {
  assert.equal(tabFromHash('#buscar'), 'buscar')
  assert.equal(tabFromHash('#perfil'), 'perfil')
  assert.equal(tabFromHash('#meu-perfil'), 'perfil')
  assert.equal(tabFromHash('#candidaturas'), 'candidaturas')
  assert.equal(tabFromHash('#plano-de-estudos'), 'acompanhamento')
  assert.equal(tabFromHash('#acompanhamento'), 'acompanhamento')
})

test('hash desconhecido não troca de aba', () => {
  assert.equal(tabFromHash('#conteudo'), null)
  assert.equal(tabFromHash(''), null)
  assert.equal(tabFromHash(undefined), null)
})

test('hashForTab e isValidTab', () => {
  assert.equal(hashForTab('perfil'), '#perfil')
  assert.equal(isValidTab('buscar'), true)
  assert.equal(isValidTab('outra'), false)
})

test('setas, Home e End navegam entre as abas', () => {
  assert.equal(nextTabId('buscar', 'ArrowRight'), 'perfil')
  assert.equal(nextTabId('acompanhamento', 'ArrowRight'), 'buscar')
  assert.equal(nextTabId('buscar', 'ArrowLeft'), 'acompanhamento')
  assert.equal(nextTabId('candidaturas', 'Home'), 'buscar')
  assert.equal(nextTabId('perfil', 'End'), 'acompanhamento')
  assert.equal(nextTabId('perfil', 'Enter'), 'perfil')
})
