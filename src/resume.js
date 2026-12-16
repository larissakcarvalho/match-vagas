import { extractSkills } from './skills.js'

// Modelo e regras do currículo anexado ao perfil. Este módulo é lógica
// pura (sem navegador): o arquivo em si fica no IndexedDB
// (resumeStorage.js) e a leitura do PDF fica em pdfText.js.

export const MAX_RESUME_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB

const MAX_RESUME_NAME_LENGTH = 150

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return ''

  if (bytes < 1024) return `${bytes} B`

  const units = ['KB', 'MB', 'GB']
  let value = bytes
  let unit = 'B'
  for (const nextUnit of units) {
    if (value < 1024) break
    value /= 1024
    unit = nextUnit
  }

  const formatted = new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: value >= 100 ? 0 : 1,
  }).format(value)
  return `${formatted} ${unit}`
}

function isPdfFile(file) {
  const type = typeof file?.type === 'string' ? file.type.toLowerCase() : ''
  const name = typeof file?.name === 'string' ? file.name.toLowerCase() : ''
  return type === 'application/pdf' || name.endsWith('.pdf')
}

// Valida o arquivo escolhido antes de guardar. Lança Error com mensagem
// pronta para mostrar na interface.
export function validateResumeFile(file) {
  if (!file || typeof file.name !== 'string' || !file.name.trim()) {
    throw new Error('Escolha um arquivo de currículo para anexar.')
  }
  if (!isPdfFile(file)) {
    throw new Error('O currículo precisa ser um arquivo PDF.')
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new Error('Este arquivo parece estar vazio. Escolha outro PDF.')
  }
  if (file.size > MAX_RESUME_SIZE_BYTES) {
    throw new Error(
      `Este PDF tem ${formatFileSize(file.size)} e passa do limite de ` +
        `${formatFileSize(MAX_RESUME_SIZE_BYTES)}. Exporte uma versão menor ` +
        'do currículo e tente de novo.',
    )
  }
}

export function createResumeMeta(file, { now = new Date() } = {}) {
  validateResumeFile(file)

  return {
    name: file.name.trim().slice(0, MAX_RESUME_NAME_LENGTH),
    size: file.size,
    type: 'application/pdf',
    attachedAt: now.toISOString(),
  }
}

export function isValidResumeMeta(meta) {
  return (
    meta !== null &&
    typeof meta === 'object' &&
    typeof meta.name === 'string' &&
    meta.name.trim().length > 0 &&
    Number.isFinite(meta.size) &&
    meta.size > 0 &&
    meta.size <= MAX_RESUME_SIZE_BYTES &&
    typeof meta.attachedAt === 'string' &&
    !Number.isNaN(new Date(meta.attachedAt).getTime())
  )
}

// Referência guardada em cada candidatura: qual currículo foi usado.
// Só nome e data do anexo — o arquivo continua apenas no perfil.
export function createResumeReference(meta) {
  if (!isValidResumeMeta(meta)) return null
  return { name: meta.name, attachedAt: meta.attachedAt }
}

// O campo é opcional nas candidaturas: registros antigos (sem o campo)
// continuam válidos; quando presente, precisa ter nome e data.
export function isValidResumeReference(reference) {
  if (reference === undefined || reference === null) return true

  return (
    typeof reference === 'object' &&
    typeof reference.name === 'string' &&
    reference.name.trim().length > 0 &&
    typeof reference.attachedAt === 'string' &&
    !Number.isNaN(new Date(reference.attachedAt).getTime())
  )
}

export function normalizeResumeReference(reference) {
  if (!isValidResumeReference(reference) || !reference) return undefined

  return {
    name: reference.name.trim().slice(0, MAX_RESUME_NAME_LENGTH),
    attachedAt: reference.attachedAt,
  }
}

// Habilidades encontradas no texto do currículo que ainda não estão no
// perfil, para a pessoa confirmar quais entram. Devolve ids canônicos.
export function suggestSkillsFromText(text, currentSkills = []) {
  const current = new Set(currentSkills)
  return extractSkills(text).filter((skillId) => !current.has(skillId))
}
