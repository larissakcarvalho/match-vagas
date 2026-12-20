// Copia o worker do pdf.js de node_modules para public/, de onde ele
// é servido como arquivo estático em /pdf.worker.min.mjs.
//
// Por quê: o pdf.js exige GlobalWorkerOptions.workerSrc como string
// com a URL do worker. O import com "?url" é sintaxe do Vite; no
// build do Next ele não devolve uma string e o pdf.js lança
// "Invalid `workerSrc` type." ao ler o PDF do currículo. Copiar no
// predev/prebuild garante que o worker servido é sempre o da mesma
// versão do pdfjs-dist instalada, sem commitar o arquivo gerado.
import { copyFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(
  root,
  'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
)
const target = join(root, 'public/pdf.worker.min.mjs')

await mkdir(dirname(target), { recursive: true })
await copyFile(source, target)
console.log('Worker do pdf.js copiado para public/pdf.worker.min.mjs')
