import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createResumeMeta,
  createResumeReference,
  formatFileSize,
  isValidResumeMeta,
  isValidResumeReference,
  MAX_RESUME_SIZE_BYTES,
  normalizeResumeReference,
  suggestSkillsFromText,
  validateResumeFile,
} from './resume.js'

const pdfFile = {
  name: 'curriculo-larissa.pdf',
  type: 'application/pdf',
  size: 240_000,
}

test('accepts a PDF within the size limit', () => {
  assert.doesNotThrow(() => validateResumeFile(pdfFile))
  // Sem o tipo MIME (alguns navegadores), a extensão .pdf basta.
  assert.doesNotThrow(() =>
    validateResumeFile({ name: 'Curriculo.PDF', type: '', size: 1000 }),
  )
})

test('rejects missing, non-PDF, empty and oversized files', () => {
  assert.throws(() => validateResumeFile(null), /Escolha um arquivo/)
  assert.throws(
    () => validateResumeFile({ name: 'curriculo.docx', type: '', size: 1000 }),
    /precisa ser um arquivo PDF/,
  )
  assert.throws(
    () => validateResumeFile({ ...pdfFile, size: 0 }),
    /parece estar vazio/,
  )
  assert.throws(
    () =>
      validateResumeFile({ ...pdfFile, size: MAX_RESUME_SIZE_BYTES + 1 }),
    /passa do limite de 10 MB/,
  )
})

test('creates resume metadata with the attach date', () => {
  const meta = createResumeMeta(pdfFile, {
    now: new Date('2026-12-16T14:00:00.000Z'),
  })

  assert.deepEqual(meta, {
    name: 'curriculo-larissa.pdf',
    size: 240_000,
    type: 'application/pdf',
    attachedAt: '2026-12-16T14:00:00.000Z',
  })
  assert.equal(isValidResumeMeta(meta), true)
  assert.equal(isValidResumeMeta(null), false)
  assert.equal(isValidResumeMeta({ ...meta, size: -1 }), false)
  assert.equal(isValidResumeMeta({ ...meta, attachedAt: 'ontem' }), false)
})

test('formats file sizes in pt-BR', () => {
  assert.equal(formatFileSize(512), '512 B')
  assert.equal(formatFileSize(2048), '2 KB')
  assert.equal(formatFileSize(240_000), '234 KB')
  assert.equal(formatFileSize(1_572_864), '1,5 MB')
  assert.equal(formatFileSize(MAX_RESUME_SIZE_BYTES), '10 MB')
  assert.equal(formatFileSize(Number.NaN), '')
})

test('builds the reference recorded on an application', () => {
  const meta = createResumeMeta(pdfFile, {
    now: new Date('2026-12-16T14:00:00.000Z'),
  })

  assert.deepEqual(createResumeReference(meta), {
    name: 'curriculo-larissa.pdf',
    attachedAt: '2026-12-16T14:00:00.000Z',
  })
  assert.equal(createResumeReference(null), null)
})

test('treats the application resume reference as optional', () => {
  assert.equal(isValidResumeReference(undefined), true)
  assert.equal(isValidResumeReference(null), true)
  assert.equal(
    isValidResumeReference({
      name: 'curriculo.pdf',
      attachedAt: '2026-12-16T14:00:00.000Z',
    }),
    true,
  )
  assert.equal(isValidResumeReference({ name: '', attachedAt: 'x' }), false)
  assert.equal(isValidResumeReference('curriculo.pdf'), false)

  assert.equal(normalizeResumeReference(undefined), undefined)
  assert.equal(normalizeResumeReference({ name: 42 }), undefined)
  assert.deepEqual(
    normalizeResumeReference({
      name: '  curriculo.pdf ',
      attachedAt: '2026-12-16T14:00:00.000Z',
      extra: 'ignorado',
    }),
    { name: 'curriculo.pdf', attachedAt: '2026-12-16T14:00:00.000Z' },
  )
})

test('suggests skills found in the resume text, minus the profile ones', () => {
  const text =
    'Desenvolvedora Full Stack com React, Node.js, MySQL, JWT e Git. ' +
    'Experiência com APIs REST e testes com Jest.'

  const suggestions = suggestSkillsFromText(text, ['react', 'git'])

  assert.ok(suggestions.includes('nodejs'))
  assert.ok(suggestions.includes('mysql'))
  assert.ok(!suggestions.includes('react'))
  assert.ok(!suggestions.includes('git'))
  assert.deepEqual(suggestSkillsFromText('', []), [])
  assert.deepEqual(suggestSkillsFromText('texto sem tecnologias', []), [])
})
