// Seleção de vagas para o comparador lado a lado.
//
// A lógica fica fora do App.jsx para ser testável sem navegador: o clique
// no botão "Comparar" de cada cartão só alterna a seleção aqui, e a tela
// mostra o resultado (barra de comparação + painel). Comparar mais de 3
// vagas de uma vez não ajuda a decidir e estoura a largura da tela,
// principalmente no celular — por isso o limite.

export const MAX_COMPARE_JOBS = 3

// Alterna uma vaga na seleção. Devolve a nova lista e, quando o limite
// impede adicionar, a mensagem que a interface deve mostrar — sem isso o
// clique pareceria não fazer nada.
export interface ToggleCompareResult {
  compareIds: string[]
  message: string
  added: boolean
}

export function toggleCompareSelection(
  compareIds: string[] | null | undefined,
  jobId: string,
): ToggleCompareResult {
  const current = Array.isArray(compareIds) ? compareIds : []

  if (current.includes(jobId)) {
    return {
      compareIds: current.filter((id) => id !== jobId),
      message: '',
      added: false,
    }
  }

  if (current.length >= MAX_COMPARE_JOBS) {
    return {
      compareIds: current,
      message: `Você já selecionou ${MAX_COMPARE_JOBS} vagas para comparar. Remova uma para trocar.`,
      added: false,
    }
  }

  return { compareIds: [...current, jobId], message: '', added: true }
}

// Depois de uma nova busca, mantém só as vagas selecionadas que ainda
// existem nos resultados. Antes a seleção era apagada inteira a cada
// busca, então comparar "sumia" sem explicação.
export function pruneCompareSelection(
  compareIds: string[] | null | undefined,
  jobs: readonly { id: string }[] | null | undefined,
): string[] {
  const availableIds = new Set((jobs ?? []).map((job) => job.id))
  return (Array.isArray(compareIds) ? compareIds : []).filter((id) =>
    availableIds.has(id),
  )
}

// Texto da barra de comparação: a pessoa precisa saber quantas já
// escolheu e qual é o próximo passo, sem rolar até o fim da página.
export function describeCompareSelection(count: number): string {
  if (count <= 0) return ''
  if (count === 1) {
    return '1 vaga selecionada para comparar. Selecione mais 1 ou 2 nos cartões para ver lado a lado.'
  }
  return `${count} vagas selecionadas para comparar.`
}
