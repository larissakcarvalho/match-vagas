import assert from 'node:assert/strict'
import test from 'node:test'
import { buildStudyPlan } from './studyPlan.js'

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
