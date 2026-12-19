// Plano de estudos a partir das habilidades que faltam nas vagas.
//
// Recebe os resultados de matchJob (busca e/ou candidaturas) e agrega as
// habilidades ausentes por frequência. Para cada habilidade, calcula
// também em quantas vagas ela faria a compatibilidade subir de faixa
// (baixa -> média/alta ou média -> alta), simulando a mesma fórmula do
// match.ts com uma habilidade a mais. Nenhuma nota é inventada: só entram
// vagas com habilidades reconhecidas e habilidades realmente ausentes.

import { getSkillLabel } from './skills.ts'
import type { MatchLevel, MatchResult, SkillId } from './types.ts'

function levelOf(score: number | null): MatchLevel {
  if (score === null) return 'unknown'
  if (score >= 70) return 'high'
  if (score >= 40) return 'medium'
  return 'low'
}

const LEVEL_RANK: Record<MatchLevel, number> = {
  unknown: 0,
  low: 1,
  medium: 2,
  high: 3,
}

// Nota simulada se a pessoa tivesse uma das habilidades que faltam.
function scoreWithOneMoreSkill(match: MatchResult): number | null {
  const required = match.requiredIds?.length ?? 0
  if (!required) return null
  const have = (match.haveIds?.length ?? 0) + 1
  const base = Math.round((have / required) * 100)
  return Math.min(100, base + (match.roleBonus ? 10 : 0))
}

// Item do plano: habilidade que falta, em quantas vagas ela aparece e
// em quantas aprender ela subiria a compatibilidade de faixa.
export interface StudyPlanItem {
  skillId: SkillId
  label: string
  jobCount: number
  unlockCount: number
}

export function buildStudyPlan(
  matches: (MatchResult | null | undefined)[] | null | undefined,
  { limit = 8 }: { limit?: number } = {},
): StudyPlanItem[] {
  const bySkill = new Map<SkillId, StudyPlanItem>()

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
export interface StudyMatchesSummary {
  analyzedCount: number
  comparableCount: number
  withMissingCount: number
}

export function summarizeStudyMatches(
  matches: (MatchResult | null | undefined)[] | null | undefined,
): StudyMatchesSummary {
  const list = (matches ?? []).filter(
    (match): match is MatchResult => Boolean(match),
  )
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

export function profileSkillsSignature(
  skills: SkillId[] | null | undefined,
): string {
  return [...(skills ?? [])].sort().join('|')
}

export interface StudyPlanSnapshot {
  plan: StudyPlanItem[]
  savedAt: string
}

export function serializeStudyPlanSnapshot({
  plan,
  skills,
  savedAt,
}: {
  plan: StudyPlanItem[] | null | undefined
  skills: SkillId[] | null | undefined
  savedAt: string
}): string | null {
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

export function parseStudyPlanSnapshot(
  serialized: string,
  skills: SkillId[] | null | undefined,
): StudyPlanSnapshot | null {
  try {
    // Cópia guardada no navegador: entrada externa, conferida campo a
    // campo abaixo antes de virar plano exibido.
    const snapshot = JSON.parse(serialized) as {
      plan?: unknown
      skillsSignature?: unknown
      savedAt?: unknown
    } | null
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
      (item): item is StudyPlanItem =>
        Boolean(item) &&
        typeof (item as StudyPlanItem).skillId === 'string' &&
        typeof item.label === 'string' &&
        Number.isFinite(item.jobCount) &&
        Number.isFinite(item.unlockCount),
    )
    return plan.length > 0 ? { plan, savedAt: snapshot.savedAt } : null
  } catch {
    return null
  }
}
