import { unzipSync } from 'fflate'
import { createChunkLoadError } from './chunkReload.ts'
import { getResumeFormat, RESUME_FORMATS } from './resume.ts'
import type { ResumeFileLike, ResumeFormatId } from './types.ts'

// Leitura local do texto do currículo para sugerir habilidades. PDF usa
// pdf.js (import dinâmico em pdfText.ts); DOCX/ODT são ZIPs com XML;
// RTF e TXT são texto com marcação ou puro. Nada sai do navegador.

// Teto para o XML descompactado de DOCX/ODT: um currículo legítimo tem
// poucos KB de XML; o limite barra arquivo adulterado feito para travar a
// aba ao descompactar (zip bomb).
const MAX_UNCOMPRESSED_XML_BYTES = 20 * 1024 * 1024

// Detecta a codificação pelo BOM (UTF-16) e tenta UTF-8 estrito antes de
// cair para Windows-1252: currículo antigo em português sem acento quebrado
// vale mais que um erro de leitura.
export function decodeTextBytes(bytes: Uint8Array | ArrayBuffer): string {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)

  if (data[0] === 0xff && data[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(data)
  }
  if (data[0] === 0xfe && data[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(data)
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data)
  } catch {
    // Currículos antigos em português costumam vir em Windows-1252.
    return new TextDecoder('windows-1252').decode(data)
  }
}

function decodeXmlEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
    (entity: string, code: string) => {
      const lower = code.toLowerCase()
      if (lower === 'amp') return '&'
      if (lower === 'lt') return '<'
      if (lower === 'gt') return '>'
      if (lower === 'quot') return '"'
      if (lower === 'apos') return "'"

      const value = lower.startsWith('#x')
        ? Number.parseInt(lower.slice(2), 16)
        : Number.parseInt(lower.slice(1), 10)
      return Number.isFinite(value) ? String.fromCodePoint(value) : entity
    },
  )
}

function cleanExtractedText(text: string): string {
  return text
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function extractDocxText(xml: unknown): string {
  const withoutDeletedText = String(xml || '')
    .replace(/<w:del\b[^>]*>[\s\S]*?<\/w:del>/gi, '')
    .replace(/<w:instrText\b[^>]*>[\s\S]*?<\/w:instrText>/gi, '')

  const parts: string[] = []
  const tokenPattern =
    /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:(?:br|cr)\b[^>]*\/>|<\/w:p>/gi
  let match: RegExpExecArray | null
  while ((match = tokenPattern.exec(withoutDeletedText)) !== null) {
    if (match[1] !== undefined) parts.push(decodeXmlEntities(match[1]))
    else if (/^<w:tab/i.test(match[0])) parts.push('\t')
    else parts.push('\n')
  }

  return cleanExtractedText(parts.join(''))
}

export function extractOdtText(xml: unknown): string {
  const text = String(xml || '')
    .replace(/<office:meta\b[^>]*>[\s\S]*?<\/office:meta>/gi, '')
    .replace(/<text:line-break\b[^>]*\/>/gi, '\n')
    .replace(/<text:tab\b[^>]*\/>/gi, '\t')
    .replace(/<text:s\b[^>]*\/>/gi, ' ')
    .replace(/<\/(?:text:p|text:h|text:list-item|table:table-row)>/gi, '\n')
    .replace(/<[^>]+>/g, '')

  return cleanExtractedText(decodeXmlEntities(text))
}

const RTF_SKIPPED_DESTINATIONS = new Set([
  'fonttbl',
  'colortbl',
  'stylesheet',
  'info',
  'pict',
  'object',
  'header',
  'footer',
  'footnote',
  'annotation',
  'xmlnstbl',
  'datastore',
  'themedata',
  'colorschememapping',
  'latentstyles',
  'listtable',
  'listoverridetable',
  'rsidtbl',
  'generator',
  'filetbl',
  'revtbl',
])

function decodeRtfByte(hex: string): string {
  return new TextDecoder('windows-1252').decode(
    new Uint8Array([Number.parseInt(hex, 16)]),
  )
}

// Conversor RTF básico: mantém o texto visível, ignora tabelas de fontes,
// estilos, imagens e outros destinos que não são conteúdo do currículo.
export function extractRtfText(rtf: unknown): string {
  const source = String(rtf || '')
  const parts: string[] = []
  interface RtfGroupState {
    skip: boolean
    unicodeFallback: number
    firstToken: boolean
  }
  const stack: RtfGroupState[] = [
    { skip: false, unicodeFallback: 1, firstToken: true },
  ]
  let index = 0
  let fallbackToSkip = 0

  const current = (): RtfGroupState =>
    stack[stack.length - 1] as RtfGroupState

  while (index < source.length) {
    // index está sempre dentro da string pelo laço acima.
    const char = source[index] as string

    if (char === '{') {
      stack.push({ ...current(), firstToken: true })
      index += 1
      continue
    }
    if (char === '}') {
      if (stack.length > 1) stack.pop()
      index += 1
      continue
    }

    if (char === '\\') {
      const rest = source.slice(index + 1)

      if (rest.startsWith("'")) {
        const hex = rest.slice(1, 3)
        if (/^[0-9a-f]{2}$/i.test(hex)) {
          if (fallbackToSkip > 0) fallbackToSkip -= 1
          else if (!current().skip) parts.push(decodeRtfByte(hex))
          index += 4
        } else {
          index += 2
        }
        current().firstToken = false
        continue
      }

      const symbol = rest[0]
      if (symbol === '*' && current().firstToken) {
        // Grupo de destino ignorável (\*\...): não é texto do currículo.
        current().skip = true
        index += 2
        continue
      }
      if (symbol === '\\' || symbol === '{' || symbol === '}') {
        if (fallbackToSkip > 0) fallbackToSkip -= 1
        else if (!current().skip) parts.push(symbol)
        index += 2
        current().firstToken = false
        continue
      }
      if (symbol === '~') {
        if (!current().skip) parts.push(' ')
        index += 2
        current().firstToken = false
        continue
      }
      if (symbol === '-' || symbol === '_') {
        index += 2
        current().firstToken = false
        continue
      }

      const wordMatch = /^([a-zA-Z]+)(-?\d+)? ?/.exec(rest)
      if (!wordMatch) {
        index += 2
        current().firstToken = false
        continue
      }

      const word = (wordMatch[1] ?? '').toLowerCase()
      const argument = wordMatch[2] ? Number.parseInt(wordMatch[2], 10) : null
      index += 1 + wordMatch[0].length

      if (current().firstToken && RTF_SKIPPED_DESTINATIONS.has(word)) {
        current().skip = true
      }
      current().firstToken = false
      if (current().skip) continue

      if (word === 'par' || word === 'line' || word === 'sect') {
        parts.push('\n')
      } else if (word === 'tab') {
        parts.push('\t')
      } else if (word === 'uc' && argument !== null) {
        current().unicodeFallback = Math.max(0, argument)
      } else if (word === 'u' && argument !== null) {
        const codePoint = argument < 0 ? argument + 65536 : argument
        parts.push(String.fromCodePoint(codePoint))
        fallbackToSkip = current().unicodeFallback
      }
      continue
    }

    if (char !== '\r' && char !== '\n') {
      if (fallbackToSkip > 0) fallbackToSkip -= 1
      else if (!current().skip) parts.push(char)
      current().firstToken = false
    }
    index += 1
  }

  return cleanExtractedText(parts.join(''))
}

function extractXmlFromZip(
  bytes: Uint8Array,
  expectedPath: string,
  formatLabel: string,
): string {
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes, {
      filter: (file) => {
        const normalizedName = file.name.replaceAll('\\', '/').toLowerCase()
        if (normalizedName !== expectedPath) return false
        if (file.originalSize > MAX_UNCOMPRESSED_XML_BYTES) {
          throw new Error('xml-too-large')
        }
        return true
      },
    })
  } catch (error) {
    if ((error as { message?: unknown })?.message === 'xml-too-large') {
      throw new Error(
        `O conteúdo interno deste ${formatLabel} é grande demais para ler com segurança. ` +
          'Exporte uma versão menor ou cole o texto do currículo abaixo.',
        { cause: error },
      )
    }
    throw new Error(
      `Não foi possível ler este ${formatLabel}. Confira se o arquivo abre normalmente ou cole o texto do currículo abaixo.`,
      { cause: error },
    )
  }

  const entryName = Object.keys(entries).find(
    (name) => name.replaceAll('\\', '/').toLowerCase() === expectedPath,
  )
  if (!entryName) {
    throw new Error(
      `Este arquivo não parece ser um ${formatLabel} válido. Confira o arquivo ou cole o texto do currículo abaixo.`,
    )
  }

  return decodeTextBytes(entries[entryName] as Uint8Array)
}

