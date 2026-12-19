import { isValidApplication } from './applications.ts'
import { createProfile } from './profile.ts'
import { isValidResumeMeta } from './resume.ts'

// Backup dos dados do Match Vagas em um arquivo JSON que a própria pessoa
// guarda onde quiser (computador, nuvem, e-mail para si mesma). Este módulo
// é lógica pura: montar, serializar e validar o backup. O download e a
// leitura do arquivo escolhido ficam na interface (App.jsx), e o currículo
// restaurado volta para o IndexedDB (resumeStorage.ts). Nada aqui faz
// requisição de rede: o backup nunca sai do aparelho por conta do app.

export const BACKUP_FORMAT = 'match-vagas-backup'
export const BACKUP_VERSION = 1

// O arquivo do currículo vai incluído em base64 para a restauração ser
// completa (sem ele, trocar de navegador perderia o anexo). Como o
// currículo já tem limite de 10 MB, o JSON fica em torno de 14 MB no pior
// caso — tamanho razoável para guardar e importar.
export function bytesToBase64(bytes) {
  let binary = ''
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary)
}

// Devolve os bytes ou null quando o texto não é base64 válido.
export function base64ToBytes(base64) {
  if (typeof base64 !== 'string' || base64.length === 0) return null
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 !== 0) {
    return null
  }

  try {
    const binary = atob(base64)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return bytes
  } catch {
    return null
  }
}

export function backupFileName(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0')
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `match-vagas-backup-${day}.json`
}

// Monta o objeto de backup a partir do estado atual do app. `resume` é
// { meta, dataBase64 } quando há currículo anexado, ou null.
export function createBackup(
  { applications = [], profile, resume = null } = {},
  { now = new Date() } = {},
) {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    app: 'Match Vagas',
    exportedAt: now.toISOString(),
    applications: applications.filter(isValidApplication),
    profile: createProfile(profile),
    resume:
      resume && isValidResumeMeta(resume.meta)
        ? {
            meta: resume.meta,
            // Sem o conteúdo, o backup guarda só os metadados e avisa que
            // o arquivo em si não foi incluído.
            fileIncluded: typeof resume.dataBase64 === 'string',
            ...(typeof resume.dataBase64 === 'string'
              ? { dataBase64: resume.dataBase64 }
              : {}),
          }
        : null,
  }
}

export function serializeBackup(backup) {
  return JSON.stringify(backup, null, 2)
}

// Valida o currículo dentro do backup separadamente: metadados inválidos ou
// base64 que não bate com o tamanho registrado descartam só o anexo, sem
// invalidar candidaturas e perfil do mesmo arquivo.
function parseResumeBackup(resume) {
  if (resume === null || resume === undefined) {
    return { resume: null, resumeDiscarded: false }
  }
  if (typeof resume !== 'object' || !isValidResumeMeta(resume.meta)) {
    return { resume: null, resumeDiscarded: true }
  }
  if (!resume.fileIncluded) {
    // Backup só com metadados: mantém a informação, sem arquivo para
    // restaurar.
    return {
      resume: { meta: resume.meta, dataBase64: null },
      resumeDiscarded: false,
    }
  }

  const bytes = base64ToBytes(resume.dataBase64)
  // O conteúdo precisa ter exatamente o tamanho registrado; qualquer
  // divergência indica arquivo corrompido ou adulterado.
  if (!bytes || bytes.length !== resume.meta.size) {
    return { resume: null, resumeDiscarded: true }
  }

  return {
    resume: { meta: resume.meta, dataBase64: resume.dataBase64 },
    resumeDiscarded: false,
  }
}

// Valida o texto de um arquivo de backup e devolve os dados prontos para
// restaurar, com um resumo para a pessoa confirmar antes de substituir os
// dados atuais. Lança Error com mensagem em pt-BR quando o arquivo não é
// um backup reconhecido. Registros inválidos dentro de um backup válido
// são descartados e contados, sem quebrar o app.
export function parseBackup(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(
      'Este arquivo não é um backup do Match Vagas: não consegui ler o conteúdo dele.',
    )
  }

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Este arquivo não é um backup do Match Vagas.')
  }
  if (data.format !== BACKUP_FORMAT) {
    throw new Error(
      'Este arquivo não é um backup do Match Vagas. Escolha o arquivo JSON exportado pelo app.',
    )
  }
  if (!Number.isInteger(data.version) || data.version < 1) {
    throw new Error(
      'Este backup não informa uma versão reconhecida e não pode ser importado.',
    )
  }
  if (data.version > BACKUP_VERSION) {
    throw new Error(
      'Este backup foi gerado por uma versão mais nova do Match Vagas. Atualize o app para importar.',
    )
  }
  if (!Array.isArray(data.applications)) {
    throw new Error(
      'Este backup está incompleto: a lista de candidaturas não foi encontrada.',
    )
  }
  if (
    data.profile === null ||
    typeof data.profile !== 'object' ||
    Array.isArray(data.profile)
  ) {
    throw new Error(
      'Este backup está incompleto: o perfil não foi encontrado.',
    )
  }

  const applications = []
  const seenIds = new Set()
  let discardedApplications = 0
  for (const application of data.applications) {
    if (!isValidApplication(application) || seenIds.has(application.id)) {
      discardedApplications += 1
      continue
    }
    seenIds.add(application.id)
    applications.push(application)
  }

  const profile = createProfile(data.profile)
  const { resume, resumeDiscarded } = parseResumeBackup(data.resume)

  return {
    exportedAt:
      typeof data.exportedAt === 'string' ? data.exportedAt : null,
    applications,
    discardedApplications,
    profile,
    resume,
    resumeDiscarded,
    summary: {
      applications: applications.length,
      discardedApplications,
      skills: profile.skills.length,
      desiredRoles: profile.desiredRoles.length,
      hasLinkedin: profile.linkedinUrl.length > 0,
      resumeName: resume?.meta.name ?? null,
      resumeFileIncluded: Boolean(resume?.dataBase64),
      resumeDiscarded,
    },
  }
}
