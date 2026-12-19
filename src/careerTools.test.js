import assert from 'node:assert/strict'
import test from 'node:test'
import {
  addApplicationNote,
  changeApplicationStatus,
  createApplication,
  ensureApplicationEvents,
  isValidApplication,
} from './applications.ts'
import {
  applicationsToCsv,
  buildCoverLetter,
  buildInterviewPrep,
  getWeeklyGoalProgress,
  markNewJobs,
  parseSeenJobsState,
  parseWeeklyGoal,
} from './careerTools.js'

const profile = {
  skills: ['react', 'nodejs', 'mysql'],
  desiredRoles: ['Desenvolvedora Full Stack'],
  linkedinUrl: 'https://www.linkedin.com/in/exemplo',
}

test('cover letter uses matched skills and profile data without inventing', () => {
  const letter = buildCoverLetter({
    profile,
    job: { title: 'Desenvolvedora Frontend', company: 'Aurora' },
    match: { have: ['React', 'Node.js'], missing: ['TypeScript'] },
  })

  assert.match(letter, /equipe da Aurora/)
  assert.match(letter, /vaga de Desenvolvedora Frontend na Aurora/)
  assert.match(letter, /Desenvolvedora Full Stack/)
  assert.match(letter, /React e Node\.js/)
  assert.doesNotMatch(letter, /TypeScript/)
  assert.match(letter, /linkedin\.com\/in\/exemplo/)
  assert.match(letter, /\[seu nome\]/)
})

test('cover letter falls back to profile skills without a match', () => {
  const letter = buildCoverLetter({
    profile: { skills: ['react'], desiredRoles: [], linkedinUrl: '' },
    job: { title: 'Dev', company: '' },
    match: null,
  })

  assert.match(letter, /Trabalho com React/)
  assert.doesNotMatch(letter, /LinkedIn/)
})

test('interview prep separates known and missing skills with honest tips', () => {
  const prep = buildInterviewPrep({
    profile,
    job: { title: 'Desenvolvedora Full Stack', company: 'Nuvem' },
    match: { have: ['React'], missing: ['Docker'] },
    projects: ['Match Vagas'],
  })

  assert.equal(prep.skillQuestions.length, 2)
  assert.match(prep.skillQuestions[0].question, /React/)
  assert.match(prep.skillQuestions[1].question, /Docker/)
  assert.match(prep.skillQuestions[1].tip, /honesta/i)
  assert.ok(prep.classicQuestions.some((item) => /Nuvem/.test(item.question)))
  assert.match(prep.pitch, /Desenvolvedora Full Stack/)
  assert.match(prep.pitch, /Match Vagas/)
})

test('interview pitch does not invent projects', () => {
  const prep = buildInterviewPrep({
    profile,
    job: { title: 'Dev', company: 'Aurora' },
    match: null,
  })

  assert.doesNotMatch(prep.pitch, /projetos como/)
})

test('first visit marks nothing as new; later unseen jobs are new', () => {
  const jobs = [
    { id: 'a', sourceUrl: 'https://example.com/a', postedAt: '2026-12-15' },
    { id: 'b', sourceUrl: 'https://example.com/b', postedAt: '2026-12-15' },
  ]
  const first = markNewJobs(jobs, parseSeenJobsState(null), new Date('2026-12-16T10:00:00Z'))
  assert.equal(first.newCount, 0)
  assert.equal(first.nextState.initialized, true)

  const second = markNewJobs(
    [
      ...jobs,
      { id: 'c', sourceUrl: 'https://example.com/c', postedAt: '2026-12-16T12:00:00Z' },
      { id: 'd', sourceUrl: 'https://example.com/d', postedAt: '2026-12-10' },
    ],
    first.nextState,
    new Date('2026-12-17T10:00:00Z'),
  )
  // c é nova e recente; d nunca foi vista mas é antiga (publicada antes
  // da última visita), então não ganha selo.
  assert.equal(second.newCount, 1)
  assert.equal(second.marked.find((item) => item.job.id === 'c').isNew, true)
  assert.equal(second.marked.find((item) => item.job.id === 'd').isNew, false)
})

