import { suggestSearchTags } from './searchTags.ts'
import type { Profile } from './types.ts'

// Fluxo unificado currículo → busca: quando a pessoa confirma as
// habilidades lidas do currículo ou importadas do LinkedIn, o app já
// dispara a busca com a tag mais relevante do perfil, em vez de esperar
// ela rolar a página e pensar nas palavras-chave. Ao abrir o app com um
// perfil já salvo, a busca também roda uma vez nesta sessão.
//
// Regras (para não ser agressivo):
// - 'initial-load': só se há perfil com tag sugerida e ainda não houve
//   busca nesta sessão;
// - 'resume-confirmed' / 'linkedin-confirmed': sempre que houver tag,
//   mesmo que já tenha buscado antes (o perfil acabou de mudar);
// - nunca enquanto outra busca está em andamento;
// - edições pequenas de perfil (digitar habilidades, remover uma skill)
//   não disparam busca automática.

// O que disparou a decisão; qualquer outro valor não busca.
export type AutoSearchTrigger =
  | 'initial-load'
  | 'resume-confirmed'
  | 'linkedin-confirmed'

export interface AutoSearchInput {
  trigger?: AutoSearchTrigger | string
  profile?: Partial<Profile> | null
  hasSearched?: boolean
  isSearching?: boolean
}

export interface AutoSearchDecision {
  shouldSearch: boolean
  query: string
}

export function decideAutoSearch({
  trigger,
  profile,
  hasSearched = false,
  isSearching = false,
}: AutoSearchInput = {}): AutoSearchDecision {
  const none: AutoSearchDecision = { shouldSearch: false, query: '' }
  if (isSearching || !profile) return none

  const [query] = suggestSearchTags(profile)
  if (!query) return none

  if (trigger === 'initial-load') {
    return hasSearched ? none : { shouldSearch: true, query }
  }
  if (trigger === 'resume-confirmed' || trigger === 'linkedin-confirmed') {
    return { shouldSearch: true, query }
  }
  return none
}
