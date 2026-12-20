// Score explicado: transforma o resultado de matchJob em frases claras de
// pontos positivos e lacunas, para a pessoa entender o porquê da nota e
// o que estudar para subi-la (ligado ao plano de estudos existente).
import type { MatchResult } from './types.ts'

export interface MatchExplanation {
  positives: string[]
  gaps: string[]
  summary: string
}

export function explainMatch(
  match: MatchResult | null | undefined,
): MatchExplanation | null {
  if (!match || match.score === null) return null
  const positives: string[] = []
  const gaps: string[] = []
  if (match.have.length > 0) {
    positives.push(`Você já tem ${match.have.join(', ')}`)
  }
  if (match.roleBonus) {
    positives.push('O cargo combina com um cargo desejado seu (+10 pontos)')
  }
  if (match.missing.length > 0) {
    gaps.push(`Falta ${match.missing.join(', ')}`)
  }
  const total = match.required.length
  const summary =
    total > 0
      ? `${match.have.length} de ${total} habilidades pedidas já estão no seu perfil.`
      : 'Sem habilidades reconhecidas para comparar.'
  return { positives, gaps, summary }
}
