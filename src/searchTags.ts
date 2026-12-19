import { getSkillLabel, normalizeText, SKILLS } from './skills.ts'
import type { Profile, SkillId } from './types.ts'

// Tags de busca sugeridas a partir do perfil (habilidades confirmadas,
// vindas da leitura do currículo, da importação do LinkedIn ou digitadas,
// mais os cargos desejados). A ideia é transformar o perfil em termos de
// busca prováveis, para a busca de vagas ser mais certeira sem a pessoa
// precisar pensar nas palavras-chave.
//
// Ordem de relevância:
// 1. cargos desejados, como foram escritos;
// 2. combinações do primeiro cargo desejado com as tecnologias principais;
// 3. tecnologias principais sozinhas.
// Sem perfil, nenhuma tag é inventada: a lista volta vazia.

const MAX_TAGS = 8

// Tecnologias que costumam definir uma vaga; vêm antes de ferramentas e
// habilidades de apoio quando aparecem no perfil.
const MAIN_SKILL_IDS = [
  'react',
  'react-native',
  'nextjs',
  'vue',
  'angular',
  'svelte',
  'nodejs',
  'nestjs',
  'express',
  'typescript',
  'javascript',
  'python',
  'django',
  'java',
  'spring',
  'php',
  'laravel',
  'csharp',
  'dotnet',
  'golang',
  'ruby',
  'rails',
  'mysql',
  'postgresql',
  'mongodb',
  'sql',
  'aws',
  'docker',
  'figma',
]

const knownSkillIds = new Set(SKILLS.map((skill) => skill.id))

function mainSkillsFirst(skills: SkillId[]): SkillId[] {
  const rank = (skill: SkillId): number => {
    const index = MAIN_SKILL_IDS.indexOf(skill)
    return index === -1 ? MAIN_SKILL_IDS.length : index
  }
  return skills
    .map((skill, index) => ({ skill, index }))
    .sort(
      (first, second) =>
        rank(first.skill) - rank(second.skill) || first.index - second.index,
    )
    .map(({ skill }) => skill)
}

function skillSearchTerm(skill: SkillId): string {
  // Para habilidades conhecidas usa o rótulo (ex.: "Node.js"); para as
  // digitadas fora do dicionário, usa o texto como a pessoa escreveu.
  return knownSkillIds.has(skill) ? getSkillLabel(skill) : skill
}

export function suggestSearchTags(
  profile: Partial<Profile> | null | undefined,
  limit: number = MAX_TAGS,
): string[] {
  const skills = Array.isArray(profile?.skills) ? profile.skills : []
  const desiredRoles = Array.isArray(profile?.desiredRoles)
    ? profile.desiredRoles
    : []
  if (skills.length === 0 && desiredRoles.length === 0) return []

  const orderedSkills = mainSkillsFirst(skills)
  const candidates: string[] = []

  for (const role of desiredRoles) {
    candidates.push(role.trim())
  }

  const firstRole = desiredRoles[0]?.trim()
  if (firstRole) {
    for (const skill of orderedSkills.slice(0, 2)) {
      candidates.push(`${firstRole} ${skillSearchTerm(skill)}`)
    }
  }

  for (const skill of orderedSkills) {
    candidates.push(skillSearchTerm(skill))
  }

  const seen = new Set<string>()
  const tags: string[] = []
  for (const candidate of candidates) {
    const tag = candidate.trim().replace(/\s+/g, ' ')
    const key = normalizeText(tag)
    if (!tag || seen.has(key)) continue
    seen.add(key)
    tags.push(tag)
    if (tags.length >= limit) break
  }

  return tags
}
