// IA gratuita rodando no navegador da pessoa (sem servidor, sem chave).
//
// Modelo: Qwen2.5-0.5B-Instruct (Alibaba/Qwen, Apache-2.0), versão ONNX
// q4f16 da onnx-community, executado com Transformers.js sobre WebGPU.
// Por que ele: é pequeno o bastante para celular (~460 MB de download
// único, depois fica em cache no navegador), segue instruções e escreve
// em português razoável para textos curtos — melhor que SmolLM2-360M em
// pt-BR e bem mais leve que Llama-3.2-1B (~700 MB+) ou Qwen2.5-1.5B
// (~870 MB+). WebLLM exigiria WebGPU do mesmo jeito e o download do
// mesmo modelo é maior no formato MLC.
//
// Este módulo é só lógica pura (prompts, parsing, suporte, catálogo de
// cursos) para ser testável sem GPU. Quem carrega o modelo de verdade é
// localAiEngine.ts, importado sob demanda — quem nunca clicar em "usar
// IA" não baixa nem a biblioteca nem o modelo.
//
// Honestidade: modelo de 0.5B erra. Por isso os prompts mandam usar só
// os dados fornecidos, a extração do currículo é conferida contra o
// texto original, cursos vêm de um catálogo curado (a IA não inventa
// curso nem preço) e tudo passa pela revisão da pessoa antes de salvar
// ou aplicar.

import { explainMatch } from './matchExplanation.ts'
import { getSkillLabel, normalizeSkillName, normalizeText } from './skills.ts'
import type { Job, MatchResult, Profile } from './types.ts'

export const LOCAL_AI_MODEL_ID = 'onnx-community/Qwen2.5-0.5B-Instruct'
// Revisão (commit) fixada do repositório do modelo no Hugging Face:
// sem isso, se o repositório mudar, o app baixa outra coisa sem deploy
// novo. Atualizar é trocar este hash de propósito, conferindo o modelo.
export const LOCAL_AI_MODEL_REVISION =
  '22942cb7d7ba4cc81bb4673549ca4d4614469b5e'
export const LOCAL_AI_MODEL_NAME = 'Qwen2.5-0.5B-Instruct'
export const LOCAL_AI_DOWNLOAD_MB = 460

export interface LocalAiSupport {
  supported: boolean
  reason: string
}

// Detecta WebGPU de verdade (adaptador), não só a existência da API:
// navegador pode expor navigator.gpu e mesmo assim não entregar GPU.
export async function detectLocalAiSupport(
  nav: { gpu?: { requestAdapter?: () => Promise<unknown> } } | undefined =
    typeof navigator !== 'undefined'
      ? (navigator as { gpu?: { requestAdapter?: () => Promise<unknown> } })
      : undefined,
): Promise<LocalAiSupport> {
  if (!nav?.gpu?.requestAdapter) {
    return {
      supported: false,
      reason:
        'Este navegador não oferece WebGPU, que é o que a IA local usa para rodar no seu aparelho. Tente um Chrome ou Edge atualizados. Sem problema: a carta sem IA, o preenchimento manual do perfil e a busca continuam funcionando normalmente.',
    }
  }
  try {
    const adapter = await nav.gpu.requestAdapter()
    if (!adapter) {
      return {
        supported: false,
        reason:
          'Seu aparelho não liberou a GPU para o navegador (WebGPU sem adaptador). A IA local fica indisponível aqui, mas a carta sem IA, o perfil manual e a busca seguem normais.',
      }
    }
  } catch {
    return {
      supported: false,
      reason:
        'Não foi possível acessar a GPU do aparelho (WebGPU). A IA local fica indisponível aqui, mas o restante do Match Vagas segue normal.',
    }
  }
  return { supported: true, reason: '' }
}

// Progresso do download vem por arquivo; a interface mostra um número
// só. Agregamos bytes carregados/total dos arquivos conhecidos.
export interface DownloadProgressItem {
  file?: string
  loaded?: number
  total?: number
  status?: string
}

export function aggregateDownloadProgress(
  items: DownloadProgressItem[],
): number {
  let loaded = 0
  let total = 0
  for (const item of items) {
    if (typeof item.loaded === 'number' && typeof item.total === 'number' && item.total > 0) {
      loaded += Math.min(item.loaded, item.total)
      total += item.total
    }
  }
  if (total === 0) return 0
  return Math.min(100, Math.round((loaded / total) * 100))
}

