import { unzipSync } from 'fflate'
import { normalizeSkillName, normalizeText } from './skills.ts'
import { decodeTextBytes } from './resumeText.ts'
import type { Profile, SkillId } from './types.ts'

// Integração legítima com o LinkedIn: a pessoa importa a exportação dos
// próprios dados (ZIP ou CSVs Skills/Positions). Sem scraping, sem login
// automatizado e sem enviar nada para servidor — a leitura é local.

// Limites de tamanho/quantidade da importação: protegem a aba de travar com
// um ZIP gigante ou adulterado (zip bomb) e mantêm as sugestões num tamanho
// revisável pela pessoa. Ultrapassar qualquer limite rejeita a importação
// com mensagem clara, em vez de processar pela metade.
export const MAX_LINKEDIN_IMPORT_BYTES = 25 * 1024 * 1024 // 25 MB
const MAX_LINKEDIN_CSV_BYTES = 5 * 1024 * 1024
const MAX_LINKEDIN_CSV_FILES = 30
const MAX_SUGGESTED_SKILLS = 50
const MAX_SUGGESTED_ROLES = 10
const MAX_ITEM_LENGTH = 60

export function normalizeLinkedInUrl(value: unknown): string {
  const raw = String(value || '').trim()
  if (!raw) return ''

  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  let url: URL
  try {
    url = new URL(withProtocol)
  } catch {
    return ''
  }

  const hostname = url.hostname.toLowerCase().replace(/^www\./, '')
  if (hostname !== 'linkedin.com') return ''

  const match = /^\/in\/([^/]+)\/?$/.exec(url.pathname)
  if (!match) return ''

  let slug: string
  try {
    slug = decodeURIComponent(match[1] ?? '').trim()
  } catch {
    return ''
  }
  if (!slug) return ''

  return `https://www.linkedin.com/in/${encodeURIComponent(slug)}`
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r\n|\n|\r/, 1)[0] ?? ''
  const candidates = [',', ';', '\t']
  let best = ','
  let bestCount = -1
  let inQuotes = false

  for (const delimiter of candidates) {
    let count = 0
    inQuotes = false
    for (let index = 0; index < firstLine.length; index += 1) {
      const char = firstLine[index]
      if (char === '"') {
        if (inQuotes && firstLine[index + 1] === '"') index += 1
        else inQuotes = !inQuotes
      } else if (!inQuotes && char === delimiter) {
        count += 1
      }
    }
    if (count > bestCount) {
      best = delimiter
      bestCount = count
    }
  }

  return best
}

// Parser CSV suficiente para a exportação do LinkedIn: aspas, vírgulas e
// quebras de linha dentro de campos, aspas duplicadas, BOM e CRLF.
export function parseCsv(text: unknown): string[][] {
  const source = String(text || '').replace(/^\uFEFF/, '')
  if (!source.trim()) return []

  const delimiter = detectDelimiter(source)
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    const next = source[index + 1]

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"'
        index += 1
      } else if (char === '"') {
        inQuotes = false
      } else {
        field += char
      }
      continue
    }

    if (char === '"' && field === '') {
      inQuotes = true
    } else if (char === delimiter) {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && next === '\n') index += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }

  row.push(field)
  rows.push(row)

  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''))
}

function normalizeHeader(value: string): string {
  return normalizeText(value).trim()
}

function findColumn(headers: string[], aliases: string[]): number {
  const normalizedAliases = aliases.map(normalizeHeader)
  return headers.findIndex((header) =>
    normalizedAliases.includes(normalizeHeader(header)),
  )
}

function uniqueItems(
  items: (string | undefined)[],
  limit: number,
  keyForItem: (item: string) => string = normalizeText,
): string[] {
  const result: string[] = []
  const seen = new Set<string>()
  for (const item of items) {
    const trimmed = String(item || '')
      .trim()
      .slice(0, MAX_ITEM_LENGTH)
    if (!trimmed) continue
    const key = keyForItem(trimmed)
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
    if (result.length >= limit) break
  }
  return result
}

const SKILL_HEADERS = ['name', 'nome', 'skill', 'skills', 'habilidade', 'habilidades', 'competencia', 'competencias']
const TITLE_HEADERS = ['title', 'titulo', 'cargo', 'position', 'funcao']
const COMPANY_HEADERS = ['company name', 'company', 'empresa', 'nome da empresa']
const DESCRIPTION_HEADERS = ['description', 'descricao', 'resumo']

// Reconhece qual CSV da exportação é qual pelo nome do arquivo e pelos
// cabeçalhos (em inglês ou português, conforme o idioma da conta), porque a
// exportação do LinkedIn traz dezenas de arquivos e só Skills/Positions
// interessam aqui.
type LinkedInCsvKind = 'skills' | 'positions'

