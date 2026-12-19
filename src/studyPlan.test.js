import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildStudyPlan,
  parseStudyPlanSnapshot,
  serializeStudyPlanSnapshot,
  summarizeStudyMatches,
} from './studyPlan.ts'

function match({ score, have = [], missing = [], required, roleBonus = false }) {
  return {
    score,
    haveIds: have,
    missingIds: missing,
    requiredIds: required ?? [...have, ...missing],
    roleBonus,
  }
}

test('agrega habilidades que faltam por frequência', () => {
  const plan = buildStudyPlan([
    match({ score: 50, have: ['react'], missing: ['typescript'] }),
    match({ score: 33, have: ['react'], missing: ['typescript', 'docker'] }),
    match({ score: null, missing: ['typescript'] }),
  ])
  assert.equal(plan[0].skillId, 'typescript')
  assert.equal(plan[0].jobCount, 2)
  assert.equal(plan[1].skillId, 'docker')
})

test('conta vagas que subiriam de faixa com a habilidade', () => {
  // 1 de 3 = 33% (baixa); com uma a mais, 2 de 3 = 67% (média).
  const plan = buildStudyPlan([
    match({ score: 33, have: ['react'], missing: ['typescript', 'docker'] }),
    // 4 de 5 = 80% (alta); já está na faixa máxima, não destrava faixa.
    match({
      score: 80,
      have: ['react', 'node', 'css', 'html'],
      missing: ['typescript'],
    }),
  ])
  const typescript = plan.find((item) => item.skillId === 'typescript')
  assert.equal(typescript.jobCount, 2)
  assert.equal(typescript.unlockCount, 1)
})

test('sem vagas comparáveis, plano vazio', () => {
  assert.deepEqual(buildStudyPlan([]), [])
  assert.deepEqual(buildStudyPlan([match({ score: null })]), [])
})

test('contexto distingue busca sem dados de busca sem faltas', () => {
  const summary = summarizeStudyMatches([
    match({ score: null }),
    match({ score: 100, have: ['react'] }),
    match({ score: 50, have: ['react'], missing: ['typescript'] }),
  ])
  assert.deepEqual(summary, {
    analyzedCount: 3,
    comparableCount: 2,
    withMissingCount: 1,
  })
})

test('cópia do plano sobrevive ao recarregar, mas não a troca de perfil', () => {
  const plan = buildStudyPlan([
    match({ score: 50, have: ['react'], missing: ['typescript'] }),
  ])
  const serialized = serializeStudyPlanSnapshot({
    plan,
    skills: ['react', 'node'],
    savedAt: '2026-12-19T12:00:00.000Z',
  })

  const restored = parseStudyPlanSnapshot(serialized, ['node', 'react'])
  assert.equal(restored.plan[0].skillId, 'typescript')
  assert.equal(restored.savedAt, '2026-12-19T12:00:00.000Z')

  // Perfil mudou: a cópia antiga não pode fingir ser o plano atual.
  assert.equal(parseStudyPlanSnapshot(serialized, ['react']), null)
  assert.equal(parseStudyPlanSnapshot('não é json', ['react']), null)
  assert.equal(
    serializeStudyPlanSnapshot({ plan: [], skills: [], savedAt: 'x' }),
    null,
  )
})
