// Tipos centrais do Match Vagas (etapas 1 a 4 da migração para
// TypeScript).
//
// Este arquivo é o vocabulário comum dos módulos convertidos: vaga,
// perfil, compatibilidade, fontes, candidaturas, currículo, abas,
// acessibilidade, backup e alerta de vagas novas têm um formato só,
// descrito aqui, em vez de cada módulo inventar o seu. Com a interface
// (App.tsx/main.tsx) convertida na etapa 4, quem chama o domínio é
// conferido pelo compilador — mesmo assim, as validações em tempo de
// execução (ex.: normalizeJob descartar item inválido,
// score null sem dados, isValidApplication conferir o que veio do
// localStorage) continuam existindo e não devem ser removidas achando
// que "o tipo garante". Dado que entra de fora (localStorage, arquivo,
// importação) é `unknown` até passar pela validação do módulo dono
// dele.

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

// As fontes de vagas consultadas em cada busca (jobSearch.ts): os feeds
// públicos e 'empresas', as páginas oficiais de carreiras de empresas
// brasileiras consultadas via api/companies.ts.
export type JobSourceId =
  | 'empresas'
  | 'freelance99'
  | 'freelanceGuru'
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
  // Projeto freelance (99Freelas, Guru) ou vaga de emprego. Ausente = vaga,
  // para registros e fontes antigas continuarem válidos sem migração.
  kind?: 'vaga' | 'freelance'
  // Só freelance: orçamento declarado no anúncio (ou "a combinar" —
  // a plataforma omite o valor do cliente), tempo restante para
  // propostas e quantas propostas o projeto já recebeu.
  budgetText?: string
  deadlineText?: string
  proposalsCount?: number | null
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
  | 'screening'
  | 'test'
  | 'interview'
  | 'answered'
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

// --- Abas (tabs.ts) ---

// Áreas principais do app, na ordem do fluxo; o id é o que vai no hash
// da URL, então renomear um id quebra links já compartilhados.
export type TabId = 'buscar' | 'perfil' | 'candidaturas' | 'acompanhamento'

export interface Tab {
  id: TabId
  label: string
}

// --- Acessibilidade (accessibility.ts) ---

// Preferências de acessibilidade como salvas no navegador. `fontScale`
// é um dos degraus de FONT_SCALE_STEPS; a validação em
// parseAccessibilityPreferences garante isso para dado externo.
export interface AccessibilityPreferences {
  fontScale: number
  highContrast: boolean
  reduceMotion: boolean
  highlightInteractive: boolean
  colorblindPalette: boolean
  focusMode: boolean
}

// --- Alerta de vagas novas (careerTools.ts) ---

// Estado do alerta "Nova": identidades (link na fonte) das vagas já
// vistas e quando foi a última visita. `initialized` separa a primeira
// visita — em que nada é marcado como novo — das seguintes.
export interface SeenJobsState {
  seenIds: string[]
  lastVisitAt: string | null
  initialized: boolean
}

// --- Backup (backup.ts) ---

// Currículo dentro do backup: metadados sempre, conteúdo em base64 só
// quando o arquivo foi incluído (`fileIncluded`). Na restauração,
// `dataBase64` é null quando o backup guardou só os metadados.
export interface BackupResume {
  meta: ResumeMeta
  fileIncluded: boolean
  dataBase64?: string
}

export interface RestoredResume {
  meta: ResumeMeta
  dataBase64: string | null
}

// Arquivo de backup exportado (formato versionado para importações
// futuras saberem o que estão lendo).
export interface BackupFile {
  format: string
  version: number
  app: string
  exportedAt: string
  applications: Application[]
  profile: Profile
  resume: BackupResume | null
}

// Resumo mostrado para a pessoa confirmar antes de restaurar.
export interface BackupSummary {
  applications: number
  discardedApplications: number
  skills: number
  desiredRoles: number
  hasLinkedin: boolean
  resumeName: string | null
  resumeFileIncluded: boolean
  resumeDiscarded: boolean
}

// Resultado de parseBackup: dados validados e prontos para restaurar,
// com a contagem do que foi descartado por estar inválido.
export interface ParsedBackup {
  exportedAt: string | null
  applications: Application[]
  discardedApplications: number
  profile: Profile
  resume: RestoredResume | null
  resumeDiscarded: boolean
  summary: BackupSummary
}