test('csv export escapes commas, quotes and newlines', () => {
  const csv = applicationsToCsv(
    [
      {
        id: '1',
        company: 'Aurora, "Tech"',
        title: 'Dev\nFrontend',
        status: 'applied',
        appliedAt: '2026-12-16',
        url: 'https://example.com/vaga',
        notes: 'falar com "Ana", amanhã',
      },
    ],
    new Map([['1', 80]]),
  )

  const [header, row] = csv.split('\n').slice(0, 2)
  assert.match(header, /Empresa,Cargo,Status/)
  assert.match(row, /"Aurora, ""Tech"""/)
  assert.match(csv, /"Dev\nFrontend"/)
  assert.match(csv, /Candidatura enviada,2026-12-16/)
  assert.match(csv, /,80,/)
})

test('weekly goal counts this week and clamps the goal', () => {
  assert.equal(parseWeeklyGoal('abc'), 10)
  assert.equal(parseWeeklyGoal(0), 1)
  assert.equal(parseWeeklyGoal(500), 100)

  // Quarta-feira, 16/12/2026: semana de segunda 14 a domingo 20.
  const now = new Date(2026, 11, 16, 12, 0, 0)
  const applications = [
    { appliedAt: '2026-12-14', createdAt: '2026-12-14T10:00:00Z' },
    { appliedAt: '', createdAt: new Date(2026, 11, 16, 9).toISOString() },
    { appliedAt: '2026-12-07', createdAt: '2026-12-07T10:00:00Z' },
  ]
  const progress = getWeeklyGoalProgress(applications, 5, now)

  assert.equal(progress.count, 2)
  assert.equal(progress.remaining, 3)
  assert.equal(progress.percent, 40)
  assert.equal(progress.reached, false)
})

test('timeline: new application is born with a created event', () => {
  const application = createApplication(
    {
      title: 'Dev',
      company: 'Aurora',
      status: 'applied',
      appliedAt: '2026-12-16',
      url: '',
      notes: '',
    },
    { id: 'x', now: new Date('2026-12-16T10:00:00Z') },
  )

  assert.equal(application.events.length, 1)
  assert.equal(application.events[0].type, 'created')
  assert.equal(isValidApplication(application), true)
})

test('timeline: status change and manual note append events', () => {
  const base = createApplication(
    {
      title: 'Dev',
      company: 'Aurora',
      status: 'applied',
      appliedAt: '',
      url: '',
      notes: '',
    },
    { id: 'x', now: new Date('2026-12-16T10:00:00Z') },
  )
  const interviewed = changeApplicationStatus(
    base,
    'interview',
    new Date('2026-12-17T10:00:00Z'),
  )
  assert.equal(interviewed.status, 'interview')
  assert.equal(interviewed.events.length, 2)
  assert.equal(interviewed.events[1].from, 'applied')
  assert.equal(interviewed.events[1].to, 'interview')

  const noted = addApplicationNote(
    interviewed,
    '  Entrevista marcada para sexta  ',
    new Date('2026-12-17T11:00:00Z'),
  )
  assert.equal(noted.events.length, 3)
  assert.equal(noted.events[2].text, 'Entrevista marcada para sexta')
  assert.equal(addApplicationNote(noted, '   '), noted)
  assert.equal(changeApplicationStatus(noted, 'interview'), noted)
})

test('timeline: old applications without events stay valid and synthesize', () => {
  const old = {
    id: 'old',
    title: 'Dev',
    company: 'Aurora',
    status: 'applied',
    appliedAt: '2026-12-10',
    url: '',
    notes: '',
    createdAt: '2026-12-09T10:00:00.000Z',
    updatedAt: '2026-12-10T10:00:00.000Z',
  }

  assert.equal(isValidApplication(old), true)
  const events = ensureApplicationEvents(old)
  assert.equal(events[0].type, 'created')
  assert.equal(events.length, 2)
  assert.equal(
    isValidApplication({ ...old, events: [{ id: 'e', type: 'bogus', at: 'x' }] }),
    false,
  )
})
