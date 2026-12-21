import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  DEMO_APPLICATIONS,
  DEMO_JOBS,
  DEMO_PROFILE,
  DEMO_PROFILE_NAME,
  createDemoState,
  getDemoMatches,
  getDemoStudyPlan,
  moveDemoApplication,
  trackDemoJob,
} from './demo.ts'
import { matchJob } from './match.ts'

test('demo data is clearly fictional and points to no real person or job', () => {
  assert.match(DEMO_PROFILE_NAME, /exemplo/i)
  assert.equal(DEMO_PROFILE.linkedinUrl, '')

  for (const job of DEMO_JOBS) {
    assert.match(job.title, /exemplo/i)
    assert.match(job.company, /exemplo/i)
    assert.match(job.company, /fictícia/i)
    assert.match(job.description, /fictícia/i)
    // Sem URL: não existe anúncio real para abrir a partir da demo.
    assert.equal('url' in job, false)
    assert.equal('sourceUrl' in job, false)
  }

  for (const application of DEMO_APPLICATIONS) {
    assert.match(application.title, /exemplo/i)
    assert.match(application.company, /fictícia/i)
  }
})

test('demo scores come from the real match engine, not handwritten numbers', () => {
  const state = createDemoState()
  const matches = getDemoMatches(state)

  for (const { job, match } of matches) {
    assert.deepEqual(
      match,
      matchJob(state.profile, {
        title: job.title,
        description: job.description,
      }),
    )
  }

  // As quatro respostas do cálculo aparecem uma vez cada, para a
  // demonstração mostrar alta, média, baixa e o caso sem dados.
  assert.deepEqual(
    matches.map(({ match }) => match.level).sort(),
    ['high', 'low', 'medium', 'unknown'],
  )
})

test('demo job without recognized skills gets no invented score', () => {
  const unknown = getDemoMatches(createDemoState()).find(
    ({ match }) => match.level === 'unknown',
  )

  assert.ok(unknown)
  assert.equal(unknown.match.score, null)
  assert.deepEqual(unknown.match.have, [])
  assert.deepEqual(unknown.match.missing, [])
})

test('each demo visit starts from a fresh copy that cannot mutate the source data', () => {
  const first = createDemoState()
  first.profile.skills.push('docker')
  first.jobs[0].title = 'Título alterado na visita'
  first.applications[0].status = 'closed'

  const second = createDemoState()
  assert.equal(second.profile.skills.includes('docker'), false)
  assert.notEqual(second.jobs[0].title, 'Título alterado na visita')
  assert.notEqual(second.applications[0].status, 'closed')
  assert.equal(DEMO_PROFILE.skills.includes('docker'), false)
})

test('moving a demo application status is pure and stays in memory', () => {
  const state = createDemoState()
  const target = state.applications[0]
  const moved = moveDemoApplication(state.applications, target.id, 'offer')

  assert.equal(
    moved.find((application) => application.id === target.id).status,
    'offer',
  )
  // A lista original não muda: sair e voltar mostra o estado inicial.
  assert.equal(state.applications[0].status, target.status)
  assert.notEqual(moved, state.applications)
})

test('tracking a demo job adds it once and never duplicates the card', () => {
  const state = createDemoState()
  const untracked = state.jobs.find(
    (job) =>
      !state.applications.some((application) => application.jobId === job.id),
  )
  assert.ok(untracked)

  const tracked = trackDemoJob(state.applications, untracked)
  assert.equal(tracked.length, state.applications.length + 1)
  assert.equal(tracked[0].jobId, untracked.id)
  assert.equal(tracked[0].status, 'saved')
  assert.match(tracked[0].company, /fictícia/i)

  assert.equal(trackDemoJob(tracked, untracked), tracked)
})

test('demo study plan aggregates the fictional gaps, led by TypeScript', () => {
  const plan = getDemoStudyPlan(createDemoState())

  assert.ok(plan.length > 0)
  assert.equal(plan[0].skillId, 'typescript')
  assert.equal(plan[0].jobCount, 2)
})

test('demo code never touches real persistence or storage keys', () => {
  // Guarda de privacidade: a demonstração não pode ler nem escrever
  // perfil/candidaturas reais. Se um dia alguém importar um módulo de
  // persistência ou usar armazenamento aqui, este teste quebra antes
  // de a contaminação chegar a quem visita.
  const files = [
    './demo.ts',
    '../app/demo/page.tsx',
    '../app/demo/demo-experience.tsx',
  ]
  const forbidden = [
    /from\s+['"][^'"]*(profile|applications|resumeStorage|backup|careerTools|studyPlanStorage)[^'"]*['"]/,
    /\blocalStorage\s*[.[]/,
    /\bsessionStorage\s*[.[]/,
    /\bindexedDB\s*[.]/,
    /trilha-de-vagas\./,
    /\bsaveProfile\s*\(/,
    /\bsaveApplications\s*\(/,
    /\bloadProfile\s*\(/,
    /\bloadApplications\s*\(/,
  ]

  for (const file of files) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8')
    // Comentários explicam a regra e citam os nomes proibidos; a
    // guarda vale para o código, então eles saem antes da conferência.
    const code = source
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    for (const pattern of forbidden) {
      assert.doesNotMatch(code, pattern, `${file} matches ${pattern}`)
    }
  }
})
