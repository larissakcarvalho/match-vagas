// Recuperação quando um chunk de import dinâmico some após um deploy.
//
// O app carrega o leitor de PDF sob demanda (import dinâmico). Se a
// página foi aberta na versão anterior e um deploy novo entra no ar, o
// arquivo do chunk antigo deixa de existir (404) e o navegador lança um
// erro cru em inglês, do tipo "Failed to fetch dynamically imported
// module: https://.../assets/pdfText-XXXX.js". Esse texto técnico nunca
// deve aparecer para a pessoa: o caminho certo é recarregar a página uma
// única vez para pegar a versão nova (o currículo já anexado fica no
// IndexedDB e a leitura é retomada depois do reload). Se mesmo depois do
// reload o chunk falhar, mostramos uma mensagem amigável em pt-BR com um
// botão "Recarregar página", sem entrar em loop de reload.

export const CHUNK_RELOAD_FLAG = 'match-vagas.chunk-reloaded'
export const PENDING_RESUME_READ_FLAG = 'match-vagas.pending-resume-read'

export const CHUNK_LOAD_ERROR_CODE = 'chunk-load-failed' as const

// Erro de carregamento de chunk: um Error comum com o código que
// isChunkLoadError reconhece sem depender do texto do navegador.
export interface ChunkLoadError extends Error {
  code: typeof CHUNK_LOAD_ERROR_CODE
}

// Armazenamento de sessão no formato mínimo usado pelas flags; o
// sessionStorage do navegador satisfaz, e os testes injetam um falso.
export interface SessionFlagStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /failed to load module script/i,
  /loading chunk [\w-]+ failed/i,
  /chunkloaderror/i,
]

// Mensagens técnicas do navegador que nunca devem ir para a tela.
const TECHNICAL_MESSAGE_PATTERNS = [
  ...CHUNK_ERROR_PATTERNS,
  /failed to fetch/i,
  /networkerror/i,
  /load failed/i,
  /https?:\/\//i,
  /\btypeerror\b/i,
  /\bsyntaxerror\b/i,
  /unexpected token/i,
  /is not a function/i,
  /cannot read propert/i,
  /indexeddb/i,
  // Erro do pdf.js quando o worker não carrega ou é configurado
  // errado; nunca deve aparecer cru para a pessoa.
  /workersrc/i,
  /invalid [`'"]?\w+[`'"]? type/i,
]

function errorChain(error: unknown): unknown[] {
  const chain: unknown[] = []
  let current: unknown = error
  while (current && chain.length < 5) {
    chain.push(current)
    current = (current as { cause?: unknown }).cause
  }
  return chain
}

export function isChunkLoadError(error: unknown): boolean {
  return errorChain(error).some((item) => {
    const candidate = item as
      | { code?: unknown; name?: unknown; message?: unknown }
      | null
      | undefined
    if (candidate?.code === CHUNK_LOAD_ERROR_CODE) return true
    if (candidate?.name === 'ChunkLoadError') return true
    const message =
      typeof candidate?.message === 'string' ? candidate.message : ''
    return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message))
  })
}

// Erro amigável para quando um módulo sob demanda não carrega. Quem
// captura decide recarregar ou mostrar o botão; a mensagem já está em
// pt-BR e deixa claro que o currículo anexado não se perdeu.
export function createChunkLoadError(cause?: unknown): ChunkLoadError {
  const error = new Error(
    'O app foi atualizado enquanto esta página estava aberta, então não ' +
      'consegui carregar o leitor do currículo. Seu currículo foi ' +
      'anexado e está guardado neste navegador — recarregue a página ' +
      'para eu terminar a leitura das habilidades.',
    { cause },
  )
  return Object.assign(error, { code: CHUNK_LOAD_ERROR_CODE })
}

// Decide o que fazer diante de um erro de leitura de arquivo:
// - 'reload-once': erro de chunk e ainda não recarregamos nesta sessão;
// - 'show-reload-button': erro de chunk, mas já recarregamos uma vez
//   (recarregar de novo sozinho poderia virar loop);
// - 'none': outro erro, tratado com a mensagem amigável normal.
export type ChunkRecoveryDecision =
  | 'reload-once'
  | 'show-reload-button'
  | 'none'

export function decideChunkRecovery({
  error,
  alreadyReloaded = false,
}: { error?: unknown; alreadyReloaded?: boolean } = {}): ChunkRecoveryDecision {
  if (!isChunkLoadError(error)) return 'none'
  return alreadyReloaded ? 'show-reload-button' : 'reload-once'
}

// Traduz um erro de leitura de arquivo para uma mensagem em pt-BR.
// As mensagens que o próprio app cria já estão em português e passam
// direto; texto técnico do navegador (inglês, URL, nome de exceção)
// vira a mensagem de reserva de quem chamou.
export function friendlyFileErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (isChunkLoadError(error)) return createChunkLoadError(error).message

  const message = error instanceof Error ? error.message.trim() : ''
  if (!message) return fallback
  if (TECHNICAL_MESSAGE_PATTERNS.some((pattern) => pattern.test(message))) {
    return fallback
  }
  return message
}

function defaultStorage(): SessionFlagStorage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null
  }
}

// Flags de sessão (sobrevivem ao reload, somem ao fechar a aba). O
// armazenamento é injetável para os testes; falhas de acesso (modo
// privado, cota) são ignoradas — sem flag, a decisão cai para mostrar o
// botão em vez de recarregar em loop apenas se a leitura da flag
// funcionar; por isso quem chama só recarrega se conseguiu gravar.
export function readSessionFlag(
  key: string,
  storage: SessionFlagStorage | null = defaultStorage(),
): boolean {
  try {
    return storage?.getItem(key) === '1'
  } catch {
    return false
  }
}

export function writeSessionFlag(
  key: string,
  storage: SessionFlagStorage | null = defaultStorage(),
): boolean {
  try {
    if (!storage) return false
    storage.setItem(key, '1')
    return storage.getItem(key) === '1'
  } catch {
    return false
  }
}

export function clearSessionFlag(
  key: string,
  storage: SessionFlagStorage | null = defaultStorage(),
): void {
  try {
    storage?.removeItem(key)
  } catch {
    // Sem acesso ao armazenamento não há o que limpar.
  }
}
