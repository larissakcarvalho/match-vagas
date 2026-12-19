// Plano de estudos a partir das habilidades que faltam nas vagas.
//
// Recebe os resultados de matchJob (busca e/ou candidaturas) e agrega as
// habilidades ausentes por frequência. Para cada habilidade, calcula
// também em quantas vagas ela faria a compatibilidade subir de faixa
// (baixa -> média/alta ou média -> alta), simulando a mesma fórmula do
// match.ts com uma habilidade a mais. Nenhuma nota é inventada: só entram
// vagas com habilidades reconhecidas e habilidades realmente ausentes.

import { getSkillLabel } from './skills.ts'

function levelOf(score) {
  if (score === null) return 'unknown'
  if (score >= 70) return 'high'
  if (score >= 40) return 'medium'
  return 'low'
}

const LEVEL_RANK = { unknown: 0, low: 1, medium: 2, high: 3 }

// Nota simulada se a pessoa tivesse uma das habilidades que faltam.
function scoreWithOneMoreSkill(match) {
  const required = match.requiredIds?.length ?? 0
  if (!required) return null
  const have = (match.haveIds?.length ?? 0) + 1
  const base = Math.round((have / required) * 100)
  return Math.min(100, base + (match.roleBonus ? 10 : 0))
}

export function buildStudyPlan(matches, { limit = 8 } = {}) {
  const bySkill = new Map()

  for (const match of matches ?? []) {
    if (!match || match.score === null || !Array.isArray(match.missingIds)) {
      continue
    }
    const simulated = scoreWithOneMoreSkill(match)
    const unlocks =
      simulated !== null &&
      LEVEL_RANK[levelOf(simulated)] > LEVEL_RANK[levelOf(match.score)]

    for (const skillId of match.missingIds) {
      const entry = bySkill.get(skillId) ?? {
        skillId,
        label: getSkillLabel(skillId),
        jobCount: 0,
        unlockCount: 0,
      }
      entry.jobCount += 1
      if (unlocks) entry.unlockCount += 1
      bySkill.set(skillId, entry)
    }
  }

  return [...bySkill.values()]
    .sort(
      (first, second) =>
        second.unlockCount - first.unlockCount ||
        second.jobCount - first.jobCount ||
        first.label.localeCompare(second.label, 'pt-BR'),
    )
    .slice(0, Math.max(0, limit))
}

// Contexto da análise para a tela explicar o plano — ou por que ele está
// vazio. Sem isso, "faça uma busca" aparecia até depois de buscar, quando
// o problema era outro (nenhuma vaga com habilidade reconhecida, ou
// nenhuma habilidade faltando).
export function summarizeStudyMatches(matches) {
  const list = (matches ?? []).filter(Boolean)
  const comparable = list.filter((match) => match.score !== null)
  return {
    analyzedCount: list.length,
    comparableCount: comparable.length,
    withMissingCount: comparable.filter(
      (match) => Array.isArray(match.missingIds) && match.missingIds.length > 0,
    ).length,
  }
}

// O plano nasce da busca da sessão; sem guardar uma cópia, ele sumia ao
// recarregar a página e parecia quebrado. Guardamos só o resumo agregado
// (habilidade, em quantas vagas falta, quantas destrava) neste navegador,
// junto da assinatura do perfil: se as habilidades mudarem, a cópia antiga
// não vale mais e é descartada em vez de mostrar dado velho como atual.
// A chave mantém o nome antigo do app, como as demais.
export const STUDY_PLAN_STORAGE_KEY = 'trilha-de-vagas.study-plan.v1'

export function profileSkillsSignature(skills) {
  return [...(skills ?? [])].sort().join('|')
}

export function serializeStudyPlanSnapshot({ plan, skills, savedAt }) {
  if (!Array.isArray(plan) || plan.length === 0) return null
  return JSON.stringify({
    plan: plan.map((item) => ({
      skillId: item.skillId,
      label: item.label,
      jobCount: item.jobCount,
      unlockCount: item.unlockCount,
    })),
    skillsSignature: profileSkillsSignature(skills),
    savedAt,
  })
}

export function parseStudyPlanSnapshot(serialized, skills) {
  try {
    const snapshot = JSON.parse(serialized)
    if (
      !snapshot ||
      !Array.isArray(snapshot.plan) ||
      snapshot.plan.length === 0 ||
      snapshot.skillsSignature !== profileSkillsSignature(skills) ||
      typeof snapshot.savedAt !== 'string'
    ) {
      return null
    }
    const plan = snapshot.plan.filter(
      (item) =>
        item &&
        typeof item.skillId === 'string' &&
        typeof item.label === 'string' &&
        Number.isFinite(item.jobCount) &&
        Number.isFinite(item.unlockCount),
    )
    return plan.length > 0 ? { plan, savedAt: snapshot.savedAt } : null
  } catch {
    return null
  }
}
