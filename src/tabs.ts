// Navegação principal por abas: uma área por vez, com o hash da URL
// refletindo a aba ativa (link direto e botão voltar funcionam).

import type { Tab, TabId } from './types.ts'

export const TABS: Tab[] = [
  { id: 'buscar', label: 'Buscar vagas' },
  { id: 'perfil', label: 'Meu perfil' },
  { id: 'candidaturas', label: 'Candidaturas' },
  { id: 'acompanhamento', label: 'Acompanhamento' },
]

export const DEFAULT_TAB: TabId = 'buscar'

// Hashes antigos das âncoras continuam levando à aba certa.
const HASH_ALIASES: Record<string, TabId> = {
  buscar: 'buscar',
  'meu-perfil': 'perfil',
  perfil: 'perfil',
  candidaturas: 'candidaturas',
  acompanhamento: 'acompanhamento',
  'plano-de-estudos': 'acompanhamento',
}

// O hash vem da URL, então é dado externo: qualquer valor que não seja
// uma aba conhecida devolve null e a interface mantém a aba atual.
export function tabFromHash(hash: unknown): TabId | null {
  if (typeof hash !== 'string') return null
  const key = hash.replace(/^#/, '').trim().toLowerCase()
  return HASH_ALIASES[key] ?? null
}

export function hashForTab(tabId: TabId): string {
  return `#${tabId}`
}

export function isValidTab(tabId: unknown): tabId is TabId {
  return TABS.some((tab) => tab.id === tabId)
}

// Teclas de seta/Home/End dentro da lista de abas (padrão WAI-ARIA).
export function nextTabId(currentId: TabId, key: string): TabId {
  const index = TABS.findIndex((tab) => tab.id === currentId)
  if (index === -1) return DEFAULT_TAB
  if (key === 'Home') return TABS[0]!.id
  if (key === 'End') return TABS[TABS.length - 1]!.id
  if (key === 'ArrowRight') return TABS[(index + 1) % TABS.length]!.id
  if (key === 'ArrowLeft') {
    return TABS[(index - 1 + TABS.length) % TABS.length]!.id
  }
  return currentId
}
