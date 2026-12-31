// Testes das correções da auditoria de 31/12/2026: a fronteira de
// erro precisa estar montada, o dependabot precisa existir e
// nenhum texto volta a ficar em 11px. (O workflow de CI vai no
// corpo do PR: a integração do GitHub não tem permissão de
// workflows para criá-lo.)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const ler = (caminho) =>
  readFileSync(new URL(caminho, import.meta.url), 'utf8')

test('dependabot acompanha npm e actions', () => {
  const dependabot = ler('../.github/dependabot.yml')
  assert.ok(dependabot.includes('package-ecosystem: npm'))
  assert.ok(dependabot.includes('package-ecosystem: github-actions'))
})

test('fronteira de erro montada na rota do app', () => {
  const fronteira = ler('./ErrorBoundary.tsx')
  assert.ok(fronteira.includes('getDerivedStateFromError'))
  const pagina = ler('../app/app/page.tsx')
  assert.ok(pagina.includes('<ErrorBoundary>'))
  assert.ok(ler('../app/global-error.tsx').includes('role="alert"'))
})

test('nenhum texto em 11px no CSS', () => {
  for (const css of ['./App.css', './index.css', '../app/site.css']) {
    assert.ok(!ler(css).includes('font-size: 11px'), `${css} voltou a 11px`)
  }
})
