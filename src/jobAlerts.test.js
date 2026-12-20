import test from 'node:test'
import assert from 'node:assert/strict'
import { parseJobAlertPreferences, selectNewCompatibleJobs } from './jobAlerts.ts'
import { jobIdentity } from './careerTools.ts'

const job = (id, score) => ({
  job: { id, title: id, company: 'X', sourceUrl: `https://exemplo.test/${id}` },
  match: { score },
})

test('preferências inválidas voltam ao padrão 70% ligado', () => {
  assert.deepEqual(parseJobAlertPreferences(null), { enabled: true, threshold: 70 })
  assert.deepEqual(parseJobAlertPreferences({ enabled: false, threshold: 55 }), {
    enabled: false,
    threshold: 70,
  })
})

test('seleciona só vagas novas acima do limiar, melhores antes', () => {
  const entries = [job('a', 80), job('b', 95), job('c', 60), job('d', 99)]
  const jobs = entries.map((e) => e.job)
  const matches = new Map(entries.map((e) => [e.job.id, e.match]))
  const newIds = new Set(jobs.slice(0, 3).map((j) => jobIdentity(j)))
  const result = selectNewCompatibleJobs(jobs, matches, newIds, {
    enabled: true,
    threshold: 70,
  })
  assert.deepEqual(result.map((j) => j.id), ['b', 'a'])
})

test('alerta desligado não seleciona nada', () => {
  const { job: j, match } = job('a', 100)
  assert.deepEqual(
    selectNewCompatibleJobs([j], new Map([[j.id, match]]), new Set([jobIdentity(j)]), {
      enabled: false,
      threshold: 40,
    }),
    [],
  )
})
