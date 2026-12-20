import test from 'node:test'
import assert from 'node:assert/strict'
import { explainMatch } from './matchExplanation.ts'

test('explica pontos positivos, lacunas e bônus de cargo', () => {
  const result = explainMatch({
    score: 77,
    level: 'high',
    have: ['React', 'Node.js'],
    missing: ['TypeScript'],
    required: ['React', 'Node.js', 'TypeScript'],
    haveIds: [],
    missingIds: [],
    requiredIds: [],
    roleBonus: true,
  })
  assert.match(result.summary, /2 de 3/)
  assert.equal(result.positives.length, 2)
  assert.match(result.gaps[0], /TypeScript/)
})

test('sem nota não inventa explicação', () => {
  assert.equal(explainMatch(null), null)
  assert.equal(explainMatch({ score: null }), null)
})
