import assert from 'node:assert/strict'
import test from 'node:test'
import { suggestSearchTags } from './searchTags.ts'

test('suggests desired roles first, then role + main tech, then techs', () => {
  const tags = suggestSearchTags({
    skills: ['git', 'mysql', 'react', 'nodejs', 'jwt'],
    desiredRoles: ['Desenvolvedora Full Stack'],
  })

  assert.deepEqual(tags.slice(0, 3), [
    'Desenvolvedora Full Stack',
    'Desenvolvedora Full Stack React',
    'Desenvolvedora Full Stack Node.js',
  ])
  assert.ok(tags.includes('React'))
  assert.ok(tags.includes('Node.js'))
  // Tecnologias principais vêm antes de ferramentas de apoio.
  assert.ok(tags.indexOf('React') < tags.indexOf('Git'))
})

test('returns no tags for an empty profile', () => {
  assert.deepEqual(suggestSearchTags({ skills: [], desiredRoles: [] }), [])
  assert.deepEqual(suggestSearchTags(null), [])
  assert.deepEqual(suggestSearchTags(undefined), [])
})

test('works with skills only or desired roles only', () => {
  assert.deepEqual(
    suggestSearchTags({ skills: ['react'], desiredRoles: [] }),
    ['React'],
  )
  assert.deepEqual(
    suggestSearchTags({ skills: [], desiredRoles: ['Suporte técnico'] }),
    ['Suporte técnico'],
  )
})

test('deduplicates tags and respects the limit', () => {
  const tags = suggestSearchTags(
    {
      skills: [
        'react',
        'nodejs',
        'typescript',
        'javascript',
        'python',
        'java',
        'php',
        'mysql',
        'docker',
        'aws',
      ],
      desiredRoles: ['React', 'Desenvolvedora'],
    },
    5,
  )

  assert.equal(tags.length, 5)
  assert.equal(new Set(tags.map((tag) => tag.toLowerCase())).size, 5)
})

test('keeps typed skills outside the dictionary as written', () => {
  const tags = suggestSearchTags({
    skills: ['Atendimento ao cliente'],
    desiredRoles: [],
  })
  assert.deepEqual(tags, ['Atendimento ao cliente'])
})
