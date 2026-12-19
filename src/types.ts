// Tipos centrais do Match Vagas (etapa 1 da migração para TypeScript).
//
// Este arquivo é o vocabulário comum do núcleo já convertido
// (skills.ts, match.ts, ranking.ts e jobSearch.ts): vaga, perfil,
// compatibilidade e fontes têm um formato só, descrito aqui, em vez de
// cada módulo inventar o seu. Os módulos ainda em JavaScript (App.jsx,
// profile.js, applications.js etc.) continuam funcionando sem tipos
// nesta etapa e serão convertidos nas próximas — até lá, quem chama o
// núcleo a partir de JavaScript não é conferido pelo compilador, por
// isso as validações em tempo de execução (ex.: normalizeJob descartar
// item inválido, score null sem dados) continuam existindo e não devem
// ser removidas achando que "o tipo garante".

// Id estável de uma habilidade do dicionário (skills.ts). É gravado no
// perfil salvo no navegador, então renomear um id órfã habilidades já
// salvas. Habilidades digitadas livremente pela pessoa, fora do
// dicionário, também circulam como SkillId (o texto como foi digitado).
export type SkillId = string

export interface Skill {
  id: SkillId
  label: string
  category: string
  aliases: string[]
}

// Perfil da pessoa para fins de compatibilidade. O perfil completo
// salvo no navegador (profile.js) também guarda a URL do LinkedIn;
// aqui só entra o que o cálculo de compatibilidade e as sugestões usam.
export interface Profile {
  skills: SkillId[]
  desiredRoles: string[]
  linkedinUrl?: string
}

// Faixas de compatibilidade. 'unknown' é o caso sem dados para
// comparar: a interface mostra "sem dados" em vez de uma nota inventada.
export type MatchLevel = 'high' | 'medium' | 'low' | 'unknown'

// Resultado de matchJob: rótulos para exibição (have/missing/required)
// e os ids correspondentes (haveIds/missingIds/requiredIds), porque o
// plano de estudos e as vagas relacionadas trabalham com ids estáveis
// e a tela com os rótulos. score é null quando nenhuma habilidade é
// reconhecida na vaga.
export interface MatchResult {
  score: number | null
  level: MatchLevel
  have: string[]
  missing: string[]
  required: string[]
  haveIds: SkillId[]
  missingIds: SkillId[]
  requiredIds: SkillId[]
  roleBonus: boolean
}

// As 11 fontes de vagas consultadas em cada busca (jobSearch.ts).
export type JobSourceId =
  | 'arbeitnow'
  | 'remoteok'
  | 'jobicy'
  | 'remotejobs'
  | 'weworkremotely'
  | 'adzuna'
  | 'remotive'
  | 'himalayas'
  | 'workingnomads'
  | 'hackernews'
  | 'jobspresso'

// Modelo único de vaga do app: todo adaptador de fonte passa por
// normalizeJob (jobSearch.ts) e devolve este formato, para o restante
// do app nunca precisar saber de onde a vaga veio. Salário ausente ou
// inválido é null ("não informado"), nunca zero. `searchText` é a
// descrição em texto puro, só para busca textual e compatibilidade —
// nunca é exibida, para nenhum HTML da fonte ser renderizado.
export interface Job {
  id: string
  title: string
  company: string
  location: string
  remote: boolean
  tags: string[]
  jobType: string
  postedAt: string
  expiresAt: string
  searchText: string
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string
  salaryPeriod: 'month' | 'year'
  salaryText: string
  sourceId: JobSourceId
  sourceName: string
  sourceUrl: string
  // Preenchido pelo agrupamento de duplicadas (jobFilters.js): a mesma
  // vaga publicada em outras fontes, como links "também em".
  alsoOn?: { sourceName: string; sourceUrl: string }[]
}

// Status de uma fonte ao fim de uma busca: falha de uma fonte não
// derruba a busca, então cada uma reporta 'loaded' com quantas vagas
// casaram ou 'error' com a mensagem para a interface avisar.
export interface JobSourceStatus {
  id: JobSourceId
  name: string
  website: string
  status: 'loaded' | 'error'
  count: number
  error?: string
}

export interface SearchJobsResult {
  jobs: Job[]
  sources: JobSourceStatus[]
}
