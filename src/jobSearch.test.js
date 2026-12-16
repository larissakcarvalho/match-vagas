import assert from 'node:assert/strict'
import test from 'node:test'
import {
  filterJobs,
  parseArbeitnowJobs,
  parseAdzunaJobs,
  parseJobicyJobs,
  parseRemoteJobsOrgJobs,
  parseRemoteOkJobs,
  parseWeWorkRemotelyFeed,
  searchJobs,
} from './jobSearch.js'

test('normalizes public job feeds and keeps source attribution links', () => {
  const arbeitnowJobs = parseArbeitnowJobs({
    data: [
      {
        slug: 'analista-de-dados',
        title: 'Analista de Dados',
        company_name: 'Empresa A',
        location: 'Berlin',
        remote: false,
        tags: ['SQL', 'Python'],
        job_types: ['Full-time'],
        created_at: 1796293885,
        description: '<p>Experiência com dados.</p>',
        url: 'https://www.arbeitnow.com/jobs/analista-de-dados',
      },
    ],
  })
  const remoteOkJobs = parseRemoteOkJobs([
    { legal: 'attribution required' },
    {
      id: '42',
      position: 'Designer remoto',
      company: 'Empresa B',
      location: 'Worldwide',
      tags: ['Design'],
      date: '2026-12-02T10:00:00Z',
      url: 'https://remoteok.com/remote-jobs/designer-42',
    },
  ])

  assert.equal(arbeitnowJobs[0].sourceName, 'Arbeitnow')
  assert.equal(arbeitnowJobs[0].company, 'Empresa A')
  assert.equal(arbeitnowJobs[0].searchText, ' Experiência com dados. ')
  assert.equal(arbeitnowJobs[0].postedAt, '2026-12-03T10:31:25.000Z')
  assert.equal(remoteOkJobs.length, 1)
  assert.equal(remoteOkJobs[0].sourceName, 'Remote OK')
  assert.equal(remoteOkJobs[0].remote, true)
  assert.equal(
    remoteOkJobs[0].sourceUrl,
    'https://remoteok.com/remote-jobs/designer-42',
  )
})

test('normalizes Jobicy listings and excludes expired jobs', () => {
  const jobs = parseJobicyJobs({
    jobs: [
      {
        id: 21,
        jobTitle: 'Remote Designer',
        companyName: 'Empresa C',
        jobGeo: 'Worldwide',
        jobIndustry: ['Design'],
        jobType: ['Full-Time'],
        jobLevel: 'Senior',
        pubDate: '2026-12-01T10:00:00Z',
        expiryDate: '2099-12-01T10:00:00Z',
        jobExcerpt: 'Design work',
        url: 'https://jobicy.com/jobs/21-remote-designer',
      },
      {
        id: 22,
        jobTitle: 'Expired Designer',
        companyName: 'Empresa D',
        expiryDate: '2020-01-01T00:00:00Z',
        url: 'https://jobicy.com/jobs/22-expired-designer',
      },
    ],
  })

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceName, 'Jobicy')
  assert.equal(jobs[0].remote, true)
  assert.deepEqual(jobs[0].tags, ['Design', 'Senior'])
  assert.equal(jobs[0].jobType, 'Full-Time')
})

test('normalizes RemoteJobs.org listings with source credit', () => {
  const jobs = parseRemoteJobsOrgJobs({
    data: [
      {
        id: 'job-1',
        title: 'Customer Support Specialist',
        url: 'https://remotejobs.org/remote-jobs/customer-support',
        company: { name: 'Empresa E' },
        category: { name: 'Customer Support' },
        location: 'United States',
        type: 'Full-time',
        employment_types: ['FULL_TIME'],
        posted_at: '2026-12-03T08:00:00Z',
        description: '<p>Atendimento remoto.</p>',
      },
    ],
  })

  assert.equal(jobs[0].sourceName, 'RemoteJobs.org')
  assert.equal(jobs[0].company, 'Empresa E')
  assert.equal(jobs[0].location, 'United States')
  assert.equal(jobs[0].remote, true)
  assert.equal(jobs[0].sourceUrl, 'https://remotejobs.org/remote-jobs/customer-support')
})

test('normalizes We Work Remotely RSS listings with source credit', () => {
  const fields = {
    title: 'Snowflake: Solution Engineer',
    region: 'Latin America Only',
    country: '',
    state: '',
    skills: 'SQL, Python',
    category: 'Full-Stack Programming',
    type: 'Full-Time',
    description: '<p>Build data solutions.</p>',
    pubDate: 'Thu, 03 Dec 2026 12:40:25 +0000',
    expires_at: 'Sat, 02 Jan 2099 12:40:22 +0000',
    guid: 'https://weworkremotely.com/remote-jobs/snowflake-solution-engineer',
    link: 'https://weworkremotely.com/remote-jobs/snowflake-solution-engineer',
  }
  const expiredFields = {
    ...fields,
    title: 'Expired Co: Expired Engineer',
    expires_at: 'Thu, 01 Jan 2020 12:40:22 +0000',
    guid: 'https://weworkremotely.com/remote-jobs/expired-engineer',
    link: 'https://weworkremotely.com/remote-jobs/expired-engineer',
  }
  const createItem = (values) => ({
    querySelector: (field) =>
      field in values ? { textContent: values[field] } : null,
  })
  const parser = class {
    parseFromString() {
      return {
        querySelector: () => null,
        querySelectorAll: () => [createItem(fields), createItem(expiredFields)],
      }
    }
  }
  const jobs = parseWeWorkRemotelyFeed('<rss />', parser)

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].title, 'Snowflake: Solution Engineer')
  assert.equal(jobs[0].company, 'Snowflake')
  assert.equal(jobs[0].location, 'Latin America Only')
  assert.deepEqual(jobs[0].tags, ['Full-Stack Programming', 'SQL', 'Python'])
  assert.equal(jobs[0].sourceName, 'We Work Remotely')
  assert.equal(
    jobs[0].sourceUrl,
    'https://weworkremotely.com/remote-jobs/snowflake-solution-engineer',
  )
})

