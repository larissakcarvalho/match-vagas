// Perfil de habilidades/cargos desejados usado no cálculo de
// compatibilidade. Guardado só no localStorage deste navegador; este
// módulo concentra a normalização (deduplicar, limitar tamanhos, converter
// habilidade conhecida para o id canônico) para o resto do app sempre
// receber um perfil no mesmo formato, venha ele da digitação, do currículo
// ou da importação do LinkedIn.
import { normalizeLinkedInUrl } from './linkedin.js'
import { getSkillLabel, normalizeSkillName, normalizeText } from './skills.js'

// A chave mantém o nome antigo do app (Trilha de Vagas) por
// compatibilidade: renomear apagaria os dados já salvos no navegador.
export const PROFILE_STORAGE_KEY = 'trilha-de-vagas.profile.v1'

const MAX_SKILLS = 50
const MAX_DESIRED_ROLES = 10
const MAX_ITEM_LENGTH = 60

export const EMPTY_PROFILE = { skills: [], desiredRoles: [], linkedinUrl: '' }

// Separa uma lista digitada ("React, Node.js; MySQL") em itens limpos.
export function parseProfileList(value) {
  return String(value || '')
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function normalizeSkills(skills) {
  const normalized = []
  const seen = new Set()

  for (const skill of skills) {
    if (typeof skill !== 'string') continue
    const trimmed = skill.trim().slice(0, MAX_ITEM_LENGTH)
    if (!trimmed) continue

    // Habilidades conhecidas viram o id canônico ("React.js" -> "react");
    // as demais são guardadas como digitadas, sem duplicar por caixa/acento.
    const canonical = normalizeSkillName(trimmed) ?? trimmed
    const key = normalizeText(canonical)
    if (seen.has(key)) continue

    seen.add(key)
    normalized.push(canonical)
    if (normalized.length >= MAX_SKILLS) break
  }

  return normalized
}

function normalizeDesiredRoles(desiredRoles) {
  const normalized = []
  const seen = new Set()

  for (const role of desiredRoles) {
    if (typeof role !== 'string') continue
    const trimmed = role.trim().slice(0, MAX_ITEM_LENGTH)
    if (!trimmed) continue

    const key = normalizeText(trimmed)
    if (seen.has(key)) continue

    seen.add(key)
    normalized.push(trimmed)
    if (normalized.length >= MAX_DESIRED_ROLES) break
  }

  return normalized
}

// Monta um perfil válido a partir de qualquer entrada: é por aqui que toda
// confirmação de sugestões (currículo/LinkedIn) e edição manual passa.
export function createProfile({
  skills = [],
  desiredRoles = [],
  linkedinUrl = '',
} = {}) {
  return {
    skills: normalizeSkills(Array.isArray(skills) ? skills : []),
    desiredRoles: normalizeDesiredRoles(
      Array.isArray(desiredRoles) ? desiredRoles : [],
    ),
    // URL inválida ou de outro site é descartada, nunca guardada.
    linkedinUrl: normalizeLinkedInUrl(linkedinUrl),
  }
}

function isValidProfile(profile) {
  return (
    profile !== null &&
    typeof profile === 'object' &&
    Array.isArray(profile.skills) &&
    profile.skills.every((skill) => typeof skill === 'string') &&
    Array.isArray(profile.desiredRoles) &&
    profile.desiredRoles.every((role) => typeof role === 'string') &&
    // Perfis salvos antes do campo LinkedIn não o têm; continuam válidos.
    (profile.linkedinUrl === undefined ||
      typeof profile.linkedinUrl === 'string')
  )
}

// Diferente das candidaturas, um perfil salvo inválido não bloqueia o app:
// ele é simplesmente ignorado e a pessoa preenche de novo.
export function loadProfile(storage = globalThis.localStorage) {
  try {
    const serialized = storage.getItem(PROFILE_STORAGE_KEY)
    if (serialized === null) return { ...EMPTY_PROFILE }

    const profile = JSON.parse(serialized)
    if (!isValidProfile(profile)) return { ...EMPTY_PROFILE }

    return createProfile(profile)
  } catch {
    return { ...EMPTY_PROFILE }
  }
}

export function saveProfile(profile, storage = globalThis.localStorage) {
  const normalized = createProfile(profile)

  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(normalized))
  } catch (error) {
    throw new Error(
      `Não foi possível salvar o perfil: ${
        error instanceof Error ? error.message : 'erro desconhecido'
      }`,
      { cause: error },
    )
  }

  return normalized
}

// Rótulo de exibição de uma habilidade do perfil (canônica ou digitada).
export function getProfileSkillLabel(skill) {
  return getSkillLabel(skill)
}
