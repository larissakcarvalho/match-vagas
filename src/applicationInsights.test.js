import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getSearchStats,
  getStaleApplications,
} from './applicationInsights.ts'

const NOW = new Date('2026-12-16T12:00:00Z')

function application(status, updatedAt, extra = {}) {
  return { id: status + updatedAt, status, updatedAt, createdAt: updatedAt, appliedAt: '', ...extra }
}

test('candidatura aplicada há 7+ dias vira lembrete; 14+ é urgente', () => {
  const stale = getStaleApplications(
    [
      application('applied', '2026-12-10T12:00:00Z'), // 6 dias: não
      application('applied', '2026-12-09T12:00:00Z'), // 7 dias: atenção
      application('interview', '2026-11-30T12:00:00Z'), // 16 dias: urgente
      application('saved', '2026-11-01T12:00:00Z'), // salva: não é processo ativo
      application('closed', '2026-11-01T12:00:00Z'),
    ],
    NOW,
  )
  assert.equal(stale.length, 2)
  assert.equal(stale[0].level, 'urgent')
  assert.equal(stale[0].days, 16)
  assert.equal(stale[1].level, 'attention')
})

test('estatísticas: status, taxa de avanço e semanas', () => {
  const stats = getSearchStats([
    application('saved', '2026-12-14T12:00:00Z'),
    application('applied', '2026-12-14T12:00:00Z', { appliedAt: '2026-12-14' }),
    application('applied', '2026-12-07T12:00:00Z', { appliedAt: '2026-12-07' }),
    application('interview', '2026-12-08T12:00:00Z', { appliedAt: '2026-12-08' }),
    application('offer', '2026-12-09T12:00:00Z', { appliedAt: '2026-12-09' }),
    application('closed', '2026-12-01T12:00:00Z', { appliedAt: '2026-12-01' }),
  ])
  assert.equal(stats.total, 6)
  assert.equal(stats.byStatus.applied, 2)
  assert.equal(stats.sent, 4)
  assert.equal(stats.advanced, 2)
  assert.equal(stats.advanceRate, 50)
  assert.ok(stats.weekly.length >= 2)
  assert.equal(
    stats.weekly.reduce((sum, week) => sum + week.count, 0),
    6,
  )
})

test('sem candidaturas enviadas, taxa é null (sem inventar)', () => {
  const stats = getSearchStats([application('saved', '2026-12-14T12:00:00Z')])
  assert.equal(stats.advanceRate, null)
})
