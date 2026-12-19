// Tipos centrais do Match Vagas (etapas 1 e 2 da migração para
// TypeScript).
//
// Este arquivo é o vocabulário comum dos módulos já convertidos: vaga,
// perfil, compatibilidade, fontes, candidaturas e currículo têm um
// formato só, descrito aqui, em vez de cada módulo inventar o seu. A
// interface (App.jsx/main.jsx) e as funções serverless (api/) continuam
// em JavaScript nesta etapa e serão convertidas nas próximas — até lá,
// quem chama o domínio a partir de JavaScript não é conferido pelo
// compilador, por isso as validações em tempo de execução (ex.:
// normalizeJob descartar item inválido, score null sem dados,
// isValidApplication conferir o que veio do localStorage) continuam
// existindo e não devem ser removidas achando que "o tipo garante".
// Dado que entra de fora (localStorage, arquivo, importação) é
// `unknown` até passar pela validação do módulo dono dele.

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

// Perfil da pessoa, como salvo no navegador (profile.ts): habilidades
// confirmadas (ids canônicos ou texto digitado), cargos desejados e a
// URL do LinkedIn já normalizada ('' quando não informada/inválida).
export interface Profile {
  skills: SkillId[]
  desiredRoles: string[]
  linkedinUrl: string
}

// Entrada de createProfile: qualquer campo pode faltar ou vir de uma
// importação ainda não conferida; a normalização é quem garante o
// formato final de Profile.
export interface ProfileInput {
  skills?: unknown
  desiredRoles?: unknown
  linkedinUrl?: unknown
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
  // Preenchido pelo agrupamento de duplicadas (jobFilters.ts): a mesma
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

// --- Candidaturas (applications.ts) ---

// Etapas do acompanhamento de uma candidatura, na ordem do funil.
export type ApplicationStatusId =
  | 'saved'
  | 'applied'
  | 'interview'
  | 'offer'
  | 'closed'

export interface ApplicationStatus {
  id: ApplicationStatusId
  label: string
}

// Linha do tempo da candidatura: criação, mudança de status e anotação
// manual. `from`/`to` só existem em evento de status (e no de criação,
// que registra o status inicial); `text` só em anotação.
export type TimelineEventType = 'created' | 'status' | 'note'

export interface TimelineEvent {
  id: string
  type: TimelineEventType
  at: string
  text?: string
  from?: ApplicationStatusId
  to?: ApplicationStatusId
}

// Referência ao currículo usado numa candidatura: só nome e data do
// anexo — o arquivo em si fica apenas no perfil (IndexedDB).
export interface ResumeReference {
  name: string
  attachedAt: string
}

// Candidatura acompanhada, como salva no navegador. Campos opcionais
// são de versões mais novas do app: registro antigo sem eles continua
// válido (ver isValidApplication).
export interface Application {
  id: string
  title: string
  company: string
  status: ApplicationStatusId
  appliedAt: string
  url: string
  notes: string
  description?: string
  resume?: ResumeReference
  events?: TimelineEvent[]
  createdAt: string
  updatedAt: string
}

// --- Currículo (resume.ts) ---

// Formatos de currículo aceitos para anexo e leitura local.
export type ResumeFormatId = 'pdf' | 'docx' | 'odt' | 'rtf' | 'txt'

// Metadados do currículo anexado ao perfil. `format`/`type` faltam em
// registros antigos (só PDF) e continuam válidos sem eles.
export interface ResumeMeta {
  name: string
  size: number
  type?: string
  format?: ResumeFormatId
  attachedAt: string
}

// Arquivo escolhido pela pessoa, no formato mínimo que a validação e a
// leitura usam. Um File do navegador satisfaz este tipo; os testes
// montam objetos simples com os mesmos campos.
export interface ResumeFileLike {
  name?: unknown
  type?: unknown
  size?: unknown
}
