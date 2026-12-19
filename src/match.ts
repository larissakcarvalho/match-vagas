import { extractSkills, getSkillLabel, normalizeText } from './skills.ts'
import type { MatchLevel, MatchResult, Profile } from './types.ts'

// Compatibilidade entre o perfil e uma vaga: o coração do Match Vagas.
//
// A nota é deliberadamente simples e explicável — proporção das habilidades
// pedidas que a pessoa já tem — porque quem usa precisa entender o porquê
// da nota (a interface lista o que ela tem e o que falta), e não confiar
// numa caixa-preta. As faixas (70% alta, 40% média) são as mesmas usadas
// por ranking.ts e relatedJobs.ts; mudar aqui pede revisar os três.

// Bônus pequeno quando o cargo combina com um cargo desejado: desempata a
// favor do que a pessoa quer, sem mascarar falta de habilidade (10 pontos
// não transformam vaga incompatível em "alta compatibilidade" sozinhos).
const ROLE_BONUS = 10

export const MATCH_LEVELS: Record<MatchLevel, string> = {
  high: 'Alta compatibilidade',
  medium: 'Compatibilidade média',
  low: 'Baixa compatibilidade',
  unknown: 'Sem dados para comparar',
}

function getLevel(score: number | null): MatchLevel {
  if (score === null) return 'unknown'
  if (score >= 70) return 'high'
  if (score >= 40) return 'medium'
  return 'low'
}

// Cargo desejado aparece no título da vaga? Comparação sem acento/caixa,
// como substring, porque títulos variam ("Desenvolvedora React Júnior"
// contém o cargo desejado "React").
function titleMatchesDesiredRole(
  title: string,
  desiredRoles: string[],
): boolean {
  const normalizedTitle = normalizeText(title)
  if (!normalizedTitle.trim()) return false

  return desiredRoles.some((role) => {
    const normalizedRole = normalizeText(role).trim()
    return normalizedRole && normalizedTitle.includes(normalizedRole)
  })
}

/** O retorno traz rótulos para exibição (have/missing/required) e os ids
 * correspondentes (haveIds/missingIds/requiredIds): plano de estudos e
 * vagas relacionadas trabalham com ids estáveis, a tela com os rótulos. */
// Compara o perfil com uma vaga (título + descrição). A pontuação é a
// proporção das habilidades pedidas que a pessoa já tem, com um bônus
// pequeno quando o cargo da vaga combina com um cargo desejado.
// Se nenhuma habilidade é reconhecida na vaga, score é null: a interface
// mostra "sem dados para comparar" em vez de uma nota inventada.
export function matchJob(
  profile: Pick<Profile, 'skills' | 'desiredRoles'> | null | undefined,
  { title = '', description = '' }: { title?: string; description?: string } = {},
): MatchResult {
  const required = extractSkills(`${title} ${description}`)
  const profileSkills = new Set(profile?.skills ?? [])
  const have = required.filter((skillId) => profileSkills.has(skillId))
  const missing = required.filter((skillId) => !profileSkills.has(skillId))
  const roleBonus = titleMatchesDesiredRole(
    title,
    profile?.desiredRoles ?? [],
  )

  if (required.length === 0) {
    return {
      score: null,
      level: 'unknown',
      have: [],
      missing: [],
      required: [],
      haveIds: [],
      missingIds: [],
      requiredIds: [],
      roleBonus,
    }
  }

  const baseScore = Math.round((have.length / required.length) * 100)
  const score = Math.min(100, baseScore + (roleBonus ? ROLE_BONUS : 0))

  return {
    score,
    level: getLevel(score),
    have: have.map(getSkillLabel),
    missing: missing.map(getSkillLabel),
    required: required.map(getSkillLabel),
    haveIds: have,
    missingIds: missing,
    requiredIds: required,
    roleBonus,
  }
}
