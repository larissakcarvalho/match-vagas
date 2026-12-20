import assert from 'node:assert/strict'
import test from 'node:test'
import { PDF_WORKER_SRC } from './pdfText.ts'

// Regressão do bug reportado em 20/12/2026: ao anexar o PDF do
// currículo aparecia "Invalid `workerSrc` type." porque o import
// com "?url" (sintaxe do Vite) não devolve string no build do Next.
// O worker agora é servido como arquivo público e a URL é string.
test('worker do pdf.js é uma URL pública em string', () => {
  assert.equal(typeof PDF_WORKER_SRC, 'string')
  assert.equal(PDF_WORKER_SRC, '/pdf.worker.min.mjs')
})
