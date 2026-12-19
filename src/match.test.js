import assert from 'node:assert/strict'
import test from 'node:test'
import { matchJob } from './match.ts'

const profile = {
  skills: ['react', 'nodejs', 'mysql', 'jwt'],
  desiredRoles: ['Desenvolvedora Full Stack'],
}

test('scores the share of required skills the profile already has', () => {
  const match = matchJob(profile, {
    title: 'Pessoa desenvolvedora',
    description:
      'Experiência com React, Node.js, MySQL, JWT e TypeScript.',
  })

  assert.equal(match.score, 80)
  assert.equal(match.level, 'high')
  assert.deepEqual(match.have, ['React', 'Node.js', 'JWT', 'MySQL'])
  assert.deepEqual(match.missing, ['TypeScript'])
  assert.equal(match.roleBonus, false)
})

test('adds a small bonus when the title matches a desired role', () => {
  const match = matchJob(profile, {
    title: 'Desenvolvedora Full Stack Júnior',
    description: 'React e TypeScript.',
  })

  assert.equal(match.score, 60)
  assert.equal(match.level, 'medium')
  assert.equal(match.roleBonus, true)
})

test('caps the score at 100 even with the role bonus', () => {
  const match = matchJob(profile, {
    title: 'Desenvolvedora Full Stack',
    description: 'React e Node.js.',
  })

  assert.equal(match.score, 100)
  assert.equal(match.level, 'high')
})

test('reports no data instead of inventing a score', () => {
  const match = matchJob(profile, {
    title: 'Analista de operações',
    description: 'Pessoa organizada, proativa e com boa comunicação.',
  })

  assert.equal(match.score, null)
  assert.equal(match.level, 'unknown')
  assert.deepEqual(match.have, [])
  assert.deepEqual(match.missing, [])
})

test('scores zero when the profile has none of the required skills', () => {
  const match = matchJob(
    { skills: [], desiredRoles: [] },
    { title: 'Desenvolvedora Java', description: 'Java e Spring Boot.' },
  )

  assert.equal(match.score, 0)
  assert.equal(match.level, 'low')
  assert.deepEqual(match.missing, ['Java', 'Spring'])
})

test('tolerates a missing profile and empty job fields', () => {
  assert.equal(matchJob(null, {}).score, null)
  assert.equal(matchJob(undefined, { title: 'React' }).score, 0)
})
