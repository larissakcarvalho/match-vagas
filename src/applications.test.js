import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createApplication,
  filterApplications,
  getDashboardStats,
  loadApplications,
  saveApplications,
  STORAGE_KEY,
} from './applications.ts'

const applications = [
  {
    id: 'one',
    title: 'Desenvolvedora Frontend',
    company: 'Estúdio Aurora',
    status: 'interview',
    appliedAt: '2026-11-18',
    url: 'https://example.com/vaga',
    notes: 'Conversar com a equipe de produto',
    createdAt: '2026-11-10T12:00:00.000Z',
    updatedAt: '2026-11-18T12:00:00.000Z',
  },
  {
    id: 'two',
    title: 'Pessoa desenvolvedora',
    company: 'Nuvem',
    status: 'saved',
    appliedAt: '',
    url: '',
    notes: '',
    createdAt: '2026-11-12T12:00:00.000Z',
    updatedAt: '2026-11-12T12:00:00.000Z',
  },
  {
    id: 'three',
    title: 'Engenheira de software',
    company: 'Horizonte',
    status: 'offer',
    appliedAt: '2026-11-15',
    url: '',
    notes: '',
    createdAt: '2026-11-12T12:00:00.000Z',
    updatedAt: '2026-11-20T12:00:00.000Z',
  },
]

test('creates an application with trimmed fields and timestamps', () => {
  const application = createApplication(
    {
      title: '  Desenvolvedora Backend  ',
      company: '  Nuvem  ',
      status: 'applied',
      appliedAt: '2026-11-21',
      url: 'https://example.com/jobs/1',
      notes: '  Conversa inicial  ',
    },
    {
      id: 'new-id',
      now: new Date('2026-11-22T10:00:00.000Z'),
    },
  )

  assert.equal(application.title, 'Desenvolvedora Backend')
  assert.equal(application.company, 'Nuvem')
  assert.equal(application.notes, 'Conversa inicial')
  assert.equal(application.createdAt, '2026-11-22T10:00:00.000Z')
  assert.equal(application.updatedAt, '2026-11-22T10:00:00.000Z')
})

test('rejects missing required fields and unsafe or malformed links', () => {
  assert.throws(
    () =>
      createApplication({
        title: ' ',
        company: 'Nuvem',
        status: 'saved',
        appliedAt: '',
        url: '',
        notes: '',
      }),
    /Preencha o cargo/,
  )

  assert.throws(
    () =>
      createApplication({
        title: 'Frontend',
        company: 'Nuvem',
        status: 'saved',
        appliedAt: '',
        url: 'javascript:alert(1)',
        notes: '',
      }),
    /http:\/\/ ou https:\/\//,
  )
})

test('filters by status and searches company, role, and notes', () => {
  assert.deepEqual(
    filterApplications(applications, 'AURORA').map((item) => item.id),
    ['one'],
  )
  assert.deepEqual(
    filterApplications(applications, 'equipe de produto').map((item) => item.id),
    ['one'],
  )
  assert.deepEqual(
    filterApplications(applications, '', 'offer').map((item) => item.id),
    ['three'],
  )
})

test('summarizes saved, active, interview, and offer counts', () => {
  assert.deepEqual(getDashboardStats(applications), {
    saved: 1,
    active: 1,
    interviews: 1,
    offers: 1,
  })
})

test('persists valid records and reports malformed saved data', () => {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }

  saveApplications(applications, storage)
  assert.deepEqual(loadApplications(storage), applications)
  assert.equal(values.has(STORAGE_KEY), true)

  values.set(STORAGE_KEY, JSON.stringify({ invalid: true }))
  assert.throws(() => loadApplications(storage), /formato dos dados salvos/)
})

test('reports browser storage failures instead of hiding them', () => {
  const unavailableStorage = {
    setItem() {
      throw new Error('quota exceeded')
    },
  }

  assert.throws(
    () => saveApplications([], unavailableStorage),
    /Não foi possível salvar os dados: quota exceeded/,
  )
})

