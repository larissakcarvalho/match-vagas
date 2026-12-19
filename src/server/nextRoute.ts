// Adaptador entre os handlers de servidor (src/server/adzuna.ts e
// src/server/sources.ts) e os route handlers do Next.js
// (app/api/*/route.ts).
//
// Os handlers foram escritos contra uma requisição/resposta mínima no
// formato do Node, o que permitiu testá-los sem rede e sem framework.
// Este adaptador só traduz: entrega método e URL da requisição do Next
// ao handler, captura status, cabeçalhos e corpo que ele produz e
// devolve como Response. Nenhuma regra de negócio mora aqui — contrato,
// códigos de erro e cabeçalhos continuam exatamente os dos handlers.
import type { ApiRequest, ApiResponse } from './adzuna.ts'

export type ServerHandler = (
  request: ApiRequest,
  response: ApiResponse,
) => Promise<void>

export async function runServerHandler(
  handler: ServerHandler,
  request: Request,
): Promise<Response> {
  let status = 200
  let body = ''
  const headers = new Headers()

  const response: ApiResponse = {
    get statusCode() {
      return status
    },
    set statusCode(value: number) {
      status = value
    },
    setHeader(name: string, value: string) {
      headers.set(name, value)
    },
    end(chunk?: string) {
      body = chunk ?? ''
    },
  }

  await handler({ method: request.method, url: request.url }, response)

  return new Response(body, { status, headers })
}
