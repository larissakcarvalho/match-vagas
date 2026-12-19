// Ordenação e filtro por compatibilidade (Fase 3).
//
// Genérico sobre o item: a tela ordena vagas, mas a lógica só conhece a
// pontuação de cada item, então serve para qualquer lista pontuada.
//
// As funções recebem os itens e uma função que devolve a pontuação de
// compatibilidade de cada um (número de 0 a 100, ou null quando não há
// dados para comparar). Itens sem dados nunca ganham uma nota inventada:
// na ordenação por compatibilidade eles vão para o fim, e qualquer filtro
// de pontuação mínima os esconde (contando quantos foram escondidos).

export const HIGH_MATCH_SCORE = 70

export const MIN_SCORE_OPTIONS = [
  { value: 0, label: 'Qualquer compatibilidade' },
  { value: 40, label: '40% ou mais' },
  { value: 70, label: '70% ou mais (alta)' },
]

function scoreOf<T>(getScore: (item: T) => number | null, item: T): number | null {
  const score = getScore(item)
  return typeof score === 'number' && Number.isFinite(score) ? score : null
}

// Ordena da maior para a menor compatibilidade. Empates e itens sem dados
// mantêm a ordem original (ordenação estável); sem dados vão para o fim.
export function sortByMatchScore<T>(
  items: T[],
  getScore: (item: T) => number | null,
): T[] {
  return items
    .map((item, index) => ({ item, index, score: scoreOf(getScore, item) }))
    .sort((first, second) => {
      if (first.score === null && second.score === null) {
        return first.index - second.index
      }
      if (first.score === null) return 1
      if (second.score === null) return -1
      if (second.score !== first.score) return second.score - first.score
      return first.index - second.index
    })
    .map(({ item }) => item)
}

// Mantém só os itens com pontuação maior ou igual ao mínimo. Com mínimo 0
// (ou inválido) nada é escondido. Devolve também quantos itens o filtro
// escondeu, para a interface poder avisar e oferecer limpar o filtro.
export function filterByMinScore<T>(
  items: T[],
  getScore: (item: T) => number | null,
  minScore: number,
): { visible: T[]; hiddenCount: number } {
  const minimum = Number(minScore)
  if (!Number.isFinite(minimum) || minimum <= 0) {
    return { visible: [...items], hiddenCount: 0 }
  }

  const visible = items.filter((item) => {
    const score = scoreOf(getScore, item)
    return score !== null && score >= minimum
  })

  return { visible, hiddenCount: items.length - visible.length }
}

// Quantos itens estão na faixa de alta compatibilidade (70% ou mais).
export function countHighMatches<T>(
  items: T[],
  getScore: (item: T) => number | null,
): number {
  return items.filter((item) => {
    const score = scoreOf(getScore, item)
    return score !== null && score >= HIGH_MATCH_SCORE
  }).length
}