export function extractTextFromResumeBytes(
  bytes: Uint8Array | ArrayBuffer,
  format: ResumeFormatId,
): string {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)

  if (format === 'txt') return cleanExtractedText(decodeTextBytes(data))
  if (format === 'rtf') return extractRtfText(decodeTextBytes(data))
  if (format === 'docx') {
    return extractDocxText(
      extractXmlFromZip(data, 'word/document.xml', 'DOCX'),
    )
  }
  if (format === 'odt') {
    return extractOdtText(extractXmlFromZip(data, 'content.xml', 'ODT'))
  }

  throw new Error(
    `Não sei ler o formato ${RESUME_FORMATS[format]?.label ?? format}.`,
  )
}

// Recebe o File escolhido e devolve o texto extraído localmente.
export async function extractResumeText(
  file: ResumeFileLike & { arrayBuffer(): Promise<ArrayBuffer> },
): Promise<string> {
  const format = getResumeFormat(file)
  if (!format) {
    throw new Error('Formato de currículo não aceito para leitura.')
  }

  let data: ArrayBuffer
  try {
    data = await file.arrayBuffer()
  } catch (error) {
    throw new Error(
      'Não consegui abrir este arquivo neste navegador. Confira se ele ' +
        'abre normalmente ou cole o texto do currículo abaixo.',
      { cause: error },
    )
  }

  if (format === 'pdf') {
    let pdfText: typeof import('./pdfText.ts')
    try {
      // Import dinâmico: o leitor de PDF é um chunk separado. Se a
      // página é de uma versão anterior e houve deploy, esse arquivo
      // pode não existir mais (404) — quem chama recarrega a página
      // uma vez em vez de mostrar o erro cru do navegador.
      pdfText = await import('./pdfText.ts')
    } catch (error) {
      throw createChunkLoadError(error)
    }
    return pdfText.extractPdfText(data)
  }

  return extractTextFromResumeBytes(new Uint8Array(data), format)
}
