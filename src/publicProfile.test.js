import test from 'node:test'
import assert from 'node:assert/strict'
import {
  decodePublicProfile,
  encodePublicProfile,
  normalizePublicProfile,
} from './publicProfile.ts'

test('perfil público ida e volta pelo link, com acentos', () => {
  const profile = {
    name: 'Larissa Carvalho',
    headline: 'Desenvolvedora Full-Stack Júnior',
    skills: ['React', 'Node.js'],
    links: [{ label: 'GitHub', url: 'https://github.com/larissakcarvalho' }],
  }
  assert.deepEqual(decodePublicProfile(encodePublicProfile(profile)), profile)
})

test('links perigosos e dados sensíveis não entram', () => {
  const result = normalizePublicProfile({
    name: 'X',
    email: 'segredo@exemplo.test',
    links: [
      { label: 'ok', url: 'https://exemplo.test' },
      { label: 'ruim', url: 'javascript:alert(1)' },
    ],
  })
  assert.equal(result.links.length, 1)
  assert.equal('email' in result, false)
})

test('link adulterado vira perfil vazio', () => {
  assert.deepEqual(decodePublicProfile('!!!'), {
    name: '',
    headline: '',
    skills: [],
    links: [],
  })
})

test('link gigante é recusado antes de decodificar', () => {
  assert.deepEqual(decodePublicProfile('A'.repeat(100_000)), {
    name: '',
    headline: '',
    skills: [],
    links: [],
  })
})
