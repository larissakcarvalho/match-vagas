import { extractSkills } from './skills.ts'

// Modelo e regras do currículo anexado ao perfil. Este módulo é lógica
// pura (sem navegador): o arquivo em si fica no IndexedDB
// (resumeStorage.js) e a leitura do texto fica em resumeText.js.

export const MAX_RESUME_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB

const MAX_RESUME_NAME_LENGTH = 150

// Formatos aceitos e os tipos MIME que os navegadores costumam informar
// para cada um. Alguns navegadores/sistemas não informam tipo nenhum (ou
// informam application/octet-stream); nesses casos a extensão decide.
export const RESUME_FORMATS = {
  pdf: {
    label: 'PDF',
    mimeType: 'application/pdf',
    acceptedTypes: ['application/pdf', 'application/x-pdf'],
  },
  docx: {
    label: 'DOCX',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    acceptedTypes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
    ],
  },
  odt: {
    label: 'ODT',
    mimeType: 'application/vnd.oasis.opendocument.text',
    acceptedTypes: ['application/vnd.oasis.opendocument.text', 'application/zip'],
  },
  rtf: {
    label: 'RTF',
    mimeType: 'application/rtf',
    acceptedTypes: ['application/rtf', 'text/rtf', 'application/x-rtf', 'text/plain'],
  },
  txt: {
    label: 'TXT',
    mimeType: 'text/plain',
    acceptedTypes: ['text/plain'],
  },
}

export const RESUME_FORMAT_LABELS = Object.values(RESUME_FORMATS).map(
  (format) => format.label,
)

export const RESUME_ACCEPT = [
  ...Object.keys(RESUME_FORMATS).map((extension) => `.${extension}`),
  ...Object.values(RESUME_FORMATS).flatMap((format) => format.acceptedTypes),
].join(',')

const GENERIC_FILE_TYPES = new Set(['', 'application/octet-stream'])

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

function fileExtension(name) {
  if (typeof name !== 'string') return ''
  const match = /\.([^.]+)$/.exec(name.trim().toLowerCase())
  return match ? match[1] : ''
}

// Identifica o formato aceito a partir da extensão e confere o tipo MIME
// quando o navegador informa um tipo específico. Devolve a chave do
// formato ('pdf', 'docx', ...) ou null quando não é aceito/confiável.
export function getResumeFormat(file) {
  const extension = fileExtension(file?.name)
  const format = RESUME_FORMATS[extension]
  if (!format) return null

  const type =
    typeof file?.type === 'string'
      ? file.type.toLowerCase().split(';', 1)[0].trim()
      : ''
  if (GENERIC_FILE_TYPES.has(type)) return extension
  return format.acceptedTypes.includes(type) ? extension : null
}

function acceptedFormatsMessage() {
  return `Use um destes formatos: ${RESUME_FORMAT_LABELS.join(', ')}.`
}

// Valida o arquivo escolhido antes de guardar. Lança Error com mensagem
// pronta para mostrar na interface.
export function validateResumeFile(file) {
  if (!file || typeof file.name !== 'string' || !file.name.trim()) {
    throw new Error('Escolha um arquivo de currículo para anexar.')
  }

  if (fileExtension(file.name) === 'doc') {
    throw new Error(
      'O formato .doc antigo não é aceito porque a leitura automática dele não é confiável. ' +
        `Salve o currículo como DOCX ou PDF e tente de novo. ${acceptedFormatsMessage()}`,
    )
  }

  const extension = fileExtension(file.name)
  if (!RESUME_FORMATS[extension]) {
    throw new Error(
      `Este formato de currículo não é aceito. ${acceptedFormatsMessage()}`,
    )
  }
  if (!getResumeFormat(file)) {
    throw new Error(
      'A extensão e o tipo deste arquivo não combinam. Confira se ele é mesmo um ' +
        `${RESUME_FORMATS[extension].label} e tente de novo.`,
    )
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new Error('Este arquivo parece estar vazio. Escolha outro currículo.')
  }
  if (file.size > MAX_RESUME_SIZE_BYTES) {
    throw new Error(
      `Este arquivo tem ${formatFileSize(file.size)} e passa do limite de ` +
        `${formatFileSize(MAX_RESUME_SIZE_BYTES)}. Exporte uma versão menor ` +
        'do currículo e tente de novo.',
    )
  }
}

export function createResumeMeta(file, { now = new Date() } = {}) {
  validateResumeFile(file)
  const format = getResumeFormat(file)

  return {
    name: file.name.trim().slice(0, MAX_RESUME_NAME_LENGTH),
    size: file.size,
    type: RESUME_FORMATS[format].mimeType,
    format,
    attachedAt: now.toISOString(),
  }
}

export function isValidResumeMeta(meta) {
  if (
    meta === null ||
    typeof meta !== 'object' ||
    typeof meta.name !== 'string' ||
    meta.name.trim().length === 0 ||
    !Number.isFinite(meta.size) ||
    meta.size <= 0 ||
    meta.size > MAX_RESUME_SIZE_BYTES ||
    typeof meta.attachedAt !== 'string' ||
    Number.isNaN(new Date(meta.attachedAt).getTime())
  ) {
    return false
  }

  const extension = fileExtension(meta.name)
  if (!RESUME_FORMATS[extension]) return false

  // Registros antigos (só PDF) não têm o campo format; eles continuam
  // válidos. Nos novos, formato e tipo precisam combinar com o nome.
  if (meta.format !== undefined && meta.format !== extension) return false
  if (meta.type !== undefined) {
    const type =
      typeof meta.type === 'string'
        ? meta.type.toLowerCase().split(';', 1)[0].trim()
        : ''
    if (
      !GENERIC_FILE_TYPES.has(type) &&
      !RESUME_FORMATS[extension].acceptedTypes.includes(type)
    ) {
      return false
    }
  }

  return true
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
