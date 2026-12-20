// Extração de texto do PDF do currículo com pdf.js, tudo no navegador.
// A biblioteca é carregada sob demanda (import dinâmico) para não pesar
// a abertura do app nem quebrar os testes em Node, que não importam
// este módulo. O build "legacy" é usado por compatibilidade com
// navegadores mais antigos (o build moderno exige recursos JS recentes).

import { createChunkLoadError } from './chunkReload.ts'

type PdfjsModule = typeof import('pdfjs-dist/legacy/build/pdf.mjs')

// URL pública do worker do pdf.js. O arquivo é copiado de
// node_modules para public/ no predev/prebuild
// (scripts/copy-pdf-worker.mjs), então é sempre da mesma versão da
// biblioteca. Precisa ser string: o import com "?url" é sintaxe do
// Vite e, no build do Next, não devolve uma string — o pdf.js então
// lança "Invalid `workerSrc` type." e a leitura do currículo falha.
export const PDF_WORKER_SRC = '/pdf.worker.min.mjs'

let pdfjsPromise: Promise<PdfjsModule> | null = null

async function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      let pdfjs: PdfjsModule
      try {
        pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
        pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC
      } catch (error) {
        // Chunk do pdf.js sumiu (deploy novo com a página antiga
        // aberta) ou a rede falhou: limpa a promessa para uma próxima
        // tentativa e sinaliza para quem chama recarregar a página,
        // sem mostrar o erro cru do navegador.
        pdfjsPromise = null
        throw createChunkLoadError(error)
      }
      return pdfjs
    })()
  }

  return pdfjsPromise
}

// Recebe um ArrayBuffer com o conteúdo do PDF e devolve o texto de
// todas as páginas. PDFs escaneados (só imagem) devolvem texto vazio;
// quem chama decide a mensagem para a pessoa.
export async function extractPdfText(data: ArrayBuffer): Promise<string> {
  const pdfjs = await loadPdfjs()

  // Cópia dos bytes: o pdf.js assume o buffer e o invalida no caminho.
  const loadingTask = pdfjs.getDocument({ data: data.slice(0) })

  let document: Awaited<typeof loadingTask.promise>
  try {
    document = await loadingTask.promise
  } catch (error) {
    if ((error as { name?: unknown })?.name === 'PasswordException') {
      throw new Error(
        'Este PDF está protegido por senha. Remova a senha ou cole o texto do currículo abaixo.',
        { cause: error },
      )
    }
    throw new Error(
      'Não foi possível ler este PDF. Confira se o arquivo abre normalmente ou cole o texto do currículo abaixo.',
      { cause: error },
    )
  }

  try {
    const pages: string[] = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      const pageText = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
      pages.push(pageText)
    }

    return pages.join('\n').trim()
  } finally {
    await loadingTask.destroy()
  }
}