function clip(text: string, max: number): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  return clean.length <= max ? clean : `${clean.slice(0, max)}…`
}

export interface AiMessage {
  role: 'system' | 'user'
  content: string
}

const SYSTEM_PT_BR =
  'Você é um assistente de carreira que responde sempre em português brasileiro, de forma direta e honesta. Use SOMENTE os dados fornecidos na conversa. Nunca invente experiência, empresa, curso, certificado, salário ou habilidade que não esteja nos dados. Se algo não estiver nos dados, diga que não consta.'

export function buildCoverLetterPrompt({
  profile,
  job,
  match,
  resumeText,
}: {
  profile: Profile
  job: Pick<Job, 'title' | 'company' | 'searchText' | 'tags'>
  match?: MatchResult | null
  resumeText?: string
}): AiMessage[] {
  const explanation = match ? explainMatch(match) : null
  const lines = [
    `Vaga: ${job.title}${job.company ? ` na empresa ${job.company}` : ''}`,
    job.tags?.length ? `Tags da vaga: ${job.tags.slice(0, 10).join(', ')}` : '',
    job.searchText ? `Descrição da vaga: ${clip(job.searchText, 1800)}` : '',
    `Habilidades do meu perfil: ${profile.skills.map(getSkillLabel).join(', ') || 'não informadas'}`,
    profile.desiredRoles.length
      ? `Cargos desejados: ${profile.desiredRoles.join(', ')}`
      : '',
    explanation
      ? `Compatibilidade calculada: ${explanation.summary} Pontos fortes: ${explanation.positives.join('; ') || 'nenhum'}. Lacunas: ${explanation.gaps.join('; ') || 'nenhuma'}.`
      : '',
    resumeText ? `Trecho do meu currículo: ${clip(resumeText, 1800)}` : '',
    '',
    'Escreva uma carta de apresentação curta (3 a 4 parágrafos) para esta vaga, em primeira pessoa, citando apenas habilidades e experiências que constam nos dados acima. Não mencione lacunas como defeito; se citar algo que ainda estou aprendendo, seja breve e honesto. Termine com "Atenciosamente," e deixe "[seu nome]" na linha seguinte. Responda só com o texto da carta.',
  ].filter(Boolean)
  return [
    { role: 'system', content: SYSTEM_PT_BR },
    { role: 'user', content: lines.join('\n') },
  ]
}

export function buildJobAnalysisPrompt({
  profile,
  job,
  match,
}: {
  profile: Profile
  job: Pick<Job, 'title' | 'company' | 'searchText' | 'tags' | 'location' | 'jobType'>
  match?: MatchResult | null
}): AiMessage[] {
  const explanation = match ? explainMatch(match) : null
  const lines = [
    `Vaga: ${job.title}${job.company ? ` na empresa ${job.company}` : ''}`,
    job.location ? `Local/modelo: ${job.location}` : '',
    job.jobType ? `Tipo: ${job.jobType}` : '',
    job.tags?.length ? `Tags: ${job.tags.slice(0, 12).join(', ')}` : '',
    job.searchText ? `Descrição: ${clip(job.searchText, 2400)}` : 'Descrição não informada pela fonte.',
    `Meu perfil: habilidades ${profile.skills.map(getSkillLabel).join(', ') || 'não informadas'}; cargos desejados ${profile.desiredRoles.join(', ') || 'não informados'}.`,
    explanation
      ? `Compatibilidade calculada pelo app: ${explanation.summary} Pontos fortes: ${explanation.positives.join('; ') || 'nenhum'}. Lacunas: ${explanation.gaps.join('; ') || 'nenhuma'}.`
      : '',
    '',
    'Analise esta vaga para mim em português, nestas seções curtas:',
    '1) O que a vaga pede (resumo dos requisitos que constam na descrição);',
    '2) Onde eu já combino (só com base no meu perfil acima);',
    '3) Lacunas e o que estudar primeiro para esta vaga;',
    '4) Vale a pena me candidatar? Responda com honestidade em 1 ou 2 frases.',
    'Não invente requisito, salário ou benefício que não conste na descrição.',
  ].filter(Boolean)
  return [
    { role: 'system', content: SYSTEM_PT_BR },
    { role: 'user', content: lines.join('\n') },
  ]
}

