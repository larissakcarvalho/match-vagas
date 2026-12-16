import assert from 'node:assert/strict'
import test from 'node:test'
import { extractSkills, getSkillLabel, normalizeSkillName } from './skills.js'

test('extracts skills from a job description with aliases', () => {
  const skills = extractSkills(
    'Buscamos pessoa com React.js, Node, MySQL e experiência com APIs REST.',
  )

  assert.deepEqual(skills, ['react', 'nodejs', 'rest-api', 'mysql'])
})

test('does not match substrings inside other words', () => {
  assert.deepEqual(extractSkills('Experiência com JavaScript moderno.'), [
    'javascript',
  ])
  assert.deepEqual(extractSkills('Banco de dados MySQL.'), ['mysql'])
  assert.deepEqual(extractSkills('Versionamento com GitHub.'), ['github'])
})

test('matches accented and unaccented Portuguese terms', () => {
  assert.deepEqual(
    extractSkills('Suporte técnico e atendimento ao cliente.'),
    ['customer-support', 'technical-support'],
  )
  assert.deepEqual(extractSkills('suporte tecnico nivel 1'), [
    'technical-support',
  ])
})

test('compound skills absorb the simple skill in their name', () => {
  assert.deepEqual(extractSkills('Desenvolvimento mobile com React Native.'), [
    'react-native',
  ])
  assert.deepEqual(extractSkills('Estilização com Tailwind CSS.'), ['tailwind'])
})

test('returns an empty list when nothing is recognized', () => {
  assert.deepEqual(extractSkills('Vaga para pessoa organizada e proativa.'), [])
  assert.deepEqual(extractSkills(''), [])
  assert.deepEqual(extractSkills(null), [])
})

test('normalizes typed skill names to canonical ids', () => {
  assert.equal(normalizeSkillName('React.js'), 'react')
  assert.equal(normalizeSkillName(' node '), 'nodejs')
  assert.equal(normalizeSkillName('JS'), 'javascript')
  assert.equal(normalizeSkillName('Postgres'), 'postgresql')
  assert.equal(normalizeSkillName('Inglês'), 'english')
  assert.equal(normalizeSkillName('Cobol'), null)
  assert.equal(normalizeSkillName(''), null)
})

test('labels canonical skills and keeps unknown names as typed', () => {
  assert.equal(getSkillLabel('nodejs'), 'Node.js')
  assert.equal(getSkillLabel('Cobol'), 'Cobol')
})
