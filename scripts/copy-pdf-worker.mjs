// Copia o worker do pdf.js do pacote instalado para public/, onde ele
// é servido em /pdf.worker.min.mjs e apontado por src/pdfText.ts.
//
// Por quê: no Vite, o worker era importado com ?url e o bundler emitia
// o arquivo com hash. No Next, esse import não emite o asset do worker
// de forma confiável. Copiar a partir do pdfjs-dist instalado garante
// que o worker servido é sempre da mesma versão da biblioteca — sem
// guardar 1,3 MB de arquivo minificado no repositório. Roda no
// predev/prebuild (ver package.json); o arquivo copiado é ignorado
// pelo Git.
import { copyFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(
  root,
  'node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs',
)
const destination = join(root, 'public/pdf.worker.min.mjs')

if (!existsSync(source)) {
  console.error(
    'Worker do pdf.js não encontrado em node_modules. Rode npm install antes.',
  )
  process.exit(1)
}

copyFileSync(source, destination)
console.log('Worker do pdf.js copiado para public/pdf.worker.min.mjs')
