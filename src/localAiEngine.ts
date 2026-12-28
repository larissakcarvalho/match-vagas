// Motor da IA local: carrega o Qwen2.5-0.5B-Instruct (ONNX q4f16) com
// Transformers.js sobre WebGPU, sob demanda e uma única vez por sessão.
//
// Este arquivo só é importado dinamicamente quando a pessoa clica em
// usar a IA — quem nunca clicar não baixa a biblioteca (~MBs) nem o
// modelo (~460 MB). Depois do primeiro download, o navegador guarda o
// modelo em cache e as próximas vezes abrem sem baixar de novo.
//
// Privacidade: a geração roda no aparelho; currículo, perfil e vaga
// nunca saem daqui. A única rede é o download do modelo no Hugging
// Face na primeira vez.

import {
  LOCAL_AI_MODEL_ID,
  LOCAL_AI_MODEL_REVISION,
  aggregateDownloadProgress,
  type AiMessage,
  type DownloadProgressItem,
} from './localAi.ts'

export type LocalAiPhase = 'idle' | 'downloading' | 'ready' | 'generating' | 'error'

export interface LocalAiProgress {
  phase: LocalAiPhase
  percent: number
  message: string
}

// Tipos mínimos do que usamos do Transformers.js, para não acoplar a
// interface ao pacote inteiro.
interface TextGenerator {
  (
    messages: AiMessage[],
    options: Record<string, unknown>,
  ): Promise<Array<{ generated_text: unknown }>>
  tokenizer: unknown
}

let generatorPromise: Promise<TextGenerator> | null = null
let stoppingCriteria: { interrupt: () => void; reset: () => void } | null = null

export function cancelLocalAiGeneration(): void {
  stoppingCriteria?.interrupt()
}

export async function loadLocalAi(
  onProgress: (progress: LocalAiProgress) => void,
): Promise<TextGenerator> {
  if (!generatorPromise) {
    generatorPromise = (async () => {
      const transformers = await import('@huggingface/transformers')
      const files = new Map<string, DownloadProgressItem>()
      onProgress({
        phase: 'downloading',
        percent: 0,
        message: 'Baixando o modelo de IA (só na primeira vez)…',
      })
      const generator = await transformers.pipeline(
        'text-generation',
        LOCAL_AI_MODEL_ID,
        {
          // Revisão fixada: download reproduzível do mesmo modelo.
          revision: LOCAL_AI_MODEL_REVISION,
          device: 'webgpu',
          dtype: 'q4f16',
          progress_callback: (item: DownloadProgressItem & { status?: string }) => {
            if (item.file) files.set(item.file, item)
            const percent = aggregateDownloadProgress([...files.values()])
            onProgress({
              phase: 'downloading',
              percent,
              message:
                percent >= 100
                  ? 'Modelo baixado, preparando a IA…'
                  : `Baixando o modelo de IA (só na primeira vez): ${percent}%`,
            })
          },
        },
      )
      onProgress({ phase: 'ready', percent: 100, message: 'IA pronta neste aparelho.' })
      return generator as unknown as TextGenerator
    })().catch((error: unknown) => {
      // Falha de download/GPU não pode travar o app: limpa a promessa
      // para permitir nova tentativa e devolve o erro para a interface
      // mostrar o fallback sem IA.
      generatorPromise = null
      throw error
    })
  }
  return generatorPromise
}

export async function generateWithLocalAi(
  messages: AiMessage[],
  {
    onProgress,
    onToken,
    maxNewTokens = 420,
  }: {
    onProgress: (progress: LocalAiProgress) => void
    onToken: (partialText: string) => void
    maxNewTokens?: number
  },
): Promise<string> {
  const generator = await loadLocalAi(onProgress)
  const transformers = await import('@huggingface/transformers')
  stoppingCriteria = new transformers.InterruptableStoppingCriteria()
  let partial = ''
  const streamer = new transformers.TextStreamer(
    generator.tokenizer as never,
    {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (chunk: string) => {
        partial += chunk
        onToken(partial)
      },
    },
  )
  onProgress({ phase: 'generating', percent: 100, message: 'Gerando no seu aparelho…' })
  try {
    const output = await generator(messages, {
      max_new_tokens: maxNewTokens,
      do_sample: true,
      temperature: 0.6,
      top_p: 0.9,
      streamer,
      stopping_criteria: stoppingCriteria,
    })
    const generated = output?.[0]?.generated_text
    const finalText =
      Array.isArray(generated) &&
      generated.length > 0 &&
      typeof generated[generated.length - 1]?.content === 'string'
        ? (generated[generated.length - 1].content as string)
        : partial
    onProgress({ phase: 'ready', percent: 100, message: 'IA pronta neste aparelho.' })
    return finalText
  } finally {
    stoppingCriteria?.reset()
    stoppingCriteria = null
  }
}
