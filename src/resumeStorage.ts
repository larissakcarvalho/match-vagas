import { isValidResumeMeta } from './resume.ts'
import type { ResumeMeta } from './types.ts'

// Guarda o arquivo do currículo no IndexedDB do navegador. O arquivo nunca
// sai do aparelho: nada aqui faz requisição de rede. Este módulo só roda
// no navegador; os testes em Node usam apenas resume.ts.

// A chave mantém o nome antigo do app (Trilha de Vagas) por
// compatibilidade: renomear apagaria os dados já salvos no navegador.
const DATABASE_NAME = 'trilha-de-vagas'
const DATABASE_VERSION = 1
const STORE_NAME = 'resume'
const CURRENT_RESUME_KEY = 'current'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(
        new Error(
          'Este navegador não permite guardar o currículo (IndexedDB indisponível).',
        ),
      )
      return
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)

    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () =>
      reject(
        new Error('Não foi possível abrir o armazenamento do currículo.', {
          cause: request.error,
        }),
      )
  })
}

// Executa uma operação no IndexedDB e resolve só no fim da transação
// (oncomplete), não no sucesso do pedido isolado: é a garantia de que a
// escrita foi confirmada antes de a interface dizer "currículo anexado".
// A conexão é fechada sempre, para não travar uma futura troca de versão do
// banco.
async function runTransaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase()

  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode)
      const store = transaction.objectStore(STORE_NAME)
      const request = operation(store)

      transaction.oncomplete = () => resolve(request?.result)
      transaction.onerror = () =>
        reject(
          new Error('Não foi possível acessar o currículo guardado.', {
            cause: transaction.error,
          }),
        )
      transaction.onabort = () =>
        reject(
          new Error('O acesso ao currículo guardado foi interrompido.', {
            cause: transaction.error,
          }),
        )
    })
  } finally {
    database.close()
  }
}

// Guarda um único currículo (o atual) sob a chave fixa CURRENT_RESUME_KEY:
// anexar outro substitui o anterior, que é o comportamento que a interface
// promete.
export async function saveResumeFile(
  file: Blob,
  meta: ResumeMeta,
): Promise<void> {
  if (!isValidResumeMeta(meta)) {
    throw new Error('Os dados do currículo são inválidos.')
  }

  await runTransaction('readwrite', (store) =>
    store.put({ meta, blob: file }, CURRENT_RESUME_KEY),
  )
}

// Devolve { meta, blob } ou null quando não há currículo anexado (ou o
// registro guardado não é reconhecido — nesse caso ele é ignorado, sem
// bloquear o app).
export interface StoredResumeFile {
  meta: ResumeMeta
  blob: Blob
}

export async function loadResumeFile(): Promise<StoredResumeFile | null> {
  // Registro vindo do IndexedDB: entrada externa, conferida abaixo
  // antes de ser tratada como currículo guardado.
  const record = (await runTransaction('readonly', (store) =>
    store.get(CURRENT_RESUME_KEY),
  )) as Partial<StoredResumeFile> | undefined

  if (!record || !isValidResumeMeta(record.meta) || !record.blob) {
    return null
  }

  return { meta: record.meta as ResumeMeta, blob: record.blob }
}

export async function deleteResumeFile(): Promise<void> {
  await runTransaction('readwrite', (store) =>
    store.delete(CURRENT_RESUME_KEY),
  )
}
