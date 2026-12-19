// ATENÇÃO ao editar: o `id` de cada habilidade é gravado no perfil salvo no
// navegador (localStorage) e usado nas comparações — renomear um id órfã as
// habilidades já salvas. Rótulo e apelidos podem mudar livremente. A
// `category` agrupa por área e é o que relatedJobs.ts usa para sugerir vaga
// de habilidade vizinha (ex.: perfil React, vaga Vue, ambas Frontend).
// Dicionário de habilidades reconhecidas nas vagas e no perfil.
// Cada habilidade tem um id estável, um rótulo para exibição e apelidos
// (formas alternativas de escrever a mesma habilidade).

import type { Skill, SkillId } from './types.ts'

export const SKILLS: Skill[] = [
  // Frontend
  { id: 'html', label: 'HTML', category: 'Frontend', aliases: ['html5'] },
  { id: 'css', label: 'CSS', category: 'Frontend', aliases: ['css3'] },
  {
    id: 'javascript',
    label: 'JavaScript',
    category: 'Frontend',
    aliases: ['js', 'ecmascript'],
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    category: 'Frontend',
    aliases: ['ts'],
  },
  { id: 'react', label: 'React', category: 'Frontend', aliases: ['react.js', 'reactjs'] },
  {
    id: 'react-native',
    label: 'React Native',
    category: 'Frontend',
    aliases: [],
  },
  { id: 'vue', label: 'Vue.js', category: 'Frontend', aliases: ['vuejs', 'vue'] },
  { id: 'angular', label: 'Angular', category: 'Frontend', aliases: ['angularjs'] },
  { id: 'svelte', label: 'Svelte', category: 'Frontend', aliases: [] },
  { id: 'nextjs', label: 'Next.js', category: 'Frontend', aliases: ['nextjs'] },
  { id: 'nuxt', label: 'Nuxt', category: 'Frontend', aliases: ['nuxt.js'] },
  { id: 'vite', label: 'Vite', category: 'Frontend', aliases: [] },
  { id: 'webpack', label: 'Webpack', category: 'Frontend', aliases: [] },
  {
    id: 'tailwind',
    label: 'Tailwind CSS',
    category: 'Frontend',
    aliases: ['tailwindcss', 'tailwind'],
  },
  { id: 'bootstrap', label: 'Bootstrap', category: 'Frontend', aliases: [] },
  { id: 'sass', label: 'Sass', category: 'Frontend', aliases: ['scss'] },
  {
    id: 'responsive-design',
    label: 'Design responsivo',
    category: 'Frontend',
    aliases: ['responsive design', 'layout responsivo', 'responsividade'],
  },
  { id: 'figma', label: 'Figma', category: 'Frontend', aliases: [] },
  {
    id: 'accessibility',
    label: 'Acessibilidade',
    category: 'Frontend',
    aliases: ['accessibility', 'a11y', 'wcag'],
  },

  // Backend
  {
    id: 'nodejs',
    label: 'Node.js',
    category: 'Backend',
    aliases: ['node', 'nodejs'],
  },
  { id: 'express', label: 'Express', category: 'Backend', aliases: ['express.js'] },
  { id: 'nestjs', label: 'NestJS', category: 'Backend', aliases: ['nest.js'] },
  { id: 'python', label: 'Python', category: 'Backend', aliases: [] },
  { id: 'django', label: 'Django', category: 'Backend', aliases: [] },
  { id: 'flask', label: 'Flask', category: 'Backend', aliases: [] },
  { id: 'fastapi', label: 'FastAPI', category: 'Backend', aliases: [] },
  { id: 'java', label: 'Java', category: 'Backend', aliases: [] },
  {
    id: 'spring',
    label: 'Spring',
    category: 'Backend',
    aliases: ['spring boot', 'springboot'],
  },
  { id: 'php', label: 'PHP', category: 'Backend', aliases: [] },
  { id: 'laravel', label: 'Laravel', category: 'Backend', aliases: [] },
  { id: 'csharp', label: 'C#', category: 'Backend', aliases: ['c sharp'] },
  { id: 'dotnet', label: '.NET', category: 'Backend', aliases: ['dotnet', 'asp.net'] },
  { id: 'golang', label: 'Go', category: 'Backend', aliases: ['golang', 'linguagem go'] },
  { id: 'ruby', label: 'Ruby', category: 'Backend', aliases: [] },
  {
    id: 'rails',
    label: 'Ruby on Rails',
    category: 'Backend',
    aliases: ['rails'],
  },
  { id: 'kotlin', label: 'Kotlin', category: 'Backend', aliases: [] },
  { id: 'swift', label: 'Swift', category: 'Backend', aliases: [] },
  { id: 'flutter', label: 'Flutter', category: 'Backend', aliases: [] },
  { id: 'dart', label: 'Dart', category: 'Backend', aliases: [] },
  {
    id: 'rest-api',
    label: 'API REST',
    category: 'Backend',
    aliases: ['rest api', 'apis rest', 'restful', 'api restful'],
  },
  { id: 'graphql', label: 'GraphQL', category: 'Backend', aliases: [] },
  { id: 'jwt', label: 'JWT', category: 'Backend', aliases: ['json web token'] },
  {
    id: 'microservices',
    label: 'Microsserviços',
    category: 'Backend',
    aliases: ['microservices', 'microservicos'],
  },

  // Bancos de dados
  { id: 'sql', label: 'SQL', category: 'Banco de dados', aliases: [] },
  { id: 'mysql', label: 'MySQL', category: 'Banco de dados', aliases: [] },
  {
    id: 'postgresql',
    label: 'PostgreSQL',
    category: 'Banco de dados',
    aliases: ['postgres'],
  },
  {
    id: 'sqlserver',
    label: 'SQL Server',
    category: 'Banco de dados',
    aliases: ['microsoft sql server', 'mssql'],
  },
  { id: 'oracle', label: 'Oracle', category: 'Banco de dados', aliases: [] },
  { id: 'mongodb', label: 'MongoDB', category: 'Banco de dados', aliases: ['mongo'] },
  { id: 'redis', label: 'Redis', category: 'Banco de dados', aliases: [] },
  { id: 'firebase', label: 'Firebase', category: 'Banco de dados', aliases: [] },
  { id: 'supabase', label: 'Supabase', category: 'Banco de dados', aliases: [] },
  { id: 'sequelize', label: 'Sequelize', category: 'Banco de dados', aliases: [] },
  { id: 'prisma', label: 'Prisma', category: 'Banco de dados', aliases: [] },
  {
    id: 'data-modeling',
    label: 'Modelagem de dados',
    category: 'Banco de dados',
    aliases: ['modelagem de banco de dados', 'data modeling'],
  },

  // Ferramentas e práticas
  { id: 'git', label: 'Git', category: 'Ferramentas', aliases: [] },
  { id: 'github', label: 'GitHub', category: 'Ferramentas', aliases: [] },
  { id: 'gitlab', label: 'GitLab', category: 'Ferramentas', aliases: [] },
  { id: 'docker', label: 'Docker', category: 'Ferramentas', aliases: [] },
  {
    id: 'kubernetes',
    label: 'Kubernetes',
    category: 'Ferramentas',
    aliases: ['k8s'],
  },
  { id: 'aws', label: 'AWS', category: 'Ferramentas', aliases: ['amazon web services'] },
  { id: 'azure', label: 'Azure', category: 'Ferramentas', aliases: ['microsoft azure'] },
  {
    id: 'gcp',
    label: 'Google Cloud',
    category: 'Ferramentas',
    aliases: ['gcp', 'google cloud platform'],
  },
  { id: 'vercel', label: 'Vercel', category: 'Ferramentas', aliases: [] },
  { id: 'linux', label: 'Linux', category: 'Ferramentas', aliases: [] },
  { id: 'jest', label: 'Jest', category: 'Ferramentas', aliases: [] },
  { id: 'cypress', label: 'Cypress', category: 'Ferramentas', aliases: [] },
  { id: 'playwright', label: 'Playwright', category: 'Ferramentas', aliases: [] },
  {
    id: 'automated-tests',
    label: 'Testes automatizados',
    category: 'Ferramentas',
    aliases: ['automated tests', 'testes unitarios', 'unit tests'],
  },
  { id: 'swagger', label: 'Swagger', category: 'Ferramentas', aliases: ['openapi'] },
  { id: 'jira', label: 'Jira', category: 'Ferramentas', aliases: [] },
  { id: 'trello', label: 'Trello', category: 'Ferramentas', aliases: [] },
  {
    id: 'agile',
    label: 'Metodologias ágeis',
    category: 'Ferramentas',
    aliases: ['agile', 'scrum', 'kanban'],
  },
  {
    id: 'cicd',
    label: 'CI/CD',
    category: 'Ferramentas',
    aliases: ['ci/cd', 'integracao continua', 'continuous integration'],
  },

  // Suporte e atendimento
  {
    id: 'customer-support',
    label: 'Atendimento ao cliente',
    category: 'Suporte e atendimento',
    aliases: [
      'atendimento ao publico',
      'customer support',
      'customer service',
      'atendimento receptivo',
      'atendimento ativo',
    ],
  },
  {
    id: 'technical-support',
    label: 'Suporte técnico',
    category: 'Suporte e atendimento',
    aliases: ['technical support', 'suporte de ti', 'suporte tecnico de ti'],
  },
  {
    id: 'help-desk',
    label: 'Help desk',
    category: 'Suporte e atendimento',
    aliases: ['helpdesk', 'service desk'],
  },
  {
    id: 'call-center',
    label: 'Call center',
    category: 'Suporte e atendimento',
    aliases: ['telemarketing', 'contact center'],
  },
  { id: 'crm', label: 'CRM', category: 'Suporte e atendimento', aliases: [] },
  { id: 'zendesk', label: 'Zendesk', category: 'Suporte e atendimento', aliases: [] },
  {
    id: 'freshdesk',
    label: 'Freshdesk',
    category: 'Suporte e atendimento',
    aliases: [],
  },
  { id: 'glpi', label: 'GLPI', category: 'Suporte e atendimento', aliases: [] },
  { id: 'itil', label: 'ITIL', category: 'Suporte e atendimento', aliases: [] },
  {
    id: 'active-directory',
    label: 'Active Directory',
    category: 'Suporte e atendimento',
    aliases: [],
  },
  { id: 'windows', label: 'Windows', category: 'Suporte e atendimento', aliases: [] },
  {
    id: 'hardware',
    label: 'Hardware',
    category: 'Suporte e atendimento',
    aliases: ['manutencao de computadores', 'montagem e manutencao'],
  },
  {
    id: 'networks',
    label: 'Redes de computadores',
    category: 'Suporte e atendimento',
    aliases: ['redes', 'networking', 'tcp/ip'],
  },
  {
    id: 'office-suite',
    label: 'Pacote Office',
    category: 'Suporte e atendimento',
    aliases: ['microsoft office', 'office 365', 'microsoft 365', 'ms office'],
  },
  { id: 'excel', label: 'Excel', category: 'Suporte e atendimento', aliases: [] },
  {
    id: 'word',
    label: 'Word',
    category: 'Suporte e atendimento',
    aliases: ['microsoft word', 'ms word'],
  },
  {
    id: 'powerpoint',
    label: 'PowerPoint',
    category: 'Suporte e atendimento',
    aliases: [],
  },
  { id: 'outlook', label: 'Outlook', category: 'Suporte e atendimento', aliases: [] },
  {
    id: 'google-workspace',
    label: 'Google Workspace',
    category: 'Suporte e atendimento',
    aliases: ['google sheets', 'google docs'],
  },
  {
    id: 'sales',
    label: 'Vendas',
    category: 'Suporte e atendimento',
    aliases: ['prospeccao', 'cross selling', 'cross-selling'],
  },
  {
    id: 'english',
    label: 'Inglês',
    category: 'Suporte e atendimento',
    aliases: ['english', 'ingles fluente', 'ingles avancado'],
  },
  {
    id: 'spanish',
    label: 'Espanhol',
    category: 'Suporte e atendimento',
    aliases: ['spanish', 'espanhol fluente'],
  },
]

