// Proteções compartilhadas das funções serverless de api/ (arquivo com
// "_" na frente não vira rota na Vercel, só é importado pelos handlers).
//
// Por que existe: os endpoints são públicos e cada chamada pode disparar
// consultas externas (24 empresas, cota da Adzuna, scraping de listagem).
// Sem limite, qualquer pessoa repetindo a chamada em loop gasta função
// serverless e cota. As respostas de sucesso ganham cache compartilhado
// (s-maxage) nos handlers — o CDN responde a maioria das repetições sem
// executar a função — e aqui fica a segunda camada: limite por IP em
// memória da instância (melhor esforço; o cache é a barreira principal)
// e teto de tamanho na leitura das respostas externas, para um feed
// inflado/comprometido não estourar a memória da função.

// Requisição/resposta no formato mínimo usado aqui (objetos do Node na
// Vercel). Declarar o mínimo evita depender de @types/node.
export interface RequisicaoMinima {
  headers?: Record<string, string | string[] | undefined>
}

export interface RespostaMinima {
  statusCode: number
  setHeader(name: string, value: string): void
  end(body?: string): void
}

// Resposta externa no mínimo usado: cabeçalhos, corpo em fluxo (fetch
// de verdade) e os leitores text()/json() (mocks de teste e reservas).
export interface RespostaExternaMinima {
  headers?: { get(name: string): string | null }
  body?: { getReader(): unknown } | null
  text?: () => Promise<string>
  json?: () => Promise<unknown>
}

// IP de quem chamou. Na Vercel, x-real-ip é preenchido pela plataforma
// e é a fonte mais confiável; x-forwarded-for pode trazer itens
// forjados no começo da lista, então o último item é o trecho que o
// proxy mais próximo acrescentou. Sem nenhum dos dois (dev/teste),
// todo mundo cai na mesma chave "sem-ip" — o limite continua valendo.
export function ipDaRequisicao(
  headers: RequisicaoMinima['headers'],
): string {
  const real = headers?.['x-real-ip']
  if (typeof real === 'string' && real.trim()) return real.trim()
  const encaminhado = headers?.['x-forwarded-for']
  const texto = Array.isArray(encaminhado)
    ? encaminhado.join(',')
    : encaminhado
  if (typeof texto === 'string' && texto.trim()) {
    const partes = texto.split(',').map((parte) => parte.trim()).filter(Boolean)
    if (partes.length) return partes[partes.length - 1] as string
  }
  return 'sem-ip'
}

// Janelas deslizantes por chave (endpoint + IP), só na memória desta
// instância: cold start zera e instâncias paralelas contam separado.
// É de propósito uma camada simples por cima do cache compartilhado —
// um limite global de verdade pediria KV/Firewall (decisão de custo).
const janelas = new Map<string, number[]>()

export function permitirRequisicao(
  chave: string,
  limite: number,
  janelaMs = 60_000,
  agora = Date.now(),
): { permitido: boolean; tentarEmSegundos: number } {
  const recentes = (janelas.get(chave) ?? []).filter(
    (instante) => agora - instante < janelaMs,
  )
  if (recentes.length >= limite) {
    janelas.set(chave, recentes)
    const maisAntiga = recentes[0] as number
    return {
      permitido: false,
      tentarEmSegundos: Math.max(
        1,
        Math.ceil((maisAntiga + janelaMs - agora) / 1000),
      ),
    }
  }
  recentes.push(agora)
  janelas.set(chave, recentes)
  // Teto de chaves guardadas: sem isso, IPs variados em loop fariam o
  // Map crescer sem limite dentro da instância.
  if (janelas.size > 5000) {
    for (const antiga of janelas.keys()) {
      if (janelas.size <= 5000) break
      if (antiga !== chave) janelas.delete(antiga)
    }
  }
  return { permitido: true, tentarEmSegundos: 0 }
}

// Aplica o limite por IP do endpoint; se estourou, responde 429 com
// Retry-After e devolve false para o handler parar antes de gastar
// consulta externa/cota.
export function dentroDoLimite(
  request: RequisicaoMinima,
  response: RespostaMinima,
  endpoint: string,
  limitePorMinuto: number,
): boolean {
  const resultado = permitirRequisicao(
    `${endpoint}:${ipDaRequisicao(request.headers)}`,
    limitePorMinuto,
  )
  if (resultado.permitido) return true
  response.statusCode = 429
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Retry-After', String(resultado.tentarEmSegundos))
  response.end(
    JSON.stringify({
      error: 'Muitas consultas seguidas. Aguarde um pouco e tente de novo.',
    }),
  )
  return false
}

// Lê o corpo da resposta externa como texto com teto de bytes. Com
// fetch de verdade lê em fluxo e interrompe ao passar do teto (não
// espera baixar tudo para descobrir que era grande demais); o
// content-length declarado também é conferido antes. Sem fluxo
// (mocks de teste), usa text()/json() e confere o tamanho depois.
export async function lerTextoComLimite(
  resposta: RespostaExternaMinima,
  limiteBytes: number,
  formato: 'texto' | 'json' = 'texto',
): Promise<string> {
  const declarado = Number(resposta.headers?.get('content-length') ?? 0)
  if (Number.isFinite(declarado) && declarado > limiteBytes) {
    throw new Error('resposta externa grande demais')
  }

  const leitor = (
    resposta.body as {
      getReader?: () => {
        read(): Promise<{ done: boolean; value?: Uint8Array }>
        cancel(): Promise<void>
      }
    } | null
  )?.getReader?.()
  if (leitor) {
    const partes: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      if (!value) continue
      total += value.byteLength
      if (total > limiteBytes) {
        await leitor.cancel().catch(() => {})
        throw new Error('resposta externa grande demais')
      }
      partes.push(value)
    }
    const bytes = new Uint8Array(total)
    let posicao = 0
    for (const parte of partes) {
      bytes.set(parte, posicao)
      posicao += parte.byteLength
    }
    return new TextDecoder().decode(bytes)
  }

  // Sem fluxo, quem chama diz o formato esperado: um mock pode trazer
  // text() vazio e json() válido (e vice-versa), então não dá para
  // adivinhar pela presença da função.
  const texto =
    formato === 'json' && typeof resposta.json === 'function'
      ? JSON.stringify(await resposta.json())
      : typeof resposta.text === 'function'
        ? await resposta.text()
        : JSON.stringify(await resposta.json?.())
  if (new TextEncoder().encode(texto).byteLength > limiteBytes) {
    throw new Error('resposta externa grande demais')
  }
  return texto
}
