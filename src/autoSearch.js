import { suggestSearchTags } from './searchTags.js'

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
export function decideAutoSearch({
  trigger,
  profile,
  hasSearched = false,
  isSearching = false,
} = {}) {
  const none = { shouldSearch: false, query: '' }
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