// Normalização para comparação: sem acentos e em minúsculas, para
// "Currículo", "curriculo" e "CURRÍCULO" casarem. É a base de quase toda
// busca/comparação textual do app.
export function normalizeText(value: unknown): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Um apelido só conta quando aparece como termo próprio, nunca colado em
// outra palavra: "java" não pode casar dentro de "javascript", nem "sql"
// dentro de "mysql", nem "js" dentro de "react.js". Pontos e símbolos
// fazem parte do termo (node.js, c#).
function aliasPattern(alias: string): RegExp {
  const normalized = normalizeText(alias).trim()
  return new RegExp(
    `(?<![a-z0-9.])${escapeRegExp(normalized)}(?![a-z0-9])`,
  )
}

// Expressões de busca pré-compiladas uma única vez na carga do módulo:
// extractSkills roda para cada vaga de cada busca, então compilar a regex
// na hora sairia caro.
const skillMatchers = SKILLS.map((skill) => ({
  id: skill.id,
  patterns: [skill.label, skill.id.replaceAll('-', ' '), ...skill.aliases].map(
    aliasPattern,
  ),
}))

const skillById = new Map(SKILLS.map((skill) => [skill.id, skill]))

// Rótulo de exibição; habilidade digitada livremente pela pessoa (fora do
// dicionário) é exibida como foi digitada.
export function getSkillLabel(skillId: SkillId): string {
  return skillById.get(skillId)?.label ?? skillId
}