export function buildResumeExtractionPrompt(resumeText: string): AiMessage[] {
  return [
    {
      role: 'system',
      content:
        SYSTEM_PT_BR +
        ' Sua tarefa é extrair dados estruturados de um currículo e responder SOMENTE com JSON válido, sem texto fora do JSON.',
    },
    {
      role: 'user',
      content: [
        'Extraia do currículo abaixo apenas o que estiver escrito nele.',
        'Responda só com JSON neste formato:',
        '{"skills":["habilidade"],"desiredRoles":["cargo"],"experiences":["cargo na empresa (período)"],"education":["formação"],"languages":["idioma - nível"],"uncertain":["campo que ficou incerto"]}',
        'Regras: skills só com tecnologias/competências citadas; desiredRoles só se houver objetivo/cargo citado, senão lista vazia; não complete lacunas; o que estiver ambíguo vai para "uncertain".',
        '',
        `Currículo: ${clip(resumeText, 6000)}`,
      ].join('\n'),
    },
  ]
}

export interface ExtractedResumeProfile {
  skills: string[]
  skillIds: string[]
  desiredRoles: string[]
  experiences: string[]
  education: string[]
  languages: string[]
  uncertain: string[]
}

function stringList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const clean = item.replace(/\s+/g, ' ').trim().slice(0, 160)
    const key = normalizeText(clean)
    if (!clean || seen.has(key)) continue
    seen.add(key)
    out.push(clean)
    if (out.length >= limit) break
  }
  return out
}

