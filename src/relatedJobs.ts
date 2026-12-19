import { SKILLS } from './skills.ts'
import type { MatchResult, Profile, SkillId } from './types.ts'

// Vagas que "também podem interessar": compatibilidade parcial ou relação
// indireta com o perfil, apresentadas como sugestões separadas das vagas
// principais — sem inflar a nota e sem inventar relação onde não há.
//
// Critérios (a nota é a de matchJob, de 0 a 100 ou null sem dados):
// - principal: nota de 40% ou mais (compatibilidade média ou alta);
// - sugestão: nota de 1% a 39% (compatibilidade parcial), OU título que
//   combina com um cargo desejado mesmo sem nota/habilidades em comum, OU
//   nota 0 mas pedindo habilidades da mesma área das do perfil (ex.: perfil
//   com React e vaga pedindo Vue.js, ambas de Frontend);
// - sem relação: todo o resto (nota 0 sem cargo desejado e sem área em
//   comum, ou sem dados e sem cargo desejado). Essas vagas continuam nos
//   resultados principais da busca — a pessoa buscou por elas —, só não
//   são apresentadas como sugestão do perfil.
// Perfil vazio (sem habilidades e sem cargos desejados) não gera sugestão
// nenhuma: não há base para relacionar.

export const MAIN_MATCH_MIN_SCORE = 40

const categoryBySkillId = new Map(
  SKILLS.map((skill) => [skill.id, skill.category]),
)

interface AdjacentSkill {
  id: SkillId
  label: string
  category: string | undefined
}

function adjacentMissingSkills(
  profile: Partial<Profile> | null | undefined,
  match: MatchResult | null | undefined,
): AdjacentSkill[] {
  const profileCategories = new Set(
    (profile?.skills ?? [])
      .map((skillId) => categoryBySkillId.get(skillId))
      .filter((category): category is string => Boolean(category)),
  )
  if (profileCategories.size === 0) return []

  return (match?.missingIds ?? [])
    .filter((skillId) => {
      const category = categoryBySkillId.get(skillId)
      return category !== undefined && profileCategories.has(category)
    })
    .map((skillId) => ({
      id: skillId,
      label:
        match?.missing[match.missingIds.indexOf(skillId)] ?? skillId,
      category: categoryBySkillId.get(skillId),
    }))
}

// Classifica uma vaga já comparada com o perfil (resultado de matchJob) em
// 'main' (principal), 'suggestion' (também pode interessar) ou 'unrelated'
// (sem relação com o perfil), com os motivos da sugestão em pt-BR.
export type JobMatchGroup = 'main' | 'suggestion' | 'unrelated'

export interface ClassifiedJobMatch {
  group: JobMatchGroup
  reasons: string[]
}

export function classifyJobMatch(
  profile: Partial<Profile> | null | undefined,
  match: MatchResult | null | undefined,
): ClassifiedJobMatch {
  const hasProfile =
    (profile?.skills?.length ?? 0) > 0 ||
    (profile?.desiredRoles?.length ?? 0) > 0
  if (!hasProfile || !match) return { group: 'unrelated', reasons: [] }

  if (typeof match.score === 'number' && match.score >= MAIN_MATCH_MIN_SCORE) {
    return { group: 'main', reasons: [] }
  }

  const reasons: string[] = []
  if (match.have.length > 0) {
    reasons.push(
      `Você tem ${match.have.length} de ${match.required.length} ` +
        `${match.required.length === 1 ? 'habilidade pedida' : 'habilidades pedidas'}`,
    )
  }
  if (match.roleBonus) {
    reasons.push('Combina com seu cargo desejado')
  }

  const adjacent = adjacentMissingSkills(profile, match)
  if (match.have.length === 0 && adjacent.length > 0) {
    const examples = adjacent
      .slice(0, 2)
      .map((skill) => `${skill.label} (${skill.category})`)
      .join(', ')
    reasons.push(`Usa tecnologias próximas das suas: ${examples}`)
  }

  const isPartial =
    typeof match.score === 'number' && match.score >= 1 && match.score < MAIN_MATCH_MIN_SCORE
  if (isPartial || match.roleBonus || adjacent.length > 0) {
    // Nota parcial só por bônus de cargo já tem o motivo do cargo; nota
    // parcial com habilidades em comum já tem o motivo da contagem.
    return { group: 'suggestion', reasons }
  }

  return { group: 'unrelated', reasons: [] }
}

// Separa os resultados em principais (principais + sem relação, na ordem
// original) e sugestões (ordenadas da maior para a menor nota; sem nota
// vão para o fim das sugestões). As sugestões saem da lista principal para
// o filtro de nota mínima não contá-las como escondidas: elas têm área
// própria, rotulada, com opção de mostrar/esconder na interface.
export interface RelatedJobSuggestion<T> {
  item: T
  match: MatchResult | null | undefined
  reasons: string[]
}

export interface PartitionRelatedJobsResult<T> {
  primary: T[]
  suggestions: RelatedJobSuggestion<T>[]
}

export function partitionRelatedJobs<T>(
  items: T[],
  getMatch: (item: T) => MatchResult | null | undefined,
  profile: Partial<Profile> | null | undefined,
): PartitionRelatedJobsResult<T> {
  const primary: T[] = []
  const suggestions: (RelatedJobSuggestion<T> & { index: number })[] = []

  items.forEach((item, index) => {
    const match = getMatch(item)
    const { group, reasons } = classifyJobMatch(profile, match)
    if (group === 'suggestion') {
      suggestions.push({ item, match, reasons, index })
    } else {
      primary.push(item)
    }
  })

  suggestions.sort((first, second) => {
    const firstScore = first.match?.score ?? null
    const secondScore = second.match?.score ?? null
    if (firstScore === null && secondScore === null) {
      return first.index - second.index
    }
    if (firstScore === null) return 1
    if (secondScore === null) return -1
    if (secondScore !== firstScore) return secondScore - firstScore
    return first.index - second.index
  })

  return {
    primary,
    suggestions: suggestions.map(({ item, match, reasons }) => ({
      item,
      match,
      reasons,
    })),
  }
}
