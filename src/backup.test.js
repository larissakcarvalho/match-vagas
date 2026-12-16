import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  backupFileName,
  base64ToBytes,
  bytesToBase64,
  createBackup,
  parseBackup,
  serializeBackup,
} from './backup.js'

const application = {
  id: 'vaga-1',
  title: 'Desenvolvedora Full Stack',
  company: 'Empresa Exemplo',
  status: 'applied',
  appliedAt: '2026-12-10',
  url: 'https://example.com/vaga',
  notes: 'Enviado pelo site',
  description: 'React, Node.js e MySQL',
  resume: { name: 'curriculo.pdf', attachedAt: '2026-12-01T12:00:00.000Z' },
  createdAt: '2026-12-10T12:00:00.000Z',
  updatedAt: '2026-12-10T12:00:00.000Z',
}

const profile = {
  skills: ['react', 'nodejs'],
  desiredRoles: ['Desenvolvedora Full Stack'],
  linkedinUrl: 'https://www.linkedin.com/in/exemplo',
}

const resumeBytes = new TextEncoder().encode('%PDF-1.4 curriculo de teste')
const resumeMeta = {
  name: 'curriculo.pdf',
  size: resumeBytes.length,
  type: 'application/pdf',
  format: 'pdf',
  attachedAt: '2026-12-01T12:00:00.000Z',
}

test('export then import preserves applications, profile and resume', () => {
  const backup = createBackup(
    {
      applications: [application],
      profile,
      resume: { meta: resumeMeta, dataBase64: bytesToBase64(resumeBytes) },
    },
    { now: new Date('2026-12-16T12:00:00.000Z') },
  )

  assert.equal(backup.format, BACKUP_FORMAT)
  assert.equal(backup.version, BACKUP_VERSION)
  assert.equal(backup.resume.fileIncluded, true)

  const restored = parseBackup(serializeBackup(backup))
  assert.deepEqual(restored.applications, [application])
  assert.equal(restored.discardedApplications, 0)
  assert.deepEqual(restored.profile.skills, ['react', 'nodejs'])
  assert.deepEqual(restored.profile.desiredRoles, [
    'Desenvolvedora Full Stack',
  ])
  assert.equal(restored.profile.linkedinUrl, profile.linkedinUrl)
  assert.deepEqual(restored.resume.meta, resumeMeta)
  assert.deepEqual(base64ToBytes(restored.resume.dataBase64), resumeBytes)
  assert.equal(restored.summary.applications, 1)
  assert.equal(restored.summary.resumeFileIncluded, true)
})

test('backup without resume imports with no resume to restore', () => {
  const backup = createBackup({ applications: [], profile, resume: null })
  assert.equal(backup.resume, null)

  const restored = parseBackup(serializeBackup(backup))
  assert.equal(restored.resume, null)
  assert.equal(restored.resumeDiscarded, false)
  assert.equal(restored.summary.resumeName, null)
})

test('backup with resume metadata only says the file was not included', () => {
  const backup = createBackup({
    applications: [],
    profile,
    resume: { meta: resumeMeta },
  })
  assert.equal(backup.resume.fileIncluded, false)
  assert.equal('dataBase64' in backup.resume, false)

  const restored = parseBackup(serializeBackup(backup))
  assert.equal(restored.resume.meta.name, 'curriculo.pdf')
  assert.equal(restored.resume.dataBase64, null)
  assert.equal(restored.summary.resumeFileIncluded, false)
})

test('rejects files that are not a Match Vagas backup', () => {
  assert.throws(() => parseBackup('isto não é json'), /não é um backup/)
  assert.throws(() => parseBackup('[]'), /não é um backup/)
  assert.throws(
    () => parseBackup(JSON.stringify({ format: 'outro-app', version: 1 })),
    /não é um backup/,
  )
  assert.throws(
    () =>
      parseBackup(
        JSON.stringify({ format: BACKUP_FORMAT, applications: [], profile }),
      ),
    /versão reconhecida/,
  )
})

test('rejects backups from a newer version', () => {
  const future = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION + 1,
    applications: [],
    profile,
    resume: null,
  }
  assert.throws(() => parseBackup(JSON.stringify(future)), /versão mais nova/)
})

test('rejects incomplete backups', () => {
  assert.throws(
    () =>
      parseBackup(
        JSON.stringify({ format: BACKUP_FORMAT, version: 1, profile }),
      ),
    /candidaturas não foi encontrada/,
  )
  assert.throws(
    () =>
      parseBackup(
        JSON.stringify({ format: BACKUP_FORMAT, version: 1, applications: [] }),
      ),
    /perfil não foi encontrado/,
  )
})

test('discards invalid or duplicated applications and counts them', () => {
  const backup = createBackup({ applications: [application], profile })
  const tampered = {
    ...backup,
    applications: [
      application,
      { ...application }, // id duplicado
      { id: 'quebrada', title: 42 },
      null,
      'texto solto',
    ],
  }

  const restored = parseBackup(JSON.stringify(tampered))
  assert.deepEqual(restored.applications, [application])
  assert.equal(restored.discardedApplications, 4)
  assert.equal(restored.summary.discardedApplications, 4)
})

test('discards a corrupted resume instead of breaking the import', () => {
  const backup = createBackup({
    applications: [application],
    profile,
    resume: { meta: resumeMeta, dataBase64: bytesToBase64(resumeBytes) },
  })

  const wrongSize = {
    ...backup,
    resume: { ...backup.resume, dataBase64: bytesToBase64(new Uint8Array(3)) },
  }
  const restoredWrongSize = parseBackup(JSON.stringify(wrongSize))
  assert.equal(restoredWrongSize.resume, null)
  assert.equal(restoredWrongSize.resumeDiscarded, true)
  assert.deepEqual(restoredWrongSize.applications, [application])

  const invalidBase64 = {
    ...backup,
    resume: { ...backup.resume, dataBase64: 'não é base64!!' },
  }
  const restoredInvalid = parseBackup(JSON.stringify(invalidBase64))
  assert.equal(restoredInvalid.resume, null)
  assert.equal(restoredInvalid.resumeDiscarded, true)
})

test('base64 helpers round-trip and reject invalid input', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255])
  assert.deepEqual(base64ToBytes(bytesToBase64(bytes)), bytes)
  assert.equal(base64ToBytes(''), null)
  assert.equal(base64ToBytes('abc'), null)
  assert.equal(base64ToBytes(42), null)
})

test('backup file name carries the date', () => {
  assert.equal(
    backupFileName(new Date(2026, 11, 16)),
    'match-vagas-backup-2026-12-16.json',
  )
  assert.equal(
    backupFileName(new Date(2027, 0, 5)),
    'match-vagas-backup-2027-01-05.json',
  )
})