test('records the resume used, when provided', () => {
  const application = createApplication({
    title: 'Desenvolvedora Full Stack',
    company: 'Empresa',
    status: 'applied',
    appliedAt: '2026-12-16',
    url: '',
    notes: '',
    resume: {
      name: 'curriculo-larissa.pdf',
      attachedAt: '2026-12-16T14:00:00.000Z',
    },
  })

  assert.deepEqual(application.resume, {
    name: 'curriculo-larissa.pdf',
    attachedAt: '2026-12-16T14:00:00.000Z',
  })
})

test('keeps applications without a resume valid and drops invalid references', () => {
  const withoutResume = createApplication({
    title: 'Desenvolvedora',
    company: 'Empresa',
    status: 'saved',
    appliedAt: '',
    url: '',
    notes: '',
  })
  assert.equal('resume' in withoutResume, false)

  const invalidResume = createApplication({
    title: 'Desenvolvedora',
    company: 'Empresa',
    status: 'saved',
    appliedAt: '',
    url: '',
    notes: '',
    resume: { name: 42 },
  })
  assert.equal('resume' in invalidResume, false)

  // Registros antigos (sem o campo) e novos (com o campo) carregam juntos;
  // um campo malformado continua sendo rejeitado.
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
  const mixed = [
    applications[0],
    {
      ...applications[1],
      resume: {
        name: 'curriculo.pdf',
        attachedAt: '2026-12-16T14:00:00.000Z',
      },
    },
  ]
  saveApplications(mixed, storage)
  assert.deepEqual(loadApplications(storage), mixed)

  values.set(
    STORAGE_KEY,
    JSON.stringify([{ ...applications[0], resume: 'curriculo.pdf' }]),
  )
  assert.throws(() => loadApplications(storage), /formato dos dados salvos/)
})

test('searches by the resume file name too', () => {
  const withResume = [
    {
      ...applications[0],
      resume: {
        name: 'curriculo-fullstack.pdf',
        attachedAt: '2026-12-16T14:00:00.000Z',
      },
    },
    applications[1],
  ]

  assert.deepEqual(
    filterApplications(withResume, 'fullstack.pdf').map((item) => item.id),
    ['one'],
  )
})

test('stores the job description when provided and omits it when empty', () => {
  const withDescription = createApplication(
    {
      title: 'Desenvolvedora Full Stack', company: 'Nuvem', status: 'saved', appliedAt: '', url: '', notes: '',
      description: '  Vaga com React, Node.js e MySQL.  ',
    },
    { id: 'three', now: new Date('2026-12-16T12:00:00.000Z') },
  )
  assert.equal(
    withDescription.description,
    'Vaga com React, Node.js e MySQL.',
  )

  const withoutDescription = createApplication(
    { title: 'Desenvolvedora Full Stack', company: 'Nuvem', status: 'saved', appliedAt: '', url: '', notes: '', description: '   ' },
    { id: 'four', now: new Date('2026-12-16T12:00:00.000Z') },
  )
  assert.equal('description' in withoutDescription, false)
})

test('keeps old applications without description valid and searchable', () => {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
  // applications[0] e [1] são registros antigos, sem o campo description.
  saveApplications(applications, storage)
  assert.deepEqual(loadApplications(storage), applications)

  const withDescription = [
    { ...applications[0], description: 'Experiência com Kubernetes.' },
    applications[1],
  ]
  assert.deepEqual(
    filterApplications(withDescription, 'kubernetes').map((item) => item.id),
    ['one'],
  )

  values.set(
    STORAGE_KEY,
    JSON.stringify([{ ...applications[0], description: 42 }]),
  )
  assert.throws(() => loadApplications(storage), /formato dos dados salvos/)
})


test('tracker aceita etapas em análise, teste e resposta', async () => {
  const { APPLICATION_STATUSES, getDashboardStats, isValidApplication } =
    await import('./applications.ts')
  const ids = APPLICATION_STATUSES.map((status) => status.id)
  assert.deepEqual(ids, [
    'saved', 'applied', 'screening', 'test', 'interview', 'answered', 'offer', 'closed',
  ])
  const base = applications[0]
  for (const status of ['screening', 'test', 'answered']) {
    assert.equal(isValidApplication({ ...base, status }), true)
  }
  const stats = getDashboardStats([
    { ...base, status: 'screening' },
    { ...base, id: 'x', status: 'test' },
    { ...base, id: 'y', status: 'answered' },
  ])
  assert.equal(stats.active, 2)
})
