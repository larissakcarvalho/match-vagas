// Route handler de GET /api/sources no Next.js. A lógica continua em
// src/server/sources.ts (allowlist de fontes sem CORS, mesmo contrato e
// mesmos códigos de erro); aqui só adaptamos a requisição/resposta do
// Next para o handler.
//
// force-dynamic: feed de vagas nunca é pré-renderizado nem fica em
// cache — cada chamada busca a fonte na hora, como a função serverless
// fazia. Isso também garante que o build não chama fonte nenhuma.
import { handleSourcesRequest } from '../../../src/server/sources.ts'
import { runServerHandler } from '../../../src/server/nextRoute.ts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function handle(request: Request): Promise<Response> {
  return runServerHandler(handleSourcesRequest, request)
}

// Todos os métodos passam pelo handler para o 405 sair com o mesmo
// corpo e cabeçalho Allow de antes, em vez do padrão do framework.
export const GET = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
export const DELETE = handle