// O modelo pequeno às vezes cerca o JSON com texto ou markdown; pegamos
// o primeiro objeto {...} e validamos campo a campo. Skill extraída só
// entra se aparecer no texto do currículo (conferência anti-invenção);
// as demais viram item incerto para a pessoa conferir.
export function parseExtractedResumeProfile(
  rawText: string,
  resumeText: string,
): ExtractedResumeProfile | null {
  const start = rawText.indexOf('{')
  const end = rawText.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(rawText.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
  const resumeNormalized = normalizeText(resumeText)
  const uncertain = stringList(parsed.uncertain, 10)
  const skills: string[] = []
  const skillIds: string[] = []
  for (const skill of stringList(parsed.skills, 30)) {
    const id = normalizeSkillName(skill)
    const label = id ? getSkillLabel(id) : skill
    const appears =
      resumeNormalized.includes(normalizeText(skill)) ||
      resumeNormalized.includes(normalizeText(label))
    if (!appears) {
      uncertain.push(`Habilidade "${skill}" não localizada no texto do currículo — conferir`)
      continue
    }
    skills.push(label)
    skillIds.push(id ?? skill)
  }
  return {
    skills,
    skillIds,
    desiredRoles: stringList(parsed.desiredRoles, 5),
    experiences: stringList(parsed.experiences, 10),
    education: stringList(parsed.education, 8),
    languages: stringList(parsed.languages, 6),
    uncertain: [...new Set(uncertain)].slice(0, 12),
  }
}

export function buildSearchSuggestionsPrompt(
  extracted: ExtractedResumeProfile,
  profile: Profile,
): AiMessage[] {
  return [
    {
      role: 'system',
      content:
        SYSTEM_PT_BR +
        ' Responda SOMENTE com JSON válido, sem texto fora do JSON.',
    },
    {
      role: 'user',
      content: [
        'A partir deste perfil, sugira buscas de vagas realistas para o nível da pessoa.',
        `Habilidades: ${[...extracted.skills, ...profile.skills.map(getSkillLabel)].join(', ') || 'não informadas'}`,
        `Cargos desejados/objetivo: ${[...extracted.desiredRoles, ...profile.desiredRoles].join(', ') || 'não informados'}`,
        extracted.experiences.length
          ? `Experiências: ${extracted.experiences.join('; ')}`
          : '',
        'Responda só com JSON neste formato:',
        '{"suggestions":[{"query":"termo de busca","role":"cargo-alvo","modality":"remote|hybrid|onsite|all","reason":"por que combina, em 1 frase"}]}',
        'No máximo 4 sugestões, termos curtos como recrutadores anunciam (ex.: "desenvolvedor react junior"). Não sugira cargo sênior se o perfil é iniciante.',
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ]
}

export interface SearchSuggestion {
  query: string
  role: string
  modality: 'remote' | 'hybrid' | 'onsite' | 'all'
  reason: string
}

export function parseSearchSuggestions(rawText: string): SearchSuggestion[] {
  const start = rawText.indexOf('{')
  const end = rawText.lastIndexOf('}')
  if (start < 0 || end <= start) return []
  let parsed: { suggestions?: unknown }
  try {
    parsed = JSON.parse(rawText.slice(start, end + 1)) as { suggestions?: unknown }
  } catch {
    return []
  }
  if (!Array.isArray(parsed.suggestions)) return []
  const modalities = ['remote', 'hybrid', 'onsite', 'all'] as const
  const out: SearchSuggestion[] = []
  for (const item of parsed.suggestions) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const query =
      typeof record.query === 'string'
        ? record.query.replace(/\s+/g, ' ').trim().slice(0, 80)
        : ''
    if (!query) continue
    out.push({
      query,
      role:
        typeof record.role === 'string'
          ? record.role.replace(/\s+/g, ' ').trim().slice(0, 80)
          : query,
      modality: modalities.includes(record.modality as never)
        ? (record.modality as SearchSuggestion['modality'])
        : 'all',
      reason:
        typeof record.reason === 'string'
          ? record.reason.replace(/\s+/g, ' ').trim().slice(0, 220)
          : 'Combina com as habilidades do seu perfil.',
    })
    if (out.length >= 4) break
  }
  return out
}

// --- Cursos gratuitos por lacuna ---------------------------------------
// Catálogo curado e conferido manualmente: a IA NÃO inventa curso,
// preço nem certificado. Ela pode explicar por que a lacuna importa,
// mas a recomendação em si sai daqui, com gratuidade marcada como
// "confirmado" só onde a oferta gratuita é pública e estável; nos
// demais, "verificar" — a pessoa confere na página oficial.

export interface CourseRecommendation {
  skillId: string
  skillLabel: string
  course: string
  provider: string
  hours: string
  free: 'confirmado' | 'verificar'
  url: string
  why: string
}

interface CatalogEntry {
  skills: string[]
  course: string
  provider: string
  hours: string
  free: 'confirmado' | 'verificar'
  url: string
}

const COURSE_CATALOG: CatalogEntry[] = [
  { skills: ['aws'], course: 'AWS Cloud Practitioner Essentials (português)', provider: 'AWS Skill Builder', hours: '12h45', free: 'confirmado', url: 'https://skillbuilder.aws/' },
  { skills: ['mongodb'], course: 'MongoDB Node.js Developer Path', provider: 'MongoDB University', hours: '~13h', free: 'confirmado', url: 'https://learn.mongodb.com/learning-paths/mongodb-nodejs-developer-path' },
  { skills: ['sql', 'mysql', 'postgresql', 'data-modeling'], course: 'SQL and Relational Databases 101', provider: 'IBM Cognitive Class', hours: '3h', free: 'confirmado', url: 'https://cognitiveclass.ai/courses/learn-sql-relational-databases' },
  { skills: ['sql', 'postgresql'], course: 'Relational Databases', provider: 'freeCodeCamp', hours: '~15h', free: 'confirmado', url: 'https://www.freecodecamp.org/learn/relational-database/' },
  { skills: ['react-native'], course: 'React Native: Criação de Aplicativos Móveis Modernos', provider: 'IFRS (Moodle)', hours: '40h', free: 'confirmado', url: 'https://moodle.ifrs.edu.br/' },
  { skills: ['typescript'], course: 'TypeScript Handbook + prática no próprio projeto', provider: 'TypeScript (Microsoft)', hours: '~8h', free: 'confirmado', url: 'https://www.typescriptlang.org/docs/handbook/intro.html' },
  { skills: ['javascript', 'html', 'css'], course: 'JavaScript Algorithms and Data Structures', provider: 'freeCodeCamp', hours: '~15h', free: 'confirmado', url: 'https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures-v8/' },
  { skills: ['react', 'nextjs'], course: 'React Foundations / Next.js Learn', provider: 'Vercel (Next.js Learn)', hours: '~6h', free: 'confirmado', url: 'https://nextjs.org/learn' },
  { skills: ['nodejs', 'express', 'rest-api'], course: 'Back End Development and APIs', provider: 'freeCodeCamp', hours: '~10h', free: 'confirmado', url: 'https://www.freecodecamp.org/learn/back-end-development-and-apis/' },
  { skills: ['python'], course: 'Scientific Computing with Python', provider: 'freeCodeCamp', hours: '~15h', free: 'confirmado', url: 'https://www.freecodecamp.org/learn/scientific-computing-with-python/' },
  { skills: ['docker', 'kubernetes', 'cicd'], course: 'Introdução a contêineres e CI/CD', provider: 'IFMG / +IFMG', hours: 'verificar carga', free: 'verificar', url: 'https://mais.ifmg.edu.br/' },
  { skills: ['azure'], course: 'Fundamentos do Microsoft Azure (AZ-900)', provider: 'Microsoft Learn', hours: '~10h', free: 'confirmado', url: 'https://learn.microsoft.com/pt-br/training/paths/azure-fundamentals/' },
  { skills: ['gcp'], course: 'Google Cloud Skills Boost — trilhas introdutórias', provider: 'Google Cloud', hours: 'verificar carga', free: 'verificar', url: 'https://www.cloudskillsboost.google/' },
  { skills: ['git', 'github'], course: 'Git e GitHub para iniciantes', provider: 'Fundação Bradesco (Escola Virtual)', hours: 'verificar carga', free: 'verificar', url: 'https://www.ev.org.br/' },
  { skills: ['agile', 'jira'], course: 'SCRUM: Gerenciando Projetos de Software com Agilidade', provider: 'IFRS (Moodle)', hours: '40h', free: 'confirmado', url: 'https://moodle.ifrs.edu.br/' },
  { skills: ['customer-support', 'technical-support', 'help-desk', 'crm', 'zendesk'], course: 'Comunicação e Atendimento ao Cliente', provider: 'IFRS (Moodle)', hours: '20h', free: 'confirmado', url: 'https://moodle.ifrs.edu.br/' },
  { skills: ['automated-tests', 'jest', 'cypress', 'playwright'], course: 'Quality Assurance', provider: 'freeCodeCamp', hours: '~10h', free: 'confirmado', url: 'https://www.freecodecamp.org/learn/quality-assurance/' },
]

// Recomendações por lacuna: gratuitos confirmados primeiro; lacuna sem
// curso no catálogo não gera recomendação inventada.
export function recommendCoursesForGaps(
  gaps: { skillId: string; label?: string; jobCount?: number }[],
): CourseRecommendation[] {
  const recommendations: CourseRecommendation[] = []
  const usedCourses = new Set<string>()
  for (const gap of gaps) {
    const entry = COURSE_CATALOG.find((item) => item.skills.includes(gap.skillId))
    if (!entry || usedCourses.has(entry.course)) continue
    usedCourses.add(entry.course)
    const label = gap.label ?? getSkillLabel(gap.skillId)
    recommendations.push({
      skillId: gap.skillId,
      skillLabel: label,
      course: entry.course,
      provider: entry.provider,
      hours: entry.hours,
      free: entry.free,
      url: entry.url,
      why: gap.jobCount
        ? `${label} falta em ${gap.jobCount} ${gap.jobCount === 1 ? 'vaga analisada' : 'vagas analisadas'}; este curso ataca exatamente essa lacuna.`
        : `Este curso ataca a lacuna de ${label} detectada para o seu perfil.`,
    })
  }
  return recommendations.sort((a, b) =>
    a.free === b.free ? 0 : a.free === 'confirmado' ? -1 : 1,
  )
}

export const COURSE_PLAN_STORAGE_KEY = 'match-vagas.course-plan.v1'

export function parseCoursePlan(value: unknown): CourseRecommendation[] {
  try {
    const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is CourseRecommendation =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CourseRecommendation).course === 'string' &&
        typeof (item as CourseRecommendation).url === 'string' &&
        (item as CourseRecommendation).url.startsWith('https://'),
    )
  } catch {
    return []
  }
}

export function addCourseToPlan(
  plan: CourseRecommendation[],
  course: CourseRecommendation,
): CourseRecommendation[] {
  if (plan.some((item) => item.course === course.course)) return plan
  return [...plan, course]
}

// Limpa a saída do modelo: remove cercas de markdown e espaços extras,
// sem reescrever o conteúdo.
export function cleanAiOutput(text: string): string {
  return text
    .replace(/^```(?:markdown|text)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
}
