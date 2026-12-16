import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createProfile,
  loadProfile,
  parseProfileList,
  PROFILE_STORAGE_KEY,
  saveProfile,
} from './profile.js'

test('parses comma, semicolon and newline separated lists', () => {
  assert.deepEqual(parseProfileList('React, Node.js; MySQL\nJWT'), [
    'React',
    'Node.js',
    'MySQL',
    'JWT',
  ])
  assert.deepEqual(parseProfileList(''), [])
  assert.deepEqual(parseProfileList(null), [])
})

test('canonicalizes known skills, keeps custom ones and removes duplicates', () => {
  const profile = createProfile({
    skills: ['React.js', 'react', 'Node', 'Cobol', ' cobol ', ''],
    desiredRoles: ['Desenvolvedora Full Stack', 'desenvolvedora full stack'],
  })

  assert.deepEqual(profile.skills, ['react', 'nodejs', 'Cobol'])
  assert.deepEqual(profile.desiredRoles, ['Desenvolvedora Full Stack'])
  assert.equal(profile.linkedinUrl, '')
})

test('tolerates missing or malformed fields', () => {
  assert.deepEqual(createProfile(), { skills: [], desiredRoles: [], linkedinUrl: '' })
  assert.deepEqual(createProfile({ skills: 'React', desiredRoles: [42] }), {
    skills: [],
    desiredRoles: [],
    linkedinUrl: '',
  })
})

test('persists the profile and loads it back', () => {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }

  const saved = saveProfile(
    {
      skills: ['React', 'MySQL'],
      desiredRoles: ['Full Stack'],
      linkedinUrl: 'linkedin.com/in/larissa-carvalho',
    },
    storage,
  )

  assert.deepEqual(saved, {
    skills: ['react', 'mysql'],
    desiredRoles: ['Full Stack'],
    linkedinUrl: 'https://www.linkedin.com/in/larissa-carvalho',
  })
  assert.equal(values.has(PROFILE_STORAGE_KEY), true)
  assert.deepEqual(loadProfile(storage), saved)
})

test('ignores invalid saved data instead of blocking the app', () => {
  const storageWith = (value) => ({ getItem: () => value })

  assert.deepEqual(loadProfile(storageWith(null)), {
    skills: [],
    desiredRoles: [],
    linkedinUrl: '',
  })
  assert.deepEqual(loadProfile(storageWith('not json')), {
    skills: [],
    desiredRoles: [],
    linkedinUrl: '',
  })
  assert.deepEqual(
    loadProfile(storageWith(JSON.stringify({ skills: 'React' }))),
    { skills: [], desiredRoles: [], linkedinUrl: '' },
  )
  assert.deepEqual(
    loadProfile(
      storageWith(
        JSON.stringify({ skills: ['react', 42], desiredRoles: [] }),
      ),
    ),
    { skills: [], desiredRoles: [], linkedinUrl: '' },
  )

  // Perfil salvo antes do campo LinkedIn continua válido.
  assert.deepEqual(
    loadProfile(
      storageWith(
        JSON.stringify({ skills: ['react'], desiredRoles: ['Frontend'] }),
      ),
    ),
    { skills: ['react'], desiredRoles: ['Frontend'], linkedinUrl: '' },
  )
  assert.equal(
    createProfile({ linkedinUrl: 'https://example.com/in/larissa' })
      .linkedinUrl,
    '',
  )
})

test('reports browser storage failures when saving', () => {
  const unavailableStorage = {
    setItem() {
      throw new Error('quota exceeded')
    },
  }

  assert.throws(
    () => saveProfile({ skills: ['React'] }, unavailableStorage),
    /Não foi possível salvar o perfil: quota exceeded/,
  )
})
