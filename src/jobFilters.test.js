import assert from 'node:assert/strict'
import test from 'node:test'
import {
  classifyJobModality,
  filterJobs,
  groupDuplicateJobs,
  monthlySalary,
} from './jobFilters.js'

function job(extra = {}) {
  return {
    id: 'x:1',
    title: 'Desenvolvedora React',
    company: 'Acme',
    location: 'Remoto',
    remote: true,
    tags: [],
    jobType: '',
    searchText: '',
    sourceName: 'Fonte A',
    sourceUrl: 'https://a.example/1',
    ...extra,
  }
}

test('classifica modalidade pelo que a fonte informou', () => {
  assert.equal(classifyJobModality(job()), 'remote')
  assert.equal(
    classifyJobModality(job({ remote: false, location: 'São Paulo, híbrido' })),
    'hybrid',
  )
  assert.equal(
    classifyJobModality(job({ remote: false, location: 'Fortaleza, CE' })),
    'onsite',
  )
  assert.equal(
    classifyJobModality(
      job({ remote: false, location: 'Local não informado' }),
    ),
    'unknown',
  )
})

test('filtro de modalidade mantém vaga sem informação e conta', () => {
  const jobs = [
    job({ id: '1' }),
    job({ id: '2', remote: false, location: 'Fortaleza, CE' }),
    job({ id: '3', remote: false, location: 'Local não informado' }),
  ]
  const { visible, hiddenCount, keptWithoutInfo } = filterJobs(jobs, {
    modality: 'remote',
  })
  assert.deepEqual(visible.map((item) => item.id), ['1', '3'])
  assert.equal(hiddenCount, 1)
  assert.equal(keptWithoutInfo, 1)
})

test('salário mensal equivalente de valor anual e de texto', () => {
  assert.equal(
    monthlySalary(job({ salaryMax: 120000, salaryPeriod: 'year' })),
    10000,
  )
  assert.equal(monthlySalary(job({ salaryText: 'R$ 4.000 - R$ 6.000' })), 6000)
  assert.equal(monthlySalary(job({ salaryText: '$80k-$100k per year' })), 100000 / 12)
  assert.equal(monthlySalary(job()), null)
})

test('filtro de salário mínimo mantém vaga sem salário informado', () => {
  const jobs = [
    job({ id: '1', salaryMax: 8000, salaryPeriod: 'month' }),
    job({ id: '2', salaryMax: 3000, salaryPeriod: 'month' }),
    job({ id: '3' }),
  ]
  const { visible, hiddenCount, keptWithoutInfo } = filterJobs(jobs, {
    minSalary: 5000,
  })
  assert.deepEqual(visible.map((item) => item.id), ['1', '3'])
  assert.equal(hiddenCount, 1)
  assert.equal(keptWithoutInfo, 1)
})

test('agrupa duplicadas de fontes diferentes, critério conservador', () => {
  const jobs = [
    job({ id: 'a:1', searchText: 'curta' }),
    job({
      id: 'b:2',
      company: 'ACME Ltda',
      title: 'Desenvolvedora React!',
      searchText: 'descrição bem mais completa da vaga',
      sourceName: 'Fonte B',
      sourceUrl: 'https://b.example/2',
    }),
    job({ id: 'c:3', title: 'Desenvolvedora React Sênior' }),
  ]
  const { jobs: grouped, duplicatesRemoved } = groupDuplicateJobs(jobs)
  assert.equal(duplicatesRemoved, 1)
  assert.equal(grouped.length, 2)
  assert.equal(grouped[0].sourceName, 'Fonte B')
  assert.deepEqual(grouped[0].alsoOn, [
    { sourceName: 'Fonte A', sourceUrl: 'https://a.example/1' },
  ])
})
