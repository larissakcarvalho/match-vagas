// Navegação principal por abas: uma área por vez, com o hash da URL
// refletindo a aba ativa (link direto e botão voltar funcionam).

export const TABS = [
  { id: 'buscar', label: 'Buscar vagas' },
  { id: 'perfil', label: 'Meu perfil' },
  { id: 'candidaturas', label: 'Candidaturas' },
  { id: 'acompanhamento', label: 'Acompanhamento' },
]

export const DEFAULT_TAB = 'buscar'

// Hashes antigos das âncoras continuam levando à aba certa.
const HASH_ALIASES = {
  buscar: 'buscar',
  'meu-perfil': 'perfil',
  perfil: 'perfil',
  candidaturas: 'candidaturas',
  acompanhamento: 'acompanhamento',
  'plano-de-estudos': 'acompanhamento',
}

export function tabFromHash(hash) {
  if (typeof hash !== 'string') return null
  const key = hash.replace(/^#/, '').trim().toLowerCase()
  return HASH_ALIASES[key] ?? null
}

export function hashForTab(tabId) {
  return `#${tabId}`
}

export function isValidTab(tabId) {
  return TABS.some((tab) => tab.id === tabId)
}

// Teclas de seta/Home/End dentro da lista de abas (padrão WAI-ARIA).
export function nextTabId(currentId, key) {
  const index = TABS.findIndex((tab) => tab.id === currentId)
  if (index === -1) return DEFAULT_TAB
  if (key === 'Home') return TABS[0].id
  if (key === 'End') return TABS[TABS.length - 1].id
  if (key === 'ArrowRight') return TABS[(index + 1) % TABS.length].id
  if (key === 'ArrowLeft') {
    return TABS[(index - 1 + TABS.length) % TABS.length].id
  }
  return currentId
}
