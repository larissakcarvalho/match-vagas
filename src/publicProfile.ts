// Página pública de perfil compartilhável, sem backend: os dados públicos
// viajam codificados no próprio link (base64url de JSON), então nada é
// enviado a servidor nenhum e a pessoa controla a visibilidade gerando
// ou não o link. Só entram campos públicos escolhidos: nome de exibição,
// cargo desejado, habilidades e links — nunca e-mail, telefone ou
// candidaturas.
export interface PublicProfile {
  name: string
  headline: string
  skills: string[]
  links: { label: string; url: string }[]
}

const MAX_SKILLS = 30
const MAX_LINKS = 5

function cleanText(value: unknown, max = 120): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function cleanUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' ? url.toString() : ''
  } catch {
    return ''
  }
}

// Normaliza qualquer entrada (inclusive link adulterado) para o formato
// público seguro; link inválido vira perfil vazio, nunca erro na tela.
export function normalizePublicProfile(raw: unknown): PublicProfile {
  const candidate = (raw ?? {}) as Record<string, unknown>
  const skills = Array.isArray(candidate.skills)
    ? candidate.skills.map((s) => cleanText(s, 60)).filter(Boolean).slice(0, MAX_SKILLS)
    : []
  const links = Array.isArray(candidate.links)
    ? candidate.links
        .map((link) => {
          const item = (link ?? {}) as Record<string, unknown>
          return { label: cleanText(item.label, 40), url: cleanUrl(item.url) }
        })
        .filter((link) => link.label && link.url)
        .slice(0, MAX_LINKS)
    : []
  return {
    name: cleanText(candidate.name, 80),
    headline: cleanText(candidate.headline, 120),
    skills: [...new Set(skills)],
    links,
  }
}

export function encodePublicProfile(profile: PublicProfile): string {
  const json = JSON.stringify(normalizePublicProfile(profile))
  const bytes = new TextEncoder().encode(json)
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// Teto do link codificado: um perfil legítimo (nome, cargo, até 30
// habilidades e 5 links, já cortados na normalização) cabe em poucos
// KB. Sem teto, um link gigante faria atob/JSON.parse de qualquer
// tamanho e travaria a aba de quem abre.
const MAX_ENCODED_LENGTH = 8192

export function decodePublicProfile(encoded: string): PublicProfile {
  try {
    if (typeof encoded !== 'string' || encoded.length > MAX_ENCODED_LENGTH) {
      return normalizePublicProfile(null)
    }
    const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(base64)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return normalizePublicProfile(JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    return normalizePublicProfile(null)
  }
}
