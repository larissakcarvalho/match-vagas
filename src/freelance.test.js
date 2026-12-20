// Testes das fontes freelance (99Freelas e Guru): parsers das
// listagens públicas, handler serverless e normalização para o
// modelo Job. Fixtures no formato das páginas públicas, sem rede.
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  extractFreelanceProjects,
  extractGuruProjects,
  handleFreelanceRequest,
} from '../api/freelance.ts'
import { parseFreelanceProjects } from './jobSearch.ts'
import { groupDuplicateJobs } from './jobFilters.ts'

const LISTING_HTML = `<!doctype html><html><head><title>Projetos | 99Freelas</title></head><body>
<ul>
  <li class="result-item">
    <h1 class="title"><a href="/project/site-institucional-em-react-123456?fs=t">Site institucional em React</a></h1>
    <p>Desenvolvimento Web | Iniciante | Publicado: há 2 horas | Tempo restante: 6 dias | Propostas: 12 | Interessados: 15</p>
    <p class="description">Preciso de um site institucional responsivo em React e Node.js, com formulário de contato e SEO básico. Orçamento de R$ 1.500.</p>
    <p>React NodeJS</p>
    <p><strong>Cliente:</strong> Ana P. (4 avaliações)</p>
  </li>
  <li class="result-item">
    <h1 class="title"><a href="/project/api-rest-node-123457">API REST em Node</a></h1>
    <p>Desenvolvimento Web | Intermediário | Publicado: há 5 horas | Tempo restante: 3 dias | Propostas: 30 | Interessados: 40</p>
    <p class="description">Criar API REST com autenticação e MySQL para um painel interno.</p>
    <p>NodeJS MySQL</p>
    <p><strong>Cliente:</strong> (Sem feedback)</p>
  </li>
  <li class="result-item">
    <h1 class="title"><a href="/project/site-institucional-em-react-123456">Site institucional em React</a></h1>
    <p>Duplicado do primeiro cartão, deve ser descartado pelo id.</p>
  </li>
</ul>
</body></html>`

test('extractFreelanceProjects lê a listagem pública e deduplica por id', () => {
  const projects = extractFreelanceProjects(LISTING_HTML)
  assert.equal(projects.length, 2)

  const [first, second] = projects
  assert.equal(first.title, 'Site institucional em React')
  assert.equal(first.client, 'Ana P.')
  assert.equal(first.level, 'Iniciante')
  assert.equal(first.category, 'Desenvolvimento Web')
  assert.equal(first.proposalsCount, 12)
  assert.match(first.deadlineText, /6 dias/)
  assert.match(first.budgetText, /R\$ 1\.500/)
  assert.equal(
    first.url,
    'https://www.99freelas.com.br/project/site-institucional-em-react-123456',
  )
  assert.match(first.description, /site institucional responsivo/)

  // Sem orçamento declarado e cliente sem feedback: nada inventado.
  assert.equal(second.budgetText, 'Orçamento a combinar')
  assert.equal(second.client, '')
  assert.equal(second.proposalsCount, 30)
})

test('extractFreelanceProjects rejeita formato inesperado', () => {
  assert.throws(() => extractFreelanceProjects('<html>erro</html>'))
  assert.throws(() => extractFreelanceProjects(null))
})

test('parseFreelanceProjects normaliza para Job freelance', () => {
  const jobs = parseFreelanceProjects({
    projects: extractFreelanceProjects(LISTING_HTML),
  })
  assert.equal(jobs.length, 2)
  assert.equal(jobs[0].kind, 'freelance')
  assert.equal(jobs[0].sourceId, 'freelance99')
  assert.equal(jobs[0].sourceName, '99Freelas')
  assert.equal(jobs[0].company, 'Ana P.')
  assert.equal(jobs[0].remote, true)
  assert.equal(jobs[0].jobType, 'Freelance')
  assert.match(jobs[0].budgetText, /R\$ 1\.500/)
  assert.equal(jobs[1].company, 'Cliente no 99Freelas')
  assert.throws(() => parseFreelanceProjects({}))
  // Link fora do domínio oficial é descartado pelo normalizeJob.
  assert.equal(
    parseFreelanceProjects({
      projects: [
        {
          id: '1',
          title: 'Projeto',
          client: 'X',
          url: 'https://exemplo.com/project/x-1',
        },
      ],
    }).length,
    0,
  )
})

test('projeto freelance não agrupa com vaga CLT homônima', () => {
  const base = {
    id: 'a',
    title: 'Desenvolvedora React',
    company: 'Ana P.',
    location: 'Remoto',
    remote: true,
    tags: [],
    jobType: '',
    postedAt: '',
    expiresAt: '',
    searchText: 'react',
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: '',
    salaryPeriod: 'month',
    salaryText: '',
    sourceName: 'Fonte',
    sourceUrl: 'https://exemplo.com/a',
  }
  const { jobs, duplicatesRemoved } = groupDuplicateJobs([
    { ...base, sourceId: 'empresas' },
    {
      ...base,
      id: 'b',
      sourceId: 'freelance99',
      kind: 'freelance',
      sourceUrl: 'https://www.99freelas.com.br/project/x-1',
    },
  ])
  assert.equal(jobs.length, 2)
  assert.equal(duplicatesRemoved, 0)
})

function mockResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    setHeader(name, value) {
      this.headers[name] = value
    },
    end(body = '') {
      this.body = body
    },
  }
}

test('handleFreelanceRequest repassa a palavra-chave à busca pública', async () => {
  let upstreamUrl = ''
  const response = mockResponse()
  await handleFreelanceRequest(
    { method: 'GET', url: '/api/freelance?query=react%20node' },
    response,
    {
      fetcher: async (url) => {
        upstreamUrl = String(url)
        return {
          ok: true,
          status: 200,
          text: async () => LISTING_HTML,
          json: async () => ({}),
        }
      },
    },
  )
  assert.equal(response.statusCode, 200)
  const parsed = new URL(upstreamUrl)
  assert.equal(parsed.hostname, 'www.99freelas.com.br')
  assert.equal(parsed.pathname, '/projects')
  assert.equal(parsed.searchParams.get('categoria'), 'web-mobile-e-software')
  assert.equal(parsed.searchParams.get('q'), 'react node')
  assert.equal(JSON.parse(response.body).projects.length, 2)
})

test('handleFreelanceRequest trata método e falha da fonte', async () => {
  const methodResponse = mockResponse()
  await handleFreelanceRequest(
    { method: 'POST', url: '/api/freelance' },
    methodResponse,
    { fetcher: async () => ({ ok: true, status: 200 }) },
  )
  assert.equal(methodResponse.statusCode, 405)

  const errorResponse = mockResponse()
  await handleFreelanceRequest(
    { method: 'GET', url: '/api/freelance' },
    errorResponse,
    {
      fetcher: async () => ({
        ok: false,
        status: 503,
        text: async () => '',
        json: async () => ({}),
      }),
    },
  )
  assert.equal(errorResponse.statusCode, 502)
})

// Fixture no formato da página pública de categoria do Guru
// (verificado em 20/12/2026): cartão com "Posted | Send before",
// título linkado, tipo/orçamento, descrição e habilidades.
const GURU_LISTING = `<!doctype html><html><head><title>Freelance Jobs | Guru</title></head><body>
<div class="c-card"><p>Posted Dec 19 | Send before Jan 18</p>
<h3><a id="top-job-title" href="/jobs/react-site-fix/2122401"><strong>React site fix</strong></a></h3>
<p><strong>Fixed Price</strong><span>|</span> Under $250</p>
<p class="landing-job-desc">Fix a React landing page and API integration.</p>
<ul><li class="c-token">Programming &amp; Development</li><li class="c-token">React</li><li class="c-token">JavaScript</li></ul></div>
<div class="c-card"><p>Posted Dec 19 | Send before Jan 20</p>
<h3><a href="/jobs/qa-testing/2122402"><strong>QA testing help</strong></a></h3>
<p><strong>Hourly</strong><span>|</span> Not Sure</p>
<p class="landing-job-desc">Test a web app.</p>
<ul><li class="c-token">Software Testing</li></ul></div>
</body></html>`

test('extracts Guru projects with declared budget and deadline', () => {
  const projects = extractGuruProjects(GURU_LISTING)
  assert.equal(projects.length, 2)
  assert.equal(projects[0].title, 'React site fix')
  assert.equal(projects[0].budgetText, 'Orçamento: Fixed Price Under $250')
  assert.equal(projects[0].deadlineText, 'Propostas até 18/01')
  assert.deepEqual(projects[0].tags, [
    'Programming & Development',
    'React',
    'JavaScript',
  ])
  assert.equal(
    projects[0].url,
    'https://www.guru.com/jobs/react-site-fix/2122401',
  )
  // "Not Sure" nunca vira valor inventado.
  assert.equal(projects[1].budgetText, 'Orçamento a combinar')
})

test('normalizes Guru projects as freelance jobs and discards external links', () => {
  const jobs = parseFreelanceProjects(
    {
      projects: [
        {
          id: '2122401',
          title: 'React site fix',
          client: '',
          description: 'Fix a React landing page.',
          tags: ['React'],
          budgetText: 'Orçamento: Fixed Price Under $250',
          deadlineText: 'Propostas até 18/01',
          url: 'https://www.guru.com/jobs/react-site-fix/2122401',
        },
        {
          id: '9',
          title: 'Fora do Guru',
          url: 'https://example.com/jobs/9',
        },
      ],
    },
    'freelanceGuru',
  )
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].kind, 'freelance')
  assert.equal(jobs[0].sourceName, 'Guru')
  assert.equal(jobs[0].company, 'Cliente no Guru')
  assert.equal(jobs[0].budgetText, 'Orçamento: Fixed Price Under $250')
})

test('freelance handler reads the Guru categories and dedupes by project', async () => {
  const calls = []
  const response = mockResponse()
  await handleFreelanceRequest(
    { method: 'GET', url: '/api/freelance?source=guru' },
    response,
    {
      fetcher: async (url) => {
        calls.push(String(url))
        return { ok: true, status: 200, text: async () => GURU_LISTING }
      },
    },
  )
  assert.equal(response.statusCode, 200)
  assert.equal(calls.length, 3)
  assert.ok(calls.every((url) => url.startsWith('https://www.guru.com/')))
  // O mesmo projeto aparece nas três categorias da fixture e entra uma vez.
  assert.equal(JSON.parse(response.body).projects.length, 2)
})