// Converte um nome digitado pela pessoa ("React.js", "node", "JS") no id
// canônico da habilidade, ou devolve null quando não é conhecida.
export function normalizeSkillName(name: unknown): SkillId | null {
  const normalized = normalizeText(name).trim()
  if (!normalized) return null

  for (const skill of SKILLS) {
    const names = [skill.id, skill.label, ...skill.aliases]
    if (names.some((candidate) => normalizeText(candidate) === normalized)) {
      return skill.id
    }
  }

  return null
}

// Habilidades compostas absorvem a habilidade simples contida no nome,
// para a vaga não contar duas vezes a mesma exigência ("React Native"
// não é "React" + "React Native"; "Tailwind CSS" não é "CSS" à parte).
const ABSORBED_SKILLS: Record<string, SkillId[]> = {
  'react-native': ['react'],
  tailwind: ['css'],
  sqlserver: ['sql'],
}

// Extrai os ids das habilidades mencionadas em um texto livre (descrição
// da vaga, anotações etc.), sem repetir e na ordem do dicionário.
export function extractSkills(text: unknown): SkillId[] {
  const normalized = normalizeText(text)
  if (!normalized.trim()) return []

  const found = skillMatchers
    .filter((matcher) =>
      matcher.patterns.some((pattern) => pattern.test(normalized)),
    )
    .map((matcher) => matcher.id)

  const absorbed = new Set(
    found.flatMap((skillId) => ABSORBED_SKILLS[skillId] ?? []),
  )
  return found.filter((skillId) => !absorbed.has(skillId))
}
