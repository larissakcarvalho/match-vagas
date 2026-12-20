// Testes da IA local sem GPU: prompts honestos, parsing da extração do
// currículo (com conferência anti-invenção), sugestões de busca,
// catálogo de cursos gratuitos e detecção de suporte.
import assert from 'node:assert/strict'
import test from 'node:test'

import {
  addCourseToPlan,
  aggregateDownloadProgress,
  buildCoverLetterPrompt,
  buildJobAnalysisPrompt,
  buildResumeExtractionPrompt,
  buildSearchSuggestionsPrompt,
  cleanAiOutput,
  detectLocalAiSupport,
  parseCoursePlan,
  parseExtractedResumeProfile,
  parseSearchSuggestions,
  recommendCoursesForGaps,
} from './localAi.ts'

const profile = {
  skills: ['react', 'nodejs'],
  desiredRoles: ['Desenvolvedora Full Stack'],
  linkedinUrl: '',
}
const job = {
  title: 'Desenvolvedora React Júnior',
  company: 'Empresa Exemplo',
  location: 'Remoto',
  jobType: 'CLT',
  tags: ['React', 'TypeScript'],
  searchText: 'Buscamos pessoa desenvolvedora React com TypeScript e testes.',
}
const match = {
  score: 50,
  level: 'medium',
  have: ['React'],
  missing: ['TypeScript'],
  required: ['React', 'TypeScript'],
  haveIds: ['react'],
  missingIds: ['typescript'],
  requiredIds: ['react', 'typescript'],
  roleBonus: false,
}

test('detectLocalAiSupport sem WebGPU explica e mantém fallback', async () => {
  const semGpu = await detectLocalAiSupport({})
  assert.equal(semGpu.supported, false)
  assert.match(semGpu.reason, /WebGPU/)
  assert.match(semGpu.reason, /carta sem IA/)

  const semAdaptador = await detectLocalAiSupport({
    gpu: { requestAdapter: async () => null },
  })
  assert.equal(semAdaptador.supported, false)

  const comGpu = await detectLocalAiSupport({
    gpu: { requestAdapter: async () => ({}) },
  })
  assert.equal(comGpu.supported, true)
})

test('aggregateDownloadProgress soma bytes dos arquivos', () => {
  assert.equal(aggregateDownloadProgress([]), 0)
  assert.equal(
    aggregateDownloadProgress([
      { file: 'a', loaded: 50, total: 100 },
      { file: 'b', loaded: 100, total: 100 },
    ]),
    75,
  )
  assert.equal(
    aggregateDownloadProgress([{ file: 'a', loaded: 999, total: 100 }]),
    100,
  )
})

test('prompt da carta usa só dados fornecidos e pede pt-BR', () => {
  const messages = buildCoverLetterPrompt({ profile, job, match })
  assert.match(messages[0].content, /português brasileiro/)
  assert.match(messages[0].content, /Nunca invente/)
  assert.match(messages[1].content, /Desenvolvedora React Júnior/)
  assert.match(messages[1].content, /React, Node\.js/)
  assert.match(messages[1].content, /\[seu nome\]/)
})

test('prompt de análise pede seções e honestidade', () => {
  const messages = buildJobAnalysisPrompt({ profile, job, match })
  assert.match(messages[1].content, /O que a vaga pede/)
  assert.match(messages[1].content, /Vale a pena/)
  assert.match(messages[1].content, /Não invente requisito/)
})

test('extração do currículo confere skill contra o texto original', () => {
  const resume =
    'Larissa, desenvolvedora React e Node.js. Formação em ADS. Inglês intermediário.'
  const raw =
    'Claro! {"skills":["React","Node.js","Kubernetes"],"desiredRoles":["Desenvolvedora Full Stack"],"experiences":[],"education":["ADS"],"languages":["Inglês - intermediário"],"uncertain":[]}'
  const extracted = parseExtractedResumeProfile(raw, resume)
  assert.deepEqual(extracted.skills, ['React', 'Node.js'])
  assert.deepEqual(extracted.skillIds, ['react', 'nodejs'])
  assert.equal(extracted.uncertain.length, 1)
  assert.match(extracted.uncertain[0], /Kubernetes/)
  assert.deepEqual(extracted.education, ['ADS'])
})

test('extração inválida devolve null sem quebrar', () => {
  assert.equal(parseExtractedResumeProfile('sem json', 'currículo'), null)
  assert.equal(parseExtractedResumeProfile('{quebrado', 'currículo'), null)
})

test('sugestões de busca são validadas e limitadas', () => {
  const raw = JSON.stringify({
    suggestions: [
      { query: 'desenvolvedor react junior', role: 'Frontend Júnior', modality: 'remote', reason: 'React é sua stack.' },
      { query: '', role: 'x', modality: 'remote', reason: 'y' },
      { query: 'suporte técnico', role: 'Suporte', modality: 'invalida', reason: '' },
    ],
  })
  const suggestions = parseSearchSuggestions(raw)
  assert.equal(suggestions.length, 2)
  assert.equal(suggestions[0].modality, 'remote')
  assert.equal(suggestions[1].modality, 'all')
  assert.match(buildSearchSuggestionsPrompt(
    { skills: ['React'], skillIds: ['react'], desiredRoles: [], experiences: [], education: [], languages: [], uncertain: [] },
    profile,
  )[1].content, /JSON/)
  assert.match(buildResumeExtractionPrompt('texto')[1].content, /uncertain/)
})

test('cursos por lacuna: grátis confirmado primeiro, sem inventar', () => {
  const recommendations = recommendCoursesForGaps([
    { skillId: 'docker', label: 'Docker', jobCount: 2 },
    { skillId: 'aws', label: 'AWS', jobCount: 5 },
    { skillId: 'habilidade-sem-curso', label: 'X' },
  ])
  assert.equal(recommendations.length, 2)
  assert.equal(recommendations[0].provider, 'AWS Skill Builder')
  assert.equal(recommendations[0].free, 'confirmado')
  assert.match(recommendations[0].why, /5 vagas/)
  assert.equal(recommendations[1].free, 'verificar')
  assert.ok(recommendations.every((item) => item.url.startsWith('https://')))
})

test('plano de cursos persiste e não duplica', () => {
  const [course] = recommendCoursesForGaps([{ skillId: 'aws', label: 'AWS' }])
  const plan = addCourseToPlan([], course)
  assert.equal(addCourseToPlan(plan, course).length, 1)
  assert.deepEqual(parseCoursePlan(JSON.stringify(plan)), plan)
  assert.deepEqual(parseCoursePlan('lixo'), [])
  assert.deepEqual(
    parseCoursePlan([{ course: 'X', url: 'http://inseguro' }]),
    [],
  )
})

test('cleanAiOutput remove cercas de markdown', () => {
  assert.equal(cleanAiOutput('```markdown\nOlá\n```'), 'Olá')
  assert.equal(cleanAiOutput('  texto  '), 'texto')
})
