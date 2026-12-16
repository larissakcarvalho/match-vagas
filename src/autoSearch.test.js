import assert from 'node:assert/strict'
import test from 'node:test'
import { decideAutoSearch } from './autoSearch.js'

const profile = { skills: ['react', 'nodejs'], desiredRoles: ['Desenvolvedora Full Stack'] }
const emptyProfile = { skills: [], desiredRoles: [] }

test('confirming the resume triggers a search with the top profile tag', () => {
  const decision = decideAutoSearch({
    trigger: 'resume-confirmed',
    profile,
    hasSearched: true,
  })
  assert.equal(decision.shouldSearch, true)
  assert.equal(decision.query, 'Desenvolvedora Full Stack')
})

test('confirming the LinkedIn import also triggers a search', () => {
  const decision = decideAutoSearch({
    trigger: 'linkedin-confirmed',
    profile,
  })
  assert.equal(decision.shouldSearch, true)
  assert.ok(decision.query)
})

test('initial load searches once when a saved profile exists', () => {
  assert.equal(
    decideAutoSearch({ trigger: 'initial-load', profile }).shouldSearch,
    true,
  )
  assert.equal(
    decideAutoSearch({
      trigger: 'initial-load',
      profile,
      hasSearched: true,
    }).shouldSearch,
    false,
  )
})

test('never searches without a profile tag or while already searching', () => {
  assert.equal(
    decideAutoSearch({ trigger: 'resume-confirmed', profile: emptyProfile })
      .shouldSearch,
    false,
  )
  assert.equal(
    decideAutoSearch({
      trigger: 'resume-confirmed',
      profile,
      isSearching: true,
    }).shouldSearch,
    false,
  )
  assert.equal(
    decideAutoSearch({ trigger: 'profile-edit', profile }).shouldSearch,
    false,
  )
})
