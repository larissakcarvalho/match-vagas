// Route handler de GET /api/adzuna no Next.js. A lógica continua em
// src/server/adzuna.ts (mesmo contrato, mesmos códigos de erro e as
// credenciais só no servidor, via variáveis de ambiente da Vercel);
// aqui só adaptamos a requisição/resposta do Next para o handler.
//
// force-dynamic: resultado de busca nunca é pré-renderizado nem fica em
// cache — cada chamada consulta a Adzuna na hora, como a função
// serverless fazia. Isso também garante que o build não chama a API.
import { handleAdzunaRequest } from '../../../src/server/adzuna.ts'
import { runServerHandler } from '../../../src/server/nextRoute.ts'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function handle(request: Request): Promise<Response> {
  return runServerHandler(handleAdzunaRequest, request)
}

// Todos os métodos passam pelo handler para o 405 sair com o mesmo
// corpo e cabeçalho Allow de antes, em vez do padrão do framework.
export const GET = handle
export const POST = handle
export const PUT = handle
export const PATCH = handle
export const DELETE = handle
