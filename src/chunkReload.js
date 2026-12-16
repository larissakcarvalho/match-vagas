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

export const CHUNK_LOAD_ERROR_CODE = 'chunk-load-failed'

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
]

function errorChain(error) {
  const chain = []
  let current = error
  while (current && chain.length < 5) {
    chain.push(current)
    current = current.cause
  }
  return chain
}

export function isChunkLoadError(error) {
  return errorChain(error).some((item) => {
    if (item?.code === CHUNK_LOAD_ERROR_CODE) return true
    if (item?.name === 'ChunkLoadError') return true
    const message = typeof item?.message === 'string' ? item.message : ''
    return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message))
  })
}

// Erro amigável para quando um módulo sob demanda não carrega. Quem
// captura decide recarregar ou mostrar o botão; a mensagem já está em
// pt-BR e deixa claro que o currículo anexado não se perdeu.
export function createChunkLoadError(cause) {
  const error = new Error(
    'O app foi atualizado enquanto esta página estava aberta, então não ' +
      'consegui carregar o leitor do currículo. Seu currículo foi ' +
      'anexado e está guardado neste navegador — recarregue a página ' +
      'para eu terminar a leitura das habilidades.',
    { cause },
  )
  error.code = CHUNK_LOAD_ERROR_CODE
  return error
}

// Decide o que fazer diante de um erro de leitura de arquivo:
// - 'reload-once': erro de chunk e ainda não recarregamos nesta sessão;
// - 'show-reload-button': erro de chunk, mas já recarregamos uma vez
//   (recarregar de novo sozinho poderia virar loop);
// - 'none': outro erro, tratado com a mensagem amigável normal.
export function decideChunkRecovery({ error, alreadyReloaded = false } = {}) {
  if (!isChunkLoadError(error)) return 'none'
  return alreadyReloaded ? 'show-reload-button' : 'reload-once'
}

// Traduz um erro de leitura de arquivo para uma mensagem em pt-BR.
// As mensagens que o próprio app cria já estão em português e passam
// direto; texto técnico do navegador (inglês, URL, nome de exceção)
// vira a mensagem de reserva de quem chamou.
export function friendlyFileErrorMessage(error, fallback) {
  if (isChunkLoadError(error)) return createChunkLoadError(error).message

  const message = error instanceof Error ? error.message.trim() : ''
  if (!message) return fallback
  if (TECHNICAL_MESSAGE_PATTERNS.some((pattern) => pattern.test(message))) {
    return fallback
  }
  return message
}

function defaultStorage() {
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
export function readSessionFlag(key, storage = defaultStorage()) {
  try {
    return storage?.getItem(key) === '1'
  } catch {
    return false
  }
}

export function writeSessionFlag(key, storage = defaultStorage()) {
  try {
    if (!storage) return false
    storage.setItem(key, '1')
    return storage.getItem(key) === '1'
  } catch {
    return false
  }
}

export function clearSessionFlag(key, storage = defaultStorage()) {
  try {
    storage?.removeItem(key)
  } catch {
    // Sem acesso ao armazenamento não há o que limpar.
  }
}
