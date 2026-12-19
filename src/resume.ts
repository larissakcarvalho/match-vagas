import { extractSkills } from './skills.ts'
import type {
  ResumeFileLike,
  ResumeFormatId,
  ResumeMeta,
  ResumeReference,
  SkillId,
} from './types.ts'

// Modelo e regras do currículo anexado ao perfil. Este módulo é lógica
// pura (sem navegador): o arquivo em si fica no IndexedDB
// (resumeStorage.ts) e a leitura do texto fica em resumeText.ts.

export const MAX_RESUME_SIZE_BYTES = 10 * 1024 * 1024 // 10 MB

const MAX_RESUME_NAME_LENGTH = 150

// Formatos aceitos e os tipos MIME que os navegadores costumam informar
// para cada um. Alguns navegadores/sistemas não informam tipo nenhum (ou
// informam application/octet-stream); nesses casos a extensão decide.
export interface ResumeFormat {
  label: string
  mimeType: string
  acceptedTypes: string[]
}

export const RESUME_FORMATS: Record<ResumeFormatId, ResumeFormat> = {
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

export function formatFileSize(bytes: number): string {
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

function fileExtension(name: unknown): string {
  if (typeof name !== 'string') return ''
  const match = /\.([^.]+)$/.exec(name.trim().toLowerCase())
  return match?.[1] ?? ''
}

// Identifica o formato aceito a partir da extensão e confere o tipo MIME
// quando o navegador informa um tipo específico. Devolve a chave do
// formato ('pdf', 'docx', ...) ou null quando não é aceito/confiável.
export function getResumeFormat(
  file: ResumeFileLike | null | undefined,
): ResumeFormatId | null {
  const extension = fileExtension(file?.name) as ResumeFormatId
  const format = RESUME_FORMATS[extension]
  if (!format) return null

  const type =
    typeof file?.type === 'string'
      ? file.type.toLowerCase().split(';', 1)[0]?.trim() ?? ''
      : ''
  if (GENERIC_FILE_TYPES.has(type)) return extension
  return format.acceptedTypes.includes(type) ? extension : null
}

function acceptedFormatsMessage(): string {
  return `Use um destes formatos: ${RESUME_FORMAT_LABELS.join(', ')}.`
}

// Valida o arquivo escolhido antes de guardar. Lança Error com mensagem
// pronta para mostrar na interface.
export function validateResumeFile(
  file: ResumeFileLike | null | undefined,
): asserts file is Required<ResumeFileLike> & {
  name: string
  size: number
} {
  if (!file || typeof file.name !== 'string' || !file.name.trim()) {
    throw new Error('Escolha um arquivo de currículo para anexar.')
  }

  if (fileExtension(file.name) === 'doc') {
    throw new Error(
      'O formato .doc antigo não é aceito porque a leitura automática dele não é confiável. ' +
        `Salve o currículo como DOCX ou PDF e tente de novo. ${acceptedFormatsMessage()}`,
    )
  }

  const extension = fileExtension(file.name) as ResumeFormatId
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
  if (!Number.isFinite(file.size) || (file.size as number) <= 0) {
    throw new Error('Este arquivo parece estar vazio. Escolha outro currículo.')
  }
  if ((file.size as number) > MAX_RESUME_SIZE_BYTES) {
    throw new Error(
      `Este arquivo tem ${formatFileSize(file.size as number)} e passa do limite de ` +
        `${formatFileSize(MAX_RESUME_SIZE_BYTES)}. Exporte uma versão menor ` +
        'do currículo e tente de novo.',
    )
  }
}

export function createResumeMeta(
  file: ResumeFileLike,
  { now = new Date() }: { now?: Date } = {},
): ResumeMeta {
  validateResumeFile(file)
  // validateResumeFile já garantiu formato aceito; o null daqui seria
  // inalcançável, mas o tipo pede a conferência explícita.
  const format = getResumeFormat(file) as ResumeFormatId

  return {
    name: file.name.trim().slice(0, MAX_RESUME_NAME_LENGTH),
    size: file.size,
    type: RESUME_FORMATS[format].mimeType,
    format,
    attachedAt: now.toISOString(),
  }
}

export function isValidResumeMeta(meta: unknown): meta is ResumeMeta {
  const candidate = meta as Partial<ResumeMeta> | null
  if (
    candidate === null ||
    typeof candidate !== 'object' ||
    typeof candidate.name !== 'string' ||
    candidate.name.trim().length === 0 ||
    typeof candidate.size !== 'number' ||
    !Number.isFinite(candidate.size) ||
    candidate.size <= 0 ||
    candidate.size > MAX_RESUME_SIZE_BYTES ||
    typeof candidate.attachedAt !== 'string' ||
    Number.isNaN(new Date(candidate.attachedAt).getTime())
  ) {
    return false
  }

  const extension = fileExtension(candidate.name) as ResumeFormatId
  if (!RESUME_FORMATS[extension]) return false

  // Registros antigos (só PDF) não têm o campo format; eles continuam
  // válidos. Nos novos, formato e tipo precisam combinar com o nome.
  if (candidate.format !== undefined && candidate.format !== extension) return false
  if (candidate.type !== undefined) {
    const type =
      typeof candidate.type === 'string'
        ? candidate.type.toLowerCase().split(';', 1)[0]?.trim() ?? ''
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
export function createResumeReference(
  meta: unknown,
): ResumeReference | null {
  if (!isValidResumeMeta(meta)) return null
  return { name: meta.name, attachedAt: meta.attachedAt }
}

// O campo é opcional nas candidaturas: registros antigos (sem o campo)
// continuam válidos; quando presente, precisa ter nome e data.
export function isValidResumeReference(
  reference: unknown,
): reference is ResumeReference | null | undefined {
  if (reference === undefined || reference === null) return true

  const candidate = reference as Partial<ResumeReference>
  return (
    typeof candidate === 'object' &&
    typeof candidate.name === 'string' &&
    candidate.name.trim().length > 0 &&
    typeof candidate.attachedAt === 'string' &&
    !Number.isNaN(new Date(candidate.attachedAt).getTime())
  )
}

export function normalizeResumeReference(
  reference: unknown,
): ResumeReference | undefined {
  if (!isValidResumeReference(reference) || !reference) return undefined

  return {
    name: reference.name.trim().slice(0, MAX_RESUME_NAME_LENGTH),
    attachedAt: reference.attachedAt,
  }
}

// Habilidades encontradas no texto do currículo que ainda não estão no
// perfil, para a pessoa confirmar quais entram. Devolve ids canônicos.
export function suggestSkillsFromText(
  text: string,
  currentSkills: SkillId[] = [],
): SkillId[] {
  const current = new Set(currentSkills)
  return extractSkills(text).filter((skillId) => !current.has(skillId))
}