function classifyCsv(
  name: string,
  rows: string[][],
): LinkedInCsvKind | null {
  const basename = String(name || '')
    .replaceAll('\\', '/')
    .split('/')
    .pop()
    ?.toLowerCase() ?? ''
  if (basename === 'skills.csv' || basename.includes('habilidade')) {
    return 'skills'
  }
  if (
    basename === 'positions.csv' ||
    basename.includes('cargo') ||
    basename.includes('experiencia')
  ) {
    return 'positions'
  }

  const headers = rows[0] ?? []
  const hasSkillHeader = findColumn(headers, SKILL_HEADERS) >= 0
  const hasTitleHeader = findColumn(headers, TITLE_HEADERS) >= 0
  const hasCompanyHeader = findColumn(headers, COMPANY_HEADERS) >= 0
  if (hasTitleHeader && hasCompanyHeader) return 'positions'
  if (hasSkillHeader && headers.length <= 2) return 'skills'
  return null
}

function parseSkillsRows(rows: string[][]): string[] {
  if (rows.length === 0) return []
  const column = findColumn(rows[0] ?? [], SKILL_HEADERS)
  const startRow = column >= 0 ? 1 : 0
  const valueColumn = column >= 0 ? column : 0
  return uniqueItems(
    rows.slice(startRow).map((row) => row[valueColumn]),
    MAX_SUGGESTED_SKILLS,
    (skill) => normalizeSkillName(skill) ?? normalizeText(skill),
  )
}

function parsePositionsRows(rows: string[][]): {
  roles: string[]
  text: string
} {
  if (rows.length === 0) return { roles: [], text: '' }
  const titleColumn = findColumn(rows[0] ?? [], TITLE_HEADERS)
  const descriptionColumn = findColumn(rows[0] ?? [], DESCRIPTION_HEADERS)
  const startRow = titleColumn >= 0 ? 1 : 0
  const valueColumn = titleColumn >= 0 ? titleColumn : 0
  const dataRows = rows.slice(startRow)

  return {
    roles: uniqueItems(
      dataRows.map((row) => row[valueColumn]),
      MAX_SUGGESTED_ROLES,
    ),
    text: dataRows
      .map((row) =>
        [row[valueColumn], descriptionColumn >= 0 ? row[descriptionColumn] : '']
          .filter(Boolean)
          .join(' '),
      )
      .join('\n'),
  }
}

// Arquivo CSV da exportação já lido como texto.
export interface LinkedInCsvFile {
  name: string
  text: string
}

// Resultado bruto da importação, antes de virar sugestão confirmável.
export interface LinkedInImport {
  skills: string[]
  roles: string[]
  positionText: string
  foundFiles: string[]
}

// Recebe [{ name, text }] e devolve habilidades/cargos brutos encontrados
// nos CSVs reconhecidos da exportação.
export function parseLinkedInCsvFiles(
  files: LinkedInCsvFile[],
): LinkedInImport {
  const skills: string[] = []
  const roles: string[] = []
  const positionTexts: string[] = []
  const foundFiles: string[] = []

  for (const file of files) {
    const rows = parseCsv(file.text)
    const kind = classifyCsv(file.name, rows)
    if (!kind) continue

    foundFiles.push(file.name)
    if (kind === 'skills') skills.push(...parseSkillsRows(rows))
    if (kind === 'positions') {
      const positions = parsePositionsRows(rows)
      roles.push(...positions.roles)
      if (positions.text) positionTexts.push(positions.text)
    }
  }

  return {
    skills: uniqueItems(
      skills,
      MAX_SUGGESTED_SKILLS,
      (skill) => normalizeSkillName(skill) ?? normalizeText(skill),
    ),
    roles: uniqueItems(roles, MAX_SUGGESTED_ROLES),
    positionText: positionTexts.join('\n'),
    foundFiles,
  }
}

// Descompacta só os CSVs relevantes, conferindo tamanho declarado de cada
// arquivo antes de extrair — o restante do ZIP nem é lido.
export function extractLinkedInZip(
  bytes: Uint8Array | ArrayBuffer,
): LinkedInImport {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let csvCount = 0
  let totalCsvBytes = 0
  let entries: Record<string, Uint8Array>

  try {
    entries = unzipSync(data, {
      filter: (file) => {
        const basename = file.name
          .replaceAll('\\', '/')
          .split('/')
          .pop()
          ?.toLowerCase() ?? ''
        const isRelevant =
          basename === 'skills.csv' ||
          basename === 'positions.csv' ||
          basename.includes('habilidade') ||
          basename.includes('cargo') ||
          basename.includes('experiencia')
        if (!isRelevant) return false
        csvCount += 1
        totalCsvBytes += file.originalSize
        if (
          csvCount > MAX_LINKEDIN_CSV_FILES ||
          file.originalSize > MAX_LINKEDIN_CSV_BYTES ||
          totalCsvBytes > MAX_LINKEDIN_CSV_BYTES * 2
        ) {
          throw new Error('linkedin-export-too-large')
        }
        return true
      },
    })
  } catch (error) {
    if (
      (error as { message?: unknown })?.message ===
      'linkedin-export-too-large'
    ) {
      throw new Error(
        'Esta exportação do LinkedIn é grande demais para ler com segurança. ' +
          'Importe apenas os arquivos Skills.csv e Positions.csv.',
        { cause: error },
      )
    }
    throw new Error(
      'Não foi possível abrir este ZIP. Confira se ele é a exportação de dados do LinkedIn ou importe os CSVs Skills.csv e Positions.csv.',
      { cause: error },
    )
  }

  return parseLinkedInCsvFiles(
    Object.entries(entries).map(([name, content]) => ({
      name,
      text: decodeTextBytes(content),
    })),
  )
}

