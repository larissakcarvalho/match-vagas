import { extractSkills, getSkillLabel, normalizeText } from './skills.js'

const ROLE_BONUS = 10

export const MATCH_LEVELS = {
  high: 'Alta compatibilidade',
  medium: 'Compatibilidade média',
  low: 'Baixa compatibilidade',
  unknown: 'Sem dados para comparar',
}

function getLevel(score) {
  if (score === null) return 'unknown'
  if (score >= 70) return 'high'
  if (score >= 40) return 'medium'
  return 'low'
}

function titleMatchesDesiredRole(title, desiredRoles) {
  const normalizedTitle = normalizeText(title)
  if (!normalizedTitle.trim()) return false

  return desiredRoles.some((role) => {
    const normalizedRole = normalizeText(role).trim()
    return normalizedRole && normalizedTitle.includes(normalizedRole)
  })
}

// Compara o perfil com uma vaga (título + descrição). A pontuação é a
// proporção das habilidades pedidas que a pessoa já tem, com um bônus
// pequeno quando o cargo da vaga combina com um cargo desejado.
// Se nenhuma habilidade é reconhecida na vaga, score é null: a interface
// mostra "sem dados para comparar" em vez de uma nota inventada.
export function matchJob(profile, { title = '', description = '' } = {}) {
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
