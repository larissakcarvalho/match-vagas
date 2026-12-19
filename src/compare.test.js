import assert from 'node:assert/strict'
import test from 'node:test'
import {
  describeCompareSelection,
  MAX_COMPARE_JOBS,
  pruneCompareSelection,
  toggleCompareSelection,
} from './compare.ts'

test('seleciona e desseleciona vagas para comparar', () => {
  const added = toggleCompareSelection([], 'vaga-1')
  assert.deepEqual(added.compareIds, ['vaga-1'])
  assert.equal(added.added, true)
  assert.equal(added.message, '')

  const removed = toggleCompareSelection(added.compareIds, 'vaga-1')
  assert.deepEqual(removed.compareIds, [])
  assert.equal(removed.added, false)
})

test('limite de 3 vagas avisa em vez de ignorar o clique', () => {
  const full = ['vaga-1', 'vaga-2', 'vaga-3']
  assert.equal(full.length, MAX_COMPARE_JOBS)

  const blocked = toggleCompareSelection(full, 'vaga-4')
  assert.deepEqual(blocked.compareIds, full)
  assert.match(blocked.message, /já selecionou 3 vagas/)
})

test('nova busca mantém seleção que ainda existe nos resultados', () => {
  const jobs = [{ id: 'vaga-2' }, { id: 'vaga-5' }]
  assert.deepEqual(pruneCompareSelection(['vaga-1', 'vaga-2'], jobs), [
    'vaga-2',
  ])
  assert.deepEqual(pruneCompareSelection(['vaga-1'], []), [])
  assert.deepEqual(pruneCompareSelection(null, jobs), [])
})

test('barra de comparação diz quantas faltam para comparar', () => {
  assert.equal(describeCompareSelection(0), '')
  assert.match(describeCompareSelection(1), /Selecione mais 1 ou 2/)
  assert.equal(
    describeCompareSelection(2),
    '2 vagas selecionadas para comparar.',
  )
})
