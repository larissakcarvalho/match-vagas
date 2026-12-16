import assert from 'node:assert/strict'
import test from 'node:test'
import {
  countHighMatches,
  filterByMinScore,
  sortByMatchScore,
} from './ranking.js'

const items = [
  { id: 'media', score: 55 },
  { id: 'sem-dados', score: null },
  { id: 'alta', score: 90 },
  { id: 'baixa', score: 20 },
  { id: 'outra-alta', score: 90 },
  { id: 'sem-dados-2', score: null },
]
const getScore = (item) => item.score

test('sorts by match score, highest first, with no-data items last', () => {
  const sorted = sortByMatchScore(items, getScore)
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['alta', 'outra-alta', 'media', 'baixa', 'sem-dados', 'sem-dados-2'],
  )
})

test('sorting does not mutate the original list', () => {
  const original = [...items]
  sortByMatchScore(items, getScore)
  assert.deepEqual(items, original)
})

test('filters by minimum score and reports how many were hidden', () => {
  const { visible, hiddenCount } = filterByMinScore(items, getScore, 70)
  assert.deepEqual(
    visible.map((item) => item.id),
    ['alta', 'outra-alta'],
  )
  assert.equal(hiddenCount, 4)
})

test('minimum score of zero keeps everything, including no-data items', () => {
  const { visible, hiddenCount } = filterByMinScore(items, getScore, 0)
  assert.equal(visible.length, items.length)
  assert.equal(hiddenCount, 0)
})

test('counts only high matches (70% or more)', () => {
  assert.equal(countHighMatches(items, getScore), 2)
  assert.equal(countHighMatches([], getScore), 0)
})
