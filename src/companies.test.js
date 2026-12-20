import assert from 'node:assert/strict'
import test from 'node:test'
import {
  COMPANY_SOURCES,
  extractAshbyJobs,
  extractGreenhouseJobs,
  extractGupyJobs,
  extractInhireJobs,
  extractLeverJobs,
  extractMindsightJobs,
  extractNextData,
  handleCompaniesRequest,
} from '../api/companies.ts'
import { parseCompanyJobs } from './jobSearch.ts'
import { groupDuplicateJobs } from './jobFilters.ts'

// Fixtures no formato real de cada ATS (recortadas das respostas
// públicas), para o teste quebrar se um extrator parar de entender a
// página oficial da empresa.

test('extracts Greenhouse jobs with department and location', () => {
  const jobs = extractGreenhouseJobs({
    jobs: [
      {
        id: 1,
        title: 'Analista de Suporte Júnior',
        absolute_url: 'https://job-boards.greenhouse.io/rdstation/jobs/1',
        location: { name: 'Remoto, Brasil' },
        departments: [{ name: 'Customer Success' }],
        updated_at: '2026-12-19T10:00:00Z',
      },
      { id: 2, title: '', absolute_url: 'https://example.com/x' },
    ],
  })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].remote, true)
  assert.deepEqual(jobs[0].tags, ['Customer Success'])
})

test('extracts Ashby and Lever jobs', () => {
  const ashby = extractAshbyJobs({
    jobs: [
      {
        id: 'a1',
        title: 'Software Engineer',
        jobUrl: 'https://jobs.ashbyhq.com/nubank/a1',
        location: 'São Paulo',
        isRemote: true,
        department: 'Engineering',
        employmentType: 'FullTime',
        publishedAt: '2026-12-19T10:00:00Z',
      },
    ],
  })
  assert.equal(ashby[0].remote, true)
  assert.equal(ashby[0].jobType, 'FullTime')

  const lever = extractLeverJobs([
    {
      id: 'l1',
      text: 'Desenvolvedora Júnior',
      hostedUrl: 'https://jobs.lever.co/ciandt/l1',
      categories: { location: 'Brazil', department: 'Engineering', commitment: 'Full Time' },
      workplaceType: 'remote',
      createdAt: 1796293885000,
    },
  ])
  assert.equal(lever[0].remote, true)
  assert.equal(lever[0].postedAt, '2026-12-03T10:31:25.000Z')
})

test('extracts InHire jobs and builds the official link', () => {
  const jobs = extractInhireJobs(
    {
      jobsPage: [
        {
          displayName: 'CRE JR',
          jobId: 'abc-123',
          workplaceType: 'Remote',
          location: 'BR',
        },
      ],
    },
    'celcoin',
  )
  assert.equal(jobs[0].url, 'https://celcoin.inhire.app/vagas/abc-123')
  assert.equal(jobs[0].remote, true)
})

