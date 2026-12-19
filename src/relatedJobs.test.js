import assert from 'node:assert/strict'
import test from 'node:test'
import { matchJob } from './match.ts'
import { filterByMinScore } from './ranking.ts'
import { classifyJobMatch, partitionRelatedJobs } from './relatedJobs.js'

const profile = {
  skills: ['react', 'nodejs', 'mysql'],
  desiredRoles: ['Desenvolvedora Full Stack'],
}

function classify(title, description, prof = profile) {
  return classifyJobMatch(prof, matchJob(prof, { title, description }))
}

test('high and medium matches stay in the main results', () => {
  assert.equal(
    classify('Desenvolvedora', 'React, Node.js e MySQL.').group,
    'main',
  )
  // 1 de 2 habilidades = 50% (média) também é principal.
  assert.equal(classify('Desenvolvedora', 'React e TypeScript.').group, 'main')
})

test('partial match becomes a suggestion with the have/total reason', () => {
  // 1 de 4 habilidades = 25%.
  const result = classify(
    'Desenvolvedora',
    'React, TypeScript, GraphQL e Docker.',
  )
  assert.equal(result.group, 'suggestion')
  assert.deepEqual(result.reasons, ['Você tem 1 de 4 habilidades pedidas'])
})

test('desired role in the title suggests even without common skills', () => {
  const result = classify(
    'Desenvolvedora Full Stack Júnior',
    'Java e Spring Boot.',
  )
  assert.equal(result.group, 'suggestion')
  assert.ok(result.reasons.includes('Combina com seu cargo desejado'))
})

test('desired role suggests even when there is no score data', () => {
  const result = classify(
    'Desenvolvedora Full Stack',
    'Pessoa organizada e proativa.',
  )
  assert.equal(result.group, 'suggestion')
  assert.deepEqual(result.reasons, ['Combina com seu cargo desejado'])
})

test('adjacent skills from the same area suggest with an honest zero', () => {
  // Perfil tem React (Frontend); a vaga pede Vue.js e Angular (Frontend).
  const match = matchJob(profile, {
    title: 'Desenvolvedora front-end',
    description: 'Vue.js e Angular.',
  })
  assert.equal(match.score, 0)
  const result = classifyJobMatch(profile, match)
  assert.equal(result.group, 'suggestion')
  assert.equal(result.reasons.length, 1)
  assert.match(result.reasons[0], /tecnologias próximas das suas/)
  assert.match(result.reasons[0], /Vue\.js \(Frontend\)/)
})

test('no relation at all is not suggested', () => {
  // Backend Java/Spring: nenhuma habilidade em comum, cargo diferente e
  // nenhuma área em comum com React/Node/MySQL? Node é Backend, então usa
  // um perfil só de frontend para isolar o caso sem relação.
  const frontendOnly = { skills: ['react'], desiredRoles: [] }
  assert.equal(
    classify('Desenvolvedora Java', 'Java e Spring Boot.', frontendOnly)
      .group,
    'unrelated',
  )
  assert.equal(
    classify('Analista de operações', 'Pessoa organizada.').group,
    'unrelated',
  )
})

test('empty profile never invents suggestions', () => {
  const empty = { skills: [], desiredRoles: [] }
  assert.equal(
    classify('Desenvolvedora Full Stack', 'React e Node.js.', empty).group,
    'unrelated',
  )
  assert.equal(classifyJobMatch(null, null).group, 'unrelated')
})

test('partition separates suggestions, sorted by score, keeping the rest', () => {
  const jobs = [
    { id: 'parcial-fraca', title: 'Dev', description: 'React, TypeScript, GraphQL, Docker e Kubernetes.' },
    { id: 'principal', title: 'Dev', description: 'React, Node.js e MySQL.' },
    { id: 'sem-relacao', title: 'Analista', description: 'Pessoa organizada.' },
    { id: 'parcial-forte', title: 'Dev', description: 'React, Node.js, TypeScript, GraphQL, Docker, Kubernetes e AWS.' },
  ]
  const matches = new Map(
    jobs.map((job) => [job.id, matchJob(profile, job)]),
  )
  const { primary, suggestions } = partitionRelatedJobs(
    jobs,
    (job) => matches.get(job.id),
    profile,
  )

  assert.deepEqual(
    primary.map((job) => job.id),
    ['principal', 'sem-relacao'],
  )
  // 2 de 7 (~29%) antes de 1 de 5 (20%).
  assert.deepEqual(
    suggestions.map(({ item }) => item.id),
    ['parcial-forte', 'parcial-fraca'],
  )
  assert.ok(suggestions.every(({ reasons }) => reasons.length > 0))
})

test('suggestions are not hidden or counted by the minimum-score filter', () => {
  const jobs = [
    { id: 'principal', title: 'Dev', description: 'React, Node.js e MySQL.' },
    { id: 'sugestao', title: 'Dev', description: 'React, TypeScript, GraphQL e Docker.' },
    { id: 'sem-dados', title: 'Analista', description: 'Pessoa organizada.' },
  ]
  const matches = new Map(
    jobs.map((job) => [job.id, matchJob(profile, job)]),
  )
  const { primary, suggestions } = partitionRelatedJobs(
    jobs,
    (job) => matches.get(job.id),
    profile,
  )
  const { visible, hiddenCount } = filterByMinScore(
    primary,
    (job) => matches.get(job.id)?.score ?? null,
    70,
  )

  // A sugestão (25%) fica fora da lista principal e do filtro: quem a
  // mostra/esconde é a área própria dela, rotulada como abaixo do filtro.
  assert.deepEqual(
    visible.map((job) => job.id),
    ['principal'],
  )
  assert.equal(hiddenCount, 1) // só a vaga sem dados
  assert.deepEqual(
    suggestions.map(({ item }) => item.id),
    ['sugestao'],
  )
  assert.ok(suggestions[0].match.score < 70)
})