function mergeLinkedInImports(imports: LinkedInImport[]): LinkedInImport {
  return {
    skills: uniqueItems(
      imports.flatMap((item) => item.skills),
      MAX_SUGGESTED_SKILLS,
      (skill) => normalizeSkillName(skill) ?? normalizeText(skill),
    ),
    roles: uniqueItems(
      imports.flatMap((item) => item.roles),
      MAX_SUGGESTED_ROLES,
    ),
    positionText: imports
      .map((item) => item.positionText)
      .filter(Boolean)
      .join('\n'),
    foundFiles: imports.flatMap((item) => item.foundFiles),
  }
}

// Recebe os File escolhidos (ZIP da exportação e/ou CSVs soltos) e lê
// tudo localmente.
// Arquivo escolhido pela pessoa, no formato mínimo que a importação
// usa. Um File do navegador satisfaz este tipo.
export interface LinkedInImportFileLike {
  name?: unknown
  size?: unknown
  arrayBuffer(): Promise<ArrayBuffer>
}

export async function parseLinkedInImportFiles(
  files: Iterable<LinkedInImportFileLike>,
): Promise<LinkedInImport> {
  const selected = [...files]
  if (selected.length === 0) {
    throw new Error('Escolha o ZIP da exportação do LinkedIn ou os CSVs Skills.csv e Positions.csv.')
  }

  const totalSize = selected.reduce(
    (sum, file) =>
      sum + (Number.isFinite(file?.size) ? (file.size as number) : 0),
    0,
  )
  if (totalSize > MAX_LINKEDIN_IMPORT_BYTES) {
    throw new Error(
      'Os arquivos selecionados passam do limite total de 25 MB. Importe apenas o ZIP da exportação ou os CSVs Skills.csv e Positions.csv.',
    )
  }

  const imports: LinkedInImport[] = []
  for (const file of selected) {
    const name = typeof file?.name === 'string' ? file.name : ''
    const lowerName = name.toLowerCase()
    if (!lowerName.endsWith('.zip') && !lowerName.endsWith('.csv')) {
      throw new Error(
        `"${name || 'Arquivo'}" não é ZIP nem CSV. Importe a exportação do LinkedIn em ZIP ou os arquivos Skills.csv e Positions.csv.`,
      )
    }
    if (!Number.isFinite(file.size) || (file.size as number) <= 0) {
      throw new Error(`"${name}" parece estar vazio. Escolha outro arquivo.`)
    }
    if ((file.size as number) > MAX_LINKEDIN_IMPORT_BYTES) {
      throw new Error(
        `"${name}" passa do limite de 25 MB. Importe apenas os arquivos Skills.csv e Positions.csv da exportação.`,
      )
    }

    const bytes = new Uint8Array(await file.arrayBuffer())
    if (lowerName.endsWith('.zip')) {
      imports.push(extractLinkedInZip(bytes))
    } else {
      imports.push(
        parseLinkedInCsvFiles([{ name, text: decodeTextBytes(bytes) }]),
      )
    }
  }

  const merged = mergeLinkedInImports(imports)
  if (merged.skills.length === 0 && merged.roles.length === 0) {
    throw new Error(
      'Não encontrei habilidades nem cargos neste arquivo. Confira se ele contém Skills.csv ou Positions.csv da exportação do LinkedIn.',
    )
  }
  return merged
}

// Transforma a importação em sugestões confirmáveis: habilidades conhecidas
// viram ids canônicos, as demais ficam como estão no LinkedIn; nada que já
// está no perfil é sugerido de novo.
export interface LinkedInSuggestions {
  skills: SkillId[]
  roles: string[]
}

export function suggestFromLinkedInImport(
  imported: Partial<LinkedInImport> | null | undefined,
  profile: Partial<Profile> = {},
): LinkedInSuggestions {
  const currentSkills = new Set(
    (profile.skills ?? []).map((skill) => normalizeText(skill)),
  )
  const currentRoles = new Set(
    (profile.desiredRoles ?? []).map((role) => normalizeText(role)),
  )

  const skills: SkillId[] = []
  const seenSkills = new Set<string>()
  for (const rawSkill of imported?.skills ?? []) {
    const skill = normalizeSkillName(rawSkill) ?? String(rawSkill).trim()
    const key = normalizeText(skill)
    if (!skill || currentSkills.has(key) || seenSkills.has(key)) continue
    seenSkills.add(key)
    skills.push(skill.slice(0, MAX_ITEM_LENGTH))
    if (skills.length >= MAX_SUGGESTED_SKILLS) break
  }

  const roles = uniqueItems(imported?.roles ?? [], MAX_SUGGESTED_ROLES).filter(
    (role) => !currentRoles.has(normalizeText(role)),
  )

  return { skills, roles }
}