test('extracts Gupy and Mindsight jobs from the embedded page data', () => {
  const gupyHtml = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(
    {
      props: {
        pageProps: {
          jobs: [
            {
              id: 12914749,
              title: 'Analista de Implementação Pleno',
              type: 'vacancy_type_effective',
              department: 'Customer Success',
              workplace: {
                workplaceType: 'remote',
                address: { country: 'Brasil', city: '', stateShortName: '' },
              },
            },
          ],
        },
      },
    },
  )}</script>`
  const gupy = extractGupyJobs(extractNextData(gupyHtml), 'clicksign')
  assert.equal(gupy[0].url, 'https://clicksign.gupy.io/jobs/12914749')
  assert.equal(gupy[0].remote, true)
  assert.equal(gupy[0].jobType, 'effective')

  const mindsight = extractMindsightJobs(
    {
      props: {
        pageProps: {
          publicJobPostings: [
            {
              id: 720,
              name: 'Engenheiro(a) DevOps Pleno',
              city: 'Uberlândia',
              state: 'MG',
              country: 'BR',
              work_model: 'HYBRID',
              hire_model: 'EFFECTIVE_CLT',
              external_publication_start_at: '2026-12-17T03:00:00Z',
            },
          ],
        },
      },
    },
    'sankhya',
  )
  assert.equal(
    mindsight[0].url,
    'https://oportunidades.mindsight.com.br/sankhya/720/',
  )
  assert.equal(mindsight[0].remote, false)
})

test('rejects unexpected payloads instead of inventing jobs', () => {
  assert.throws(() => extractGreenhouseJobs({}))
  assert.throws(() => extractInhireJobs({}, 'celcoin'))
  assert.throws(() => extractNextData('<html>sem dados</html>'))
  assert.throws(() => parseCompanyJobs({}))
})

test('normalizes company jobs and drops links outside official ATS hosts', () => {
  const jobs = parseCompanyJobs({
    companies: [
      {
        id: 'celcoin',
        name: 'Celcoin',
        status: 'loaded',
        jobs: [
          {
            id: '1',
            title: 'CRE JR',
            location: 'BR',
            remote: true,
            tags: ['Remote'],
            jobType: '',
            postedAt: '',
            description: '',
            url: 'https://celcoin.inhire.app/vagas/1',
          },
          {
            id: '2',
            title: 'Vaga plantada',
            location: 'BR',
            remote: true,
            tags: [],
            jobType: '',
            postedAt: '',
            description: '',
            url: 'https://site-malicioso.example/vaga',
          },
        ],
      },
      { id: 'quebrada', name: 'Quebrada', status: 'error', jobs: 'não é lista' },
    ],
  })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceId, 'empresas')
  assert.equal(jobs[0].sourceName, 'Celcoin')
  assert.equal(jobs[0].company, 'Celcoin')
})

test('official company page wins when grouping duplicates', () => {
  const base = {
    location: 'Remoto',
    remote: true,
    tags: [],
    jobType: '',
    postedAt: '',
    expiresAt: '',
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: '',
    salaryPeriod: 'month',
    salaryText: '',
  }
  const { jobs } = groupDuplicateJobs([
    {
      ...base,
      id: 'adzuna:1',
      title: 'Analista de Suporte Júnior',
      company: 'Celcoin',
      searchText: 'descrição longa republicada '.repeat(20),
      sourceId: 'adzuna',
      sourceName: 'Adzuna Brasil',
      sourceUrl: 'https://www.adzuna.com.br/details/1',
    },
    {
      ...base,
      id: 'empresas:celcoin:1',
      title: 'Analista de Suporte Júnior',
      company: 'Celcoin',
      searchText: '',
      sourceId: 'empresas',
      sourceName: 'Celcoin',
      sourceUrl: 'https://celcoin.inhire.app/vagas/1',
    },
  ])
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].sourceId, 'empresas')
  assert.equal(jobs[0].alsoOn[0].sourceName, 'Adzuna Brasil')
})

test('company registry has no aggregators and no duplicates', () => {
  const ids = COMPANY_SOURCES.map((company) => company.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(COMPANY_SOURCES.length, 24)
  for (const company of COMPANY_SOURCES) {
    assert.doesNotMatch(company.website, /freehire|viumavaga|conecta/i)
  }
})

test('handler returns partial results when a company fails', async () => {
  const response = {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value
    },
    end(body) {
      this.body = body
    },
  }
  await handleCompaniesRequest(
    { method: 'GET', url: '/api/companies' },
    response,
    {
      fetcher: async (url, init) => {
        if (String(url).includes('greenhouse')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ jobs: [] }),
            text: async () => '',
          }
        }
        if (init.headers['X-Tenant'] === 'celcoin') {
          return {
            ok: true,
            status: 200,
            json: async () => ({ jobsPage: [] }),
            text: async () => '',
          }
        }
        return { ok: false, status: 503, json: async () => ({}), text: async () => '' }
      },
    },
  )
  assert.equal(response.statusCode, 200)
  const payload = JSON.parse(response.body)
  assert.equal(payload.companies.length, COMPANY_SOURCES.length)
  assert.ok(payload.companies.some((company) => company.status === 'loaded'))
  assert.ok(payload.companies.some((company) => company.status === 'error'))
})
