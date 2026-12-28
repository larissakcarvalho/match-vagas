// Testes das proteções compartilhadas das APIs (limite por IP, teto de
// tamanho da resposta externa e cache compartilhado no sucesso).
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ipDaRequisicao,
  lerTextoComLimite,
  permitirRequisicao,
} from '../api/_protecao.ts'
import { handleSourcesRequest } from '../api/sources.ts'

test('ipDaRequisicao prefere x-real-ip e usa o último item do x-forwarded-for', () => {
  assert.equal(
    ipDaRequisicao({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '1.2.3.4' }),
    '203.0.113.7',
  )
  // O começo da lista é o trecho forjável; vale o último, acrescentado
  // pelo proxy mais próximo.
  assert.equal(
    ipDaRequisicao({ 'x-forwarded-for': '1.2.3.4, 203.0.113.9' }),
    '203.0.113.9',
  )
  assert.equal(ipDaRequisicao(undefined), 'sem-ip')
})

test('permitirRequisicao barra acima do limite e libera após a janela', () => {
  const chave = 'teste:ip'
  assert.equal(permitirRequisicao(chave, 2, 60_000, 1_000).permitido, true)
  assert.equal(permitirRequisicao(chave, 2, 60_000, 2_000).permitido, true)
  const barrado = permitirRequisicao(chave, 2, 60_000, 3_000)
  assert.equal(barrado.permitido, false)
  assert.ok(barrado.tentarEmSegundos > 0)
  assert.equal(permitirRequisicao(chave, 2, 60_000, 62_000).permitido, true)
})

test('lerTextoComLimite recusa corpo acima do teto', async () => {
  await assert.rejects(
    lerTextoComLimite({ text: async () => 'x'.repeat(100) }, 10),
    /grande demais/,
  )
  await assert.rejects(
    lerTextoComLimite(
      {
        headers: { get: () => '999999' },
        text: async () => 'ok',
      },
      10,
    ),
    /grande demais/,
  )
  assert.equal(await lerTextoComLimite({ text: async () => 'ok' }, 10), 'ok')
})

test('sucesso da API ganha cache compartilhado e erro continua no-store', async () => {
  const criarResposta = () => ({
    headers: {},
    setHeader(nome, valor) {
      this.headers[nome] = valor
    },
    end(corpo) {
      this.body = corpo
    },
  })

  const sucesso = criarResposta()
  await handleSourcesRequest(
    {
      method: 'GET',
      url: '/api/sources?source=himalayas',
      headers: { 'x-real-ip': '203.0.113.20' },
    },
    sucesso,
    {
      fetcher: async () => ({
        ok: true,
        status: 200,
        json: async () => ({ jobs: [] }),
        text: async () => '{"jobs":[]}',
      }),
    },
  )
  assert.equal(sucesso.statusCode, 200)
  assert.match(sucesso.headers['Cache-Control'], /s-maxage=600/)

  const erro = criarResposta()
  await handleSourcesRequest(
    {
      method: 'GET',
      url: '/api/sources?source=desconhecida',
      headers: { 'x-real-ip': '203.0.113.21' },
    },
    erro,
    { fetcher: async () => ({ ok: true, status: 200 }) },
  )
  assert.equal(erro.statusCode, 400)
  assert.equal(erro.headers['Cache-Control'], 'no-store')
})