test('normalizes Adzuna Brazil listings and upgrades its redirect links to HTTPS', () => {
  const jobs = parseAdzunaJobs({
    results: [
      {
        id: '123',
        title: 'Analista de Dados',
        company: { display_name: 'Empresa F' },
        location: { display_name: 'São Paulo, SP' },
        category: { label: 'TI' },
        contract_time: 'full_time',
        contract_type: 'permanent',
        created: '2026-12-03T10:00:00Z',
        description: '<p>Experiência com SQL e Python.</p>',
        redirect_url: 'http://www.adzuna.com.br/jobs/land/ad/123',
      },
      {
        id: '124',
        title: 'Anúncio sem link confiável',
        company: { display_name: 'Empresa G' },
        redirect_url: 'https://example.com/job/124',
      },
    ],
  })

  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceName, 'Adzuna Brasil')
  assert.equal(jobs[0].company, 'Empresa F')
  assert.equal(jobs[0].location, 'São Paulo, SP')
  assert.equal(jobs[0].jobType, 'full_time, permanent')
  assert.equal(jobs[0].sourceUrl, 'https://www.adzuna.com.br/jobs/land/ad/123')
})

test('filters by every query word and location without accent sensitivity', () => {
  const jobs = parseArbeitnowJobs({
    data: [
      {
        slug: 'analista-dados',
        title: 'Analista de Dados',
        company_name: 'Empresa A',
        location: 'São Paulo, Brasil',
        remote: false,
        tags: ['SQL', 'Python'],
        created_at: '2026-12-01T10:00:00Z',
        description: '<p>Trabalho com análise.</p>',
        url: 'https://www.arbeitnow.com/jobs/analista-dados',
      },
      {
        slug: 'analista-suporte',
        title: 'Analista de Suporte',
        company_name: 'Empresa B',
        location: 'Lisboa',
        remote: false,
        tags: ['Atendimento'],
        created_at: '2026-12-02T10:00:00Z',
        description: '',
        url: 'https://www.arbeitnow.com/jobs/analista-suporte',
      },
    ],
  })

  const results = filterJobs(jobs, 'analista dados', 'Sao Paulo')

  assert.deepEqual(
    results.map((job) => job.title),
    ['Analista de Dados'],
  )
})

test('ranks title matches ahead of matches only in the description', () => {
  const jobs = parseRemoteOkJobs([
    {
      id: 'newer',
      position: 'Project Manager',
      company: 'Empresa A',
      date: '2026-12-02T10:00:00Z',
      description: '<p>Works with designer teams.</p>',
      url: 'https://remoteok.com/remote-jobs/project-manager',
    },
    {
      id: 'older',
      position: 'Product Designer',
      company: 'Empresa B',
      date: '2026-11-30T10:00:00Z',
      description: '',
      url: 'https://remoteok.com/remote-jobs/product-designer',
    },
  ])

  assert.deepEqual(
    filterJobs(jobs, 'designer').map((job) => job.title),
    ['Product Designer', 'Project Manager'],
  )
})

test('rejects listing links that do not belong to their credited source', () => {
  const jobs = parseRemoteOkJobs([
    {
      id: '42',
      position: 'Designer remoto',
      company: 'Empresa',
      url: 'https://example.com/fake-listing',
    },
  ])

  assert.deepEqual(jobs, [])
})

test('rejects unexpected public feed response shapes', () => {
  assert.throws(() => parseArbeitnowJobs({}), /formato inesperado/)
  assert.throws(() => parseAdzunaJobs({}), /formato inesperado/)
  assert.throws(() => parseRemoteOkJobs({}), /formato inesperado/)
  assert.throws(() => parseJobicyJobs({}), /formato inesperado/)
  assert.throws(() => parseRemoteJobsOrgJobs({}), /formato inesperado/)
  assert.throws(() => parseWeWorkRemotelyFeed('<rss />', null), /interpretar/)
  assert.throws(
    () =>
      parseWeWorkRemotelyFeed(
        '<rss><',
        class {
          parseFromString() {
            return {
              querySelector: () => ({}),
              querySelectorAll: () => [],
            }
          }
        },
      ),
    /XML inválido/,
  )
})

test('rejects an empty search before requesting either feed', async () => {
  let fetchCalled = false

  await assert.rejects(
    searchJobs('   ', '', async () => {
      fetchCalled = true
    }),
    /Digite um cargo ou palavra-chave/,
  )
  assert.equal(fetchCalled, false)
})

test('reports feed failures instead of hiding them', async () => {
  const result = await searchJobs('designer', '', async () => ({
    ok: false,
    status: 503,
  }))

  assert.deepEqual(result.jobs, [])
  assert.equal(result.sources.length, 6)
  assert.ok(result.sources.every((source) => source.status === 'error'))
  assert.ok(result.sources.every((source) => /503/.test(source.error)))
})

test('shows the Adzuna setup message returned by the backend', async () => {
  const result = await searchJobs('designer', '', async (url) => {
    if (url.startsWith('/api/adzuna')) {
      return {
        ok: false,
        status: 503,
        headers: { get: () => 'application/json; charset=utf-8' },
        json: async () => ({
          error: 'Configure ADZUNA_APP_ID e ADZUNA_APP_KEY no backend.',
        }),
      }
    }

    return { ok: false, status: 503 }
  })

  const adzuna = result.sources.find((source) => source.id === 'adzuna')
  assert.match(adzuna.error, /ADZUNA_APP_ID/)
})
