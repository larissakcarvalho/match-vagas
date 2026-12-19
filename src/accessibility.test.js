import assert from 'node:assert/strict'
import test from 'node:test'
import {
  defaultAccessibilityPreferences,
  loadAccessibilityPreferences,
  parseAccessibilityPreferences,
  saveAccessibilityPreferences,
  stepFontScale,
} from './accessibility.ts'

test('defaults respect system reduced motion', () => {
  assert.equal(defaultAccessibilityPreferences(true).reduceMotion, true)
  assert.equal(defaultAccessibilityPreferences(false).reduceMotion, false)
  assert.equal(defaultAccessibilityPreferences().fontScale, 1)
})

test('parse rejects invalid values and keeps valid ones', () => {
  const parsed = parseAccessibilityPreferences({
    fontScale: 3,
    highContrast: 'sim',
    reduceMotion: true,
    highlightInteractive: true,
  })
  assert.equal(parsed.fontScale, 1)
  assert.equal(parsed.highContrast, false)
  assert.equal(parsed.reduceMotion, true)
  assert.equal(parsed.highlightInteractive, true)
  assert.deepEqual(parseAccessibilityPreferences(null, true), {
    fontScale: 1,
    highContrast: false,
    reduceMotion: true,
    highlightInteractive: false,
    colorblindPalette: false,
    focusMode: false,
  })
})

test('font scale steps stay within limits', () => {
  assert.equal(stepFontScale(1, 1), 1.1)
  assert.equal(stepFontScale(1.25, 1), 1.25)
  assert.equal(stepFontScale(0.9, -1), 0.9)
  assert.equal(stepFontScale(1, -1), 0.9)
  assert.equal(stepFontScale(99, 1), 1.1)
})

test('preferences round-trip through storage', () => {
  const store = new Map()
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  }
  const saved = saveAccessibilityPreferences(
    {
      fontScale: 1.1,
      highContrast: true,
      reduceMotion: false,
      highlightInteractive: true,
      colorblindPalette: true,
      focusMode: true,
    },
    storage,
  )
  assert.deepEqual(loadAccessibilityPreferences(storage), saved)
  store.set('match-vagas.accessibility.v1', '{invalido')
  assert.deepEqual(
    loadAccessibilityPreferences(storage, true),
    defaultAccessibilityPreferences(true),
  )
})
