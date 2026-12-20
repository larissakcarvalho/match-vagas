// Interface do Match Vagas (React, página única, 4 abas).
//
// Organização de propósito: este arquivo cuida só de tela e estado. Toda a
// regra de negócio mora em módulos puros ao lado (jobSearch, match,
// applications, profile, backup...), testáveis em Node sem navegador; aqui
// a gente chama essas funções e mostra o resultado. Não há servidor de
// dados nem conta: candidaturas/perfil/preferências ficam no localStorage e
// o currículo no IndexedDB, tudo neste navegador. As únicas chamadas de
// rede são a busca de vagas nas fontes públicas (jobSearch.ts + api/).
//
// Abas: Buscar vagas · Meu perfil · Candidaturas · Acompanhamento
// (tabs.ts cuida do hash da URL e da navegação por teclado).
import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent,
  ReactNode,
} from 'react'
import type {
  AccessibilityPreferences,
  Application,
  ApplicationStatusId,
  Job,
  JobSourceStatus,
  MatchResult,
  ParsedBackup,
  Profile,
  SkillId,
  TabId,
} from './types.ts'
import {
  addApplicationNote,
  appendApplicationEvent,
  APPLICATION_STATUSES,
  changeApplicationStatus,
  createApplication,
  createTimelineEvent,
  ensureApplicationEvents,
  filterApplications,
  getDashboardStats,
  loadApplications,
  saveApplications,
} from './applications.ts'
import { JOB_SOURCE_NAMES, searchJobs } from './jobSearch.ts'
import {
  getProfileSkillLabel,
  loadProfile,
  parseProfileList,
  saveProfile,
} from './profile.ts'
import { MATCH_LEVELS, matchJob } from './match.ts'
import {
  countHighMatches,
  filterByMinScore,
  MIN_SCORE_OPTIONS,
  sortByMatchScore,
} from './ranking.ts'
import {
  normalizeLinkedInUrl,
  parseLinkedInImportFiles,
  suggestFromLinkedInImport,
} from './linkedin.ts'
import type { LinkedInSuggestions } from './linkedin.ts'
import {
  createResumeMeta,
  createResumeReference,
  formatFileSize,
  MAX_RESUME_SIZE_BYTES,
  RESUME_ACCEPT,
  RESUME_FORMAT_LABELS,
  suggestSkillsFromText,
} from './resume.ts'
import { extractResumeText } from './resumeText.ts'
import {
  deleteResumeFile,
  loadResumeFile,
  saveResumeFile,
} from './resumeStorage.ts'
import type { StoredResumeFile } from './resumeStorage.ts'
import { getSkillLabel, SKILLS } from './skills.ts'
import { suggestSearchTags } from './searchTags.ts'
import { decideAutoSearch } from './autoSearch.ts'
import type { AutoSearchTrigger } from './autoSearch.ts'
import { DEFAULT_TAB, hashForTab, nextTabId, tabFromHash, TABS } from './tabs.ts'
import {
  CHUNK_RELOAD_FLAG,
  clearSessionFlag,
  decideChunkRecovery,
  friendlyFileErrorMessage,
  PENDING_RESUME_READ_FLAG,
  readSessionFlag,
  writeSessionFlag,
} from './chunkReload.ts'
import { partitionRelatedJobs } from './relatedJobs.ts'
import {
  buildStudyPlan,
  parseStudyPlanSnapshot,
  serializeStudyPlanSnapshot,
  STUDY_PLAN_STORAGE_KEY,
  summarizeStudyMatches,
} from './studyPlan.ts'
import {
  describeCompareSelection,
  pruneCompareSelection,
  toggleCompareSelection,
} from './compare.ts'
import {
  getSearchStats,
  getStaleApplications,
} from './applicationInsights.ts'
import type { StaleApplication } from './applicationInsights.ts'
import {
  classifyJobModality,
  filterJobs,
  formatSalary,
  groupDuplicateJobs,
  MODALITY_LABELS,
  MODALITY_OPTIONS,
} from './jobFilters.ts'
import type { ModalityFilter } from './jobFilters.ts'
import {
  backupFileName,
  base64ToBytes,
  bytesToBase64,
  createBackup,
  parseBackup,
  serializeBackup,
} from './backup.ts'
import {
  applicationsCsvFileName,
  applicationsToCsv,
  buildCoverLetter,
  buildInterviewPrep,
  getWeeklyGoalProgress,
  jobIdentity,
  loadSeenJobsState,
  loadWeeklyGoal,
  markNewJobs,
  saveSeenJobsState,
  saveWeeklyGoal,
} from './careerTools.ts'
import type { InterviewPrep } from './careerTools.ts'
import {
  defaultAccessibilityPreferences,
  loadAccessibilityPreferences,
  saveAccessibilityPreferences,
  stepFontScale,
} from './accessibility.ts'
import {
  JOB_ALERT_THRESHOLDS,
  loadJobAlertPreferences,
  saveJobAlertPreferences,
  selectNewCompatibleJobs,
} from './jobAlerts.ts'
import type { JobAlertPreferences } from './jobAlerts.ts'
import { explainMatch } from './matchExplanation.ts'
import { encodePublicProfile } from './publicProfile.ts'
import {
  COURSE_PLAN_STORAGE_KEY,
  LOCAL_AI_DOWNLOAD_MB,
  LOCAL_AI_MODEL_NAME,
  addCourseToPlan,
  buildCoverLetterPrompt,
  buildJobAnalysisPrompt,
  buildResumeExtractionPrompt,
  buildSearchSuggestionsPrompt,
  cleanAiOutput,
  detectLocalAiSupport,
  parseCoursePlan,
  parseExtractedResumeProfile,
  parseSearchSuggestions,
  recommendCoursesForGaps,
} from './localAi.ts'
import type {
  CourseRecommendation,
  ExtractedResumeProfile,
  LocalAiSupport,
  SearchSuggestion,
} from './localAi.ts'
import type { LocalAiProgress } from './localAiEngine.ts'
import './App.css'

// Tipos só da tela: o formulário de candidatura, o painel de ferramentas
// (carta/entrevista), o aviso com ação e a exclusão aguardando desfazer.
// O vocabulário do domínio (vaga, perfil, candidatura...) mora em
// types.ts; aqui ficam só os formatos que nascem e morrem na interface.
interface ApplicationFormState {
  title: string
  company: string
  status: ApplicationStatusId
  appliedAt: string
  url: string
  description: string
  notes: string
}

type ToolPanel =
  | {
      type: 'cover'
      title: string
      subtitle: string
      job: { title: string; company?: string; searchText?: string; tags?: string[] }
      match: MatchResult | null | undefined
    }
  | { type: 'interview'; title: string; subtitle: string; prep: InterviewPrep }
  | {
      type: 'analysis'
      title: string
      subtitle: string
      job: Job
      match: MatchResult | null | undefined
    }

interface AppNotice {
  message: string
  actionLabel: string
  actionTab: TabId
}

interface DeletedApplication {
  application: Application
  index: number
}

// Filtros rápidos da lista de candidaturas (agrupam os status de
// applications.ts: "Enviadas" é só applied, "Encerradas" é closed etc.).
const FILTERS: { id: 'all' | ApplicationStatusId; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'saved', label: 'Para me candidatar' },
  { id: 'applied', label: 'Enviadas' },
  { id: 'screening', label: 'Em análise' },
  { id: 'test', label: 'Testes' },
  { id: 'interview', label: 'Entrevistas' },
  { id: 'answered', label: 'Respostas' },
  { id: 'offer', label: 'Ofertas' },
  { id: 'closed', label: 'Encerradas' },
]

const EMPTY_FORM: ApplicationFormState = {
  title: '',
  company: '',
  status: 'saved',
  appliedAt: '',
  url: '',
  description: '',
  notes: '',
}

const MAX_DESCRIPTION_LENGTH = 5000

// Estado inicial das candidaturas: se o armazenamento estiver inacessível
// ou corrompido, o app abre mesmo assim (lista vazia, sem persistir) e avisa
// — nunca sobrescreve dado salvo que não conseguiu ler.
function getInitialState(): {
  applications: Application[]
  persistenceMessage: string
  canPersist: boolean
} {
  try {
    return {
      applications: loadApplications(),
      persistenceMessage: 'Salvo automaticamente neste navegador',
      canPersist: true,
    }
  } catch (error) {
    return {
      applications: [] as Application[],
      persistenceMessage:
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar os dados deste navegador.',
      canPersist: false,
    }
  }
}

// Ícones decorativos em SVG inline (sem biblioteca): aria-hidden porque o
// significado está sempre no texto/aria-label do botão que os contém.
type IconName =
  | 'briefcase'
  | 'plus'
  | 'search'
  | 'clock'
  | 'message'
  | 'award'
  | 'external'
  | 'edit'
  | 'trash'
  | 'close'
  | 'accessibility'
  | 'file'

function Icon({ name }: { name: IconName }) {
  const shapes: Record<IconName, ReactNode> = {
    briefcase: (
      <>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" />
      </>
    ),
    plus: <path d="M12 5v14m-7-7h14" />,
    search: (
      <>
        <circle cx="10.8" cy="10.8" r="6.8" />
        <path d="m16 16 4.5 4.5" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    message: (
      <>
        <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 20 11.5Z" />
        <path d="M8 11h8M8 14h5" />
      </>
    ),
    award: (
      <>
        <circle cx="12" cy="8" r="5" />
        <path d="m8.5 12-1 9 4.5-2.5 4.5 2.5-1-9" />
      </>
    ),
    external: (
      <>
        <path d="M14 4h6v6M20 4l-9 9" />
        <path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
      </>
    ),
    edit: (
      <>
        <path d="m15 5 4 4M4 20l4.2-.8L19 8.4a2.1 2.1 0 0 0-3-3L5.2 16.2 4 20Z" />
      </>
    ),
    trash: (
      <>
        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3" />
      </>
    ),
    close: <path d="m6 6 12 12M18 6 6 18" />,
    // Pessoa de braços abertos: símbolo desenhado no mesmo traço dos
    // outros ícones, em vez de emoji (que muda de aparelho para aparelho).
    accessibility: (
      <>
        <circle cx="12" cy="4.5" r="2" />
        <path d="M3.5 9.5h17M12 9.5v5m0 0-3.2 6.5M12 14.5l3.2 6.5" />
      </>
    ),
    file: (
      <>
        <path d="M6 2h8l5 5v15H6z" />
        <path d="M14 2v5h5M9 13h6M9 17h6" />
      </>
    ),
  }

  return (
    <svg
      aria-hidden="true"
      className="icon"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {shapes[name]}
    </svg>
  )
}

// Data só-dia (AAAA-MM-DD) é interpretada em horário local para não voltar
// um dia em fusos negativos; data de vaga (ISO completo da fonte) é exibida
// em UTC para bater com o dia que a fonte anunciou.
function formatDate(value: string | null | undefined) {
  if (!value) return ''

  const date = new Date(value.includes('T') ? value : `${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''

  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function formatJobDate(value: string | null | undefined) {
  if (!value) return 'Data não informada'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Data não informada'

  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: IconName
  label: string
  value: ReactNode
  tone: string
}) {
  return (
    <article className={`stat-card stat-${tone}`}>
      <div className="stat-topline">
        <span className="stat-icon">
          <Icon name={icon} />
        </span>
        <span className="stat-label">{label}</span>
      </div>
      <strong className="stat-value">{value}</strong>
    </article>
  )
}

// Selo de compatibilidade: símbolo + texto + nota, nunca só cor — quem não
// distingue cores (ou usa leitor de tela) recebe a mesma informação. Sem
// habilidades reconhecidas na vaga, diz "sem dados" em vez de inventar nota.
function MatchBadge({ match }: { match: MatchResult | null | undefined }) {
  if (!match) return null

  // Sem nota (ou nível "unknown", que só existe sem nota) não há selo de
  // nível para mostrar: a tela diz que faltam dados, sem inventar nota.
  if (match.score === null || match.level === 'unknown') {
    return (
      <p className="match-badge match-unknown">
        Sem dados para comparar com seu perfil
      </p>
    )
  }

  const levelLabel = {
    high: 'Alta compatibilidade',
    medium: 'Compatibilidade média',
    low: 'Baixa compatibilidade',
  }[match.level]
  const levelSymbol = { high: '★', medium: '◐', low: '○' }[match.level]

  return (
    <div className="match-summary">
      <p className={`match-badge match-${match.level}`}>
        <span aria-hidden="true">{levelSymbol} </span>
        {levelLabel}: {match.score}% compatível com seu perfil
      </p>
      {match.have.length > 0 && (
        <p className="match-details">
          <strong>Você tem:</strong> {match.have.join(', ')}
        </p>
      )}
      {match.missing.length > 0 && (
        <p className="match-details">
          <strong>Falta:</strong> {match.missing.join(', ')}
        </p>
      )}
      {(() => {
        const explanation = explainMatch(match)
        if (!explanation) return null
        return (
          <details className="match-explanation">
            <summary>Por que {match.score}%?</summary>
            <p>{explanation.summary}</p>
            {explanation.positives.length > 0 && (
              <ul>
                {explanation.positives.map((item) => (
                  <li key={item}>✓ {item}</li>
                ))}
              </ul>
            )}
            {explanation.gaps.length > 0 && (
              <>
                <ul>
                  {explanation.gaps.map((item) => (
                    <li key={item}>○ {item}</li>
                  ))}
                </ul>
                <p>
                  Essas lacunas entram no seu{' '}
                  <a href="#acompanhamento">plano de estudos</a>.
                </p>
              </>
            )}
          </details>
        )
      })()}
    </div>
  )
}

// Controles de ordenação/filtro por compatibilidade, compartilhados entre
// resultados da busca e candidaturas (idPrefix evita id duplicado no DOM).
// O resumo usa aria-live para anunciar quantos itens o filtro escondeu.
function MatchControls({
  idPrefix,
  sort,
  onSortChange,
  sortOptions,
  minScore,
  onMinScoreChange,
  highCount,
  highLabel,
  hiddenCount,
  onClearMinScore,
}: {
  idPrefix: string
  sort: string
  onSortChange: (value: string) => void
  sortOptions: { value: string; label: string }[]
  minScore: number
  onMinScoreChange: (value: number) => void
  highCount: number
  highLabel: string
  hiddenCount: number
  onClearMinScore: () => void
}) {
  return (
    <div className="match-controls">
      <label className="match-control-field" htmlFor={`${idPrefix}-sort`}>
        <span>Ordenar por</span>
        <select
          id={`${idPrefix}-sort`}
          onChange={(event) => onSortChange(event.target.value)}
          value={sort}
        >
          {sortOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <label className="match-control-field" htmlFor={`${idPrefix}-min-score`}>
        <span>Compatibilidade mínima</span>
        <select
          id={`${idPrefix}-min-score`}
          onChange={(event) => onMinScoreChange(Number(event.target.value))}
          value={minScore}
        >
          {MIN_SCORE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <p aria-live="polite" className="match-controls-summary">
        <strong>{highCount}</strong> {highLabel}
        {hiddenCount > 0 && (
          <>
            {' · '}
            {hiddenCount}{' '}
            {hiddenCount === 1 ? 'item escondido' : 'itens escondidos'} pelo
            filtro de compatibilidade.{' '}
            <button
              className="match-clear-filter"
              onClick={onClearMinScore}
              type="button"
            >
              Limpar filtro
            </button>
          </>
        )}
      </p>
    </div>
  )
}

// Cartão de uma vaga da busca. Links externos abrem em nova aba com
// rel="noopener noreferrer"; `alsoOn` são as outras fontes da mesma vaga
// (duplicadas agrupadas); as tags são limitadas a 4 para o cartão não virar
// uma parede de selos — a compatibilidade usa a descrição completa, não só
// as tags exibidas.
// Bloco padrão da IA local: explica modelo, tamanho, privacidade e
// mostra progresso/cancelar/erro. Usado na carta, na análise, na
// leitura de currículo e nas sugestões de busca.
function LocalAiStatus({
  busy,
  progress,
  error,
  onCancel,
}: {
  busy: boolean
  progress: LocalAiProgress | null
  error: string
  onCancel: () => void
}) {
  return (
    <div className="local-ai-status">
      <p>
        <strong>IA local ({LOCAL_AI_MODEL_NAME}):</strong> roda só neste
        aparelho, sem custo e sem chave. Na primeira vez baixa cerca de{' '}
        {LOCAL_AI_DOWNLOAD_MB} MB e depois fica em cache no navegador.
        Seu currículo, perfil e vaga não saem daqui. Modelo pequeno pode
        errar — revise antes de usar.
      </p>
      {busy && progress && (
        <div aria-live="polite" role="status">
          <p>{progress.message}</p>
          {progress.phase === 'downloading' && (
            <progress max={100} value={progress.percent}>
              {progress.percent}%
            </progress>
          )}
          <button className="text-button" onClick={onCancel} type="button">
            Cancelar geração
          </button>
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function JobResultCard({
  job,
  match,
  suggestionReasons = [],
  onTrack,
  isNew = false,
  onCoverLetter,
  onAnalyzeJob,
  compareSelected = false,
  compareCount = 0,
  onToggleCompare,
}: {
  job: Job
  match: MatchResult | null | undefined
  suggestionReasons?: string[]
  onTrack: (job: Job) => void
  isNew?: boolean
  onCoverLetter: (job: Job, match: MatchResult | null | undefined) => void
  onAnalyzeJob: (job: Job, match: MatchResult | null | undefined) => void
  compareSelected?: boolean
  compareCount?: number
  onToggleCompare: (job: Job) => void
}) {
  return (
    <article className="job-result-card">
      <div className="job-result-topline">
        <a
          className="job-source"
          href={job.sourceUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          {job.sourceName}
          <Icon name="external" />
        </a>
        <time dateTime={job.postedAt}>{formatJobDate(job.postedAt)}</time>
      </div>
      <h3>
        {job.title}
        {job.kind === 'freelance' && (
          <span className="job-freelance-badge">Freelance</span>
        )}
        {isNew && <span className="job-new-badge">Nova</span>}
      </h3>
      <p className="job-company">{job.company}</p>
      <div className="job-result-details">
        <span>{job.location}</span>
        <span className="job-tag">
          {MODALITY_LABELS[classifyJobModality(job)]}
        </span>
        {job.jobType && <span className="job-tag">{job.jobType}</span>}
        {formatSalary(job) && (
          <span className="job-tag job-salary">{formatSalary(job)}</span>
        )}
        {job.kind === 'freelance' && job.budgetText && (
          <span className="job-tag job-salary">{job.budgetText}</span>
        )}
        {job.kind === 'freelance' && job.deadlineText && (
          <span className="job-tag">{job.deadlineText}</span>
        )}
        {job.kind === 'freelance' && job.proposalsCount !== null && job.proposalsCount !== undefined && (
          <span className="job-tag">
            {job.proposalsCount}{' '}
            {job.proposalsCount === 1 ? 'proposta' : 'propostas'}
          </span>
        )}
      </div>
      {job.alsoOn && job.alsoOn.length > 0 && (
        <p className="job-also-on">
          Também em:{' '}
          {job.alsoOn.map((other, index) => (
            <span key={other.sourceUrl}>
              {index > 0 && ', '}
              <a href={other.sourceUrl} rel="noopener noreferrer" target="_blank">
                {other.sourceName}
              </a>
            </span>
          ))}
        </p>
      )}
      {job.tags.length > 0 && (
        <div aria-label="Competências" className="job-tags">
          {job.tags.slice(0, 4).map((tag) => (
            <span className="job-tag" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      )}
      <MatchBadge match={match} />
      {suggestionReasons.length > 0 && (
        <p className="suggestion-reasons">
          <strong>Por que pode interessar:</strong>{' '}
          {suggestionReasons.join(' · ')}
        </p>
      )}
      <div className="job-result-actions">
        <a
          className="job-open-link"
          href={job.sourceUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          {job.kind === 'freelance'
            ? `Ver projeto e enviar proposta no ${job.sourceName}`
            : `Ver vaga no ${job.sourceName}`}
          <Icon name="external" />
        </a>
        <button
          className="job-track-button"
          onClick={() => onTrack(job)}
          type="button"
        >
          <Icon name="plus" />
          Acompanhar
        </button>
        {job.kind !== 'freelance' && (
          <button
            className="job-secondary-button"
            onClick={() => onCoverLetter(job, match)}
            type="button"
          >
            Carta de apresentação
          </button>
        )}
        <button
          className="job-secondary-button"
          onClick={() => onAnalyzeJob(job, match)}
          type="button"
        >
          Analisar com IA local
        </button>
        <button
          aria-pressed={compareSelected}
          className={`job-secondary-button ${compareSelected ? 'compare-selected' : ''}`}
          onClick={() => onToggleCompare(job)}
          type="button"
        >
          {compareSelected
            ? `Na comparação ✓ (${compareCount}/3)`
            : 'Comparar'}
        </button>
      </div>
    </article>
  )
}

// Cartão de uma candidatura acompanhada: status, compatibilidade, descrição
// e linha do tempo recolhíveis (<details> nativo, acessível por teclado) e
// ações rápidas. O texto da anotação é estado local do cartão para digitar
// num cartão não re-renderizar a lista inteira a cada tecla.
function ApplicationCard({
  application,
  match,
  stale,
  onEdit,
  onDelete,
  onQuickStatus,
  onCoverLetter,
  onInterviewPrep,
  onAddNote,
}: {
  application: Application
  match: MatchResult | null | undefined
  stale: StaleApplication | undefined
  onEdit: (application: Application) => void
  onDelete: (application: Application) => void
  onQuickStatus: (application: Application, status: ApplicationStatusId) => void
  onCoverLetter: (
    application: Application,
    match: MatchResult | null | undefined,
  ) => void
  onInterviewPrep: (
    application: Application,
    match: MatchResult | null | undefined,
  ) => void
  onAddNote: (application: Application, text: string) => void
}) {
  const [noteText, setNoteText] = useState('')
  const timeline = ensureApplicationEvents(application)
  const statusLabel =
    APPLICATION_STATUSES.find((status) => status.id === application.status)
      ?.label ?? 'Status desconhecido'
  const dateLabel = application.appliedAt
    ? `Candidatura em ${formatDate(application.appliedAt)}`
    : `Adicionada em ${formatDate(application.createdAt)}`

  return (
    <article className="application-card">
      <div className="company-mark" aria-hidden="true">
        {application.company.trim().charAt(0).toLocaleUpperCase('pt-BR')}
      </div>
      <div className="application-main">
        <div className="application-heading">
          <div>
            <h3>{application.title}</h3>
            <p className="company-name">{application.company}</p>
          </div>
          <span className={`status-pill status-${application.status}`}>
            {statusLabel}
          </span>
        </div>
        <div className="application-meta">
          <span>
            <Icon name="clock" />
            {dateLabel}
          </span>
          {application.url && (
            <a href={application.url} target="_blank" rel="noreferrer">
              Ver vaga
              <Icon name="external" />
            </a>
          )}
        </div>
        {/* Mudar o status é a ação mais frequente da aba: seletor direto
            no cartão, sem precisar abrir a edição completa. A mudança
            passa pelo mesmo caminho das ações rápidas, então a linha do
            tempo registra a troca igual. */}
        <label className="application-status-control">
          <span>Mudar status</span>
          <select
            aria-label={`Mudar status de ${application.title} na ${application.company}`}
            onChange={(event) =>
              onQuickStatus(application, event.target.value as ApplicationStatusId)
            }
            value={application.status}
          >
            {APPLICATION_STATUSES.map((status) => (
              <option key={status.id} value={status.id}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
        {application.notes && (
          <p className="application-notes">{application.notes}</p>
        )}
        {application.description && (
          <details className="application-description">
            <summary>Descrição da vaga</summary>
            <p>{application.description}</p>
          </details>
        )}
        {application.resume && (
          <p className="application-resume">
            <Icon name="file" />
            Currículo usado: {application.resume.name} (anexado em{' '}
            {formatDate(application.resume.attachedAt)})
          </p>
        )}
        <MatchBadge match={match} />
        <div className="application-tool-actions">
          <button
            className="job-secondary-button"
            onClick={() => onCoverLetter(application, match)}
            type="button"
          >
            Carta de apresentação
          </button>
          <button
            className={`job-secondary-button ${application.status === 'interview' ? 'compare-selected' : ''}`}
            onClick={() => onInterviewPrep(application, match)}
            type="button"
          >
            Preparar entrevista
          </button>
        </div>
        <details className="application-timeline">
          <summary>Linha do tempo ({timeline.length})</summary>
          <ol className="timeline-list">
            {timeline.map((event) => (
              <li key={event.id}>
                <time dateTime={event.at}>{formatDate(event.at)}</time>
                <span>
                  {event.type === 'created' &&
                    'Oportunidade adicionada ao painel.'}
                  {event.type === 'status' &&
                    `Status mudou de ${
                      APPLICATION_STATUSES.find((item) => item.id === event.from)
                        ?.label ?? event.from
                    } para ${
                      APPLICATION_STATUSES.find((item) => item.id === event.to)
                        ?.label ?? event.to
                    }.`}
                  {event.type === 'note' && event.text}
                </span>
              </li>
            ))}
          </ol>
          <form
            className="timeline-note-form"
            onSubmit={(event) => {
              event.preventDefault()
              if (!noteText.trim()) return
              onAddNote(application, noteText)
              setNoteText('')
            }}
          >
            <label className="visually-hidden" htmlFor={`note-${application.id}`}>
              Adicionar anotação à linha do tempo
            </label>
            <input
              id={`note-${application.id}`}
              maxLength={300}
              onChange={(event) => setNoteText(event.target.value)}
              placeholder="Anotar passo: retorno, entrevista marcada..."
              value={noteText}
            />
            <button className="job-secondary-button" type="submit">
              Anotar
            </button>
          </form>
        </details>
        {stale && (
          <div className={`stale-reminder stale-${stale.level}`}>
            <p>
              <Icon name="clock" /> Sem atualização há {stale.days}{' '}
              {stale.days === 1 ? 'dia' : 'dias'} — vale um follow-up ou
              atualizar o status.
            </p>
            <div className="stale-actions">
              {application.status === 'applied' && (
                <button
                  className="stale-action-button"
                  onClick={() => onQuickStatus(application, 'interview')}
                  type="button"
                >
                  Marcar entrevista
                </button>
              )}
              <button
                className="stale-action-button"
                onClick={() => onQuickStatus(application, 'closed')}
                type="button"
              >
                Encerrar processo
              </button>
              <button
                className="stale-action-button"
                onClick={() => onEdit(application)}
                type="button"
              >
                Atualizar
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="application-actions">
        <button
          aria-label={`Editar ${application.title} na ${application.company}`}
          className="icon-button"
          onClick={() => onEdit(application)}
          type="button"
        >
          <Icon name="edit" />
        </button>
        <button
          aria-label={`Excluir ${application.title} na ${application.company}`}
          className="icon-button danger-action"
          onClick={() => onDelete(application)}
          type="button"
        >
          <Icon name="trash" />
        </button>
      </div>
    </article>
  )
}

// Componente principal: concentra o estado da tela e orquestra os módulos.
// Os estados seguem a ordem das áreas: candidaturas, busca de vagas, perfil/
// currículo/LinkedIn/backup, formulário, ferramentas (carta/entrevista/
// comparação), meta semanal, acessibilidade e aba ativa.
function App() {
  // Lido uma única vez: reler o localStorage a cada renderização seria
  // desperdício e poderia trocar a lista no meio de uma edição.
  const [initialState] = useState(getInitialState)
  const [applications, setApplications] = useState(initialState.applications)
  const [persistenceMessage, setPersistenceMessage] = useState(
    initialState.persistenceMessage,
  )
  const [canPersist, setCanPersist] = useState(initialState.canPersist)
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] =
    useState<'all' | ApplicationStatusId>('all')
  const [applicationSort, setApplicationSort] = useState('recent')
  const [applicationMinScore, setApplicationMinScore] = useState(0)
  const [jobSort, setJobSort] = useState('relevance')
  const [jobMinScore, setJobMinScore] = useState(0)
  const [jobModality, setJobModality] = useState<ModalityFilter>('all')
  // Vaga CLT e projeto freelance são buscas diferentes: o filtro separa
  // os dois (padrão: tudo, para a fonte nova não ficar escondida).
  const [jobKind, setJobKind] = useState<'all' | 'vaga' | 'freelance'>('all')
  const [jobMinSalary, setJobMinSalary] = useState('')
  const [dismissedSearchTags, setDismissedSearchTags] = useState<string[]>([])
  const [onlineQuery, setOnlineQuery] = useState('')
  const [onlineLocation, setOnlineLocation] = useState('')
  const [jobResults, setJobResults] = useState<Job[]>([])
  const [jobSources, setJobSources] = useState<JobSourceStatus[]>([])
  const [visibleJobCount, setVisibleJobCount] = useState(20)
  const [visibleRelatedCount, setVisibleRelatedCount] = useState(10)
  // null = segue o padrão (aberto sem filtro de nota, fechado com filtro);
  // true/false = escolha explícita da pessoa no botão mostrar/esconder.
  const [relatedExpandedOverride, setRelatedExpandedOverride] =
    useState<boolean | null>(null)
  const [hasSearched, setHasSearched] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [onlineSearchError, setOnlineSearchError] = useState('')
  const [profile, setProfile] = useState(() => loadProfile())
  const [profileSkillsText, setProfileSkillsText] = useState(() =>
    profile.skills.map(getProfileSkillLabel).join(', '),
  )
  const [profileRolesText, setProfileRolesText] = useState(() =>
    profile.desiredRoles.join(', '),
  )
  const [profileLinkedinText, setProfileLinkedinText] = useState(
    () => profile.linkedinUrl,
  )
  const [profileMessage, setProfileMessage] = useState('')
  const [profileError, setProfileError] = useState('')
  const [resume, setResume] = useState<StoredResumeFile | null>(null)
  const [resumeMessage, setResumeMessage] = useState('')
  const [resumeError, setResumeError] = useState('')
  const [isReadingResume, setIsReadingResume] = useState(false)
  const [showResumeReloadButton, setShowResumeReloadButton] = useState(false)
  const [skillSuggestions, setSkillSuggestions] = useState<SkillId[] | null>(
    null,
  )
  const [selectedSuggestions, setSelectedSuggestions] = useState<SkillId[]>([])
  const [resumeText, setResumeText] = useState('')
  const [linkedinMessage, setLinkedinMessage] = useState('')
  const [linkedinError, setLinkedinError] = useState('')
  const [isReadingLinkedin, setIsReadingLinkedin] = useState(false)
  const [linkedinSuggestions, setLinkedinSuggestions] =
    useState<LinkedInSuggestions | null>(null)
  const [selectedLinkedinSkills, setSelectedLinkedinSkills] = useState<
    SkillId[]
  >([])
  const [selectedLinkedinRoles, setSelectedLinkedinRoles] = useState<string[]>(
    [],
  )
  const [backupMessage, setBackupMessage] = useState('')
  const [backupError, setBackupError] = useState('')
  const [pendingBackup, setPendingBackup] = useState<ParsedBackup | null>(null)
  const [isRestoringBackup, setIsRestoringBackup] = useState(false)
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [formError, setFormError] = useState('')
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  // Número da busca em andamento: se a pessoa disparar outra busca antes de
  // a anterior voltar, a resposta antiga é ignorada (ver runOnlineSearch).
  const searchRequestRef = useRef(0)
  const searchPanelRef = useRef<HTMLElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const autoSearchStartedRef = useRef(false)
  const resumeReadResumedRef = useRef(false)
  const [autoSearchNotice, setAutoSearchNotice] = useState('')
  const seenJobsRef = useRef(loadSeenJobsState())
  const [newJobIds, setNewJobIds] = useState<Set<string>>(() => new Set())
  const [newJobsCount, setNewJobsCount] = useState(0)
  const [jobAlertPrefs, setJobAlertPrefs] = useState<JobAlertPreferences>(
    () => loadJobAlertPreferences(),
  )
  const [publicProfileVisible, setPublicProfileVisible] = useState(false)
  const [publicProfileName, setPublicProfileName] = useState('')
  const [compareIds, setCompareIds] = useState<string[]>([])
  const [compareMessage, setCompareMessage] = useState('')
  const compareSectionRef = useRef<HTMLDivElement | null>(null)
  // Cópia do último plano de estudos calculado: sem ela, recarregar a
  // página apagava o plano até a próxima busca terminar.
  const [initialStudyPlanSnapshot] = useState(() => {
    try {
      return window.localStorage.getItem(STUDY_PLAN_STORAGE_KEY)
    } catch {
      return null
    }
  })
  const [toolPanel, setToolPanel] = useState<ToolPanel | null>(null)
  const [coverLetterText, setCoverLetterText] = useState('')
  // IA local (Qwen2.5-0.5B no navegador): suporte detectado sob demanda,
  // progresso do download/geração e resultados editáveis. Nada é salvo
  // nem aplicado sem a pessoa revisar e aprovar.
  const [aiSupport, setAiSupport] = useState<LocalAiSupport | null>(null)
  const [aiProgress, setAiProgress] = useState<LocalAiProgress | null>(null)
  const [aiBusy, setAiBusy] = useState('')
  const [aiError, setAiError] = useState('')
  const [analysisText, setAnalysisText] = useState('')
  const [extractedProfile, setExtractedProfile] =
    useState<ExtractedResumeProfile | null>(null)
  const [searchSuggestions, setSearchSuggestions] = useState<SearchSuggestion[]>([])
  const [coursePlan, setCoursePlan] = useState<CourseRecommendation[]>(() => {
    try {
      return parseCoursePlan(window.localStorage.getItem(COURSE_PLAN_STORAGE_KEY))
    } catch {
      return []
    }
  })
  const [copyMessage, setCopyMessage] = useState('')
  const toolDialogRef = useRef<HTMLDialogElement | null>(null)
  const [weeklyGoal, setWeeklyGoal] = useState(() => loadWeeklyGoal())
  const [weeklyGoalInput, setWeeklyGoalInput] = useState(() =>
    String(loadWeeklyGoal()),
  )
  const [csvMessage, setCsvMessage] = useState('')
  const [accessibility, setAccessibility] = useState(() =>
    loadAccessibilityPreferences(
      undefined,
      typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    ),
  )
  const [isAccessibilityOpen, setIsAccessibilityOpen] = useState(false)
  // Interface por abas: uma área por vez, hash da URL reflete a aba.
  const [activeTab, setActiveTab] = useState(
    () =>
      (typeof window !== 'undefined' && tabFromHash(window.location.hash)) ||
      DEFAULT_TAB,
  )
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({})
  const [appNotice, setAppNotice] = useState<AppNotice | null>(null)
  // Exclusão com desfazer: guarda a candidatura removida e a posição dela
  // por alguns segundos. Nada muda no armazenamento além da remoção já
  // persistida; desfazer reinsere o registro inteiro (histórico e linha
  // do tempo inclusos) e persiste de novo pelo caminho único.
  const [deletedApplication, setDeletedApplication] =
    useState<DeletedApplication | null>(null)
  const deleteUndoTimerRef = useRef<number | undefined>(undefined)

  // Troca de aba refletindo no hash (link direto e botão voltar funcionam);
  // focusTab devolve o foco para a aba ao navegar pelas setas do teclado.
  function selectTab(
    tabId: TabId,
    { focusTab = false, push = true }: { focusTab?: boolean; push?: boolean } = {},
  ) {
    setActiveTab(tabId)
    if (push && typeof window !== 'undefined') {
      window.history.pushState(null, '', hashForTab(tabId))
    }
    if (focusTab) {
      requestAnimationFrame(() => tabRefs.current[tabId]?.focus())
    }
  }

  // Botão voltar/avançar e links diretos (#perfil, #candidaturas...)
  // trocam de aba; hashes que não são de aba (ex.: #conteudo do
  // "pular para o conteúdo") não mexem na aba ativa.
  useEffect(() => {
    function handleHashChange() {
      const tabId = tabFromHash(window.location.hash)
      if (tabId) setActiveTab(tabId)
    }
    window.addEventListener('hashchange', handleHashChange)
    window.addEventListener('popstate', handleHashChange)
    return () => {
      window.removeEventListener('hashchange', handleHashChange)
      window.removeEventListener('popstate', handleHashChange)
    }
  }, [])

  function handleTabKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    tabId: TabId,
  ) {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) {
      return
    }
    event.preventDefault()
    selectTab(nextTabId(tabId, event.key), { focusTab: true })
  }

  // Preferências de acessibilidade persistem a cada mudança; reduzir
  // animações também vira classe no <html> para valer para a rolagem da
  // página inteira, não só dentro do app.
  useEffect(() => {
    saveAccessibilityPreferences(accessibility)
    document.documentElement.classList.toggle(
      'a11y-reduce-motion',
      accessibility.reduceMotion,
    )
  }, [accessibility])

  function updateAccessibility(patch: Partial<AccessibilityPreferences>) {
    setAccessibility((current) => ({ ...current, ...patch }))
  }

  const accessibilityToggleRef = useRef<HTMLButtonElement | null>(null)

  // Atalho de teclado: "/" foca a busca de vagas (fora de campos de texto).
  useEffect(() => {
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) {
        return
      }
      const target = event.target
      const isTyping =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      if (isTyping) return
      event.preventDefault()
      selectTab('buscar')
      requestAnimationFrame(() => {
        searchPanelRef.current?.scrollIntoView({
          behavior: accessibility.reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        })
        searchInputRef.current?.focus({ preventScroll: true })
      })
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [accessibility.reduceMotion])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (isFormOpen && !dialog.open) dialog.showModal()
    if (!isFormOpen && dialog.open) dialog.close()
  }, [isFormOpen])

  useEffect(() => {
    const dialog = toolDialogRef.current
    if (!dialog) return

    if (toolPanel && !dialog.open) dialog.showModal()
    if (!toolPanel && dialog.open) dialog.close()
  }, [toolPanel])

  useEffect(() => {
    let cancelled = false

    loadResumeFile()
      .then((stored) => {
        if (cancelled || !stored) return
        setResume(stored)
        // A página recarregou para pegar a versão nova do app no meio
        // da leitura do currículo: retoma a leitura do arquivo já
        // anexado para sugerir as habilidades sem ela reanexar nada.
        if (
          readSessionFlag(PENDING_RESUME_READ_FLAG) &&
          !resumeReadResumedRef.current
        ) {
          resumeReadResumedRef.current = true
          clearSessionFlag(PENDING_RESUME_READ_FLAG)
          resumeStoredResumeRead(stored)
        }
      })
      .catch(() => {
        // Sem acesso ao IndexedDB o app continua funcionando; o erro
        // aparece se a pessoa tentar anexar um currículo.
      })

    return () => {
      cancelled = true
    }
    // Só na primeira renderização; resumeStoredResumeRead usa o estado
    // inicial e a retomada é protegida por resumeReadResumedRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Com perfil já salvo, a busca roda uma vez ao abrir o app, com a tag
  // mais relevante já preenchida — a busca fica em destaque no topo.
  useEffect(() => {
    if (autoSearchStartedRef.current) return
    autoSearchStartedRef.current = true
    triggerAutoSearch('initial-load', profile)
    // Só na primeira renderização; triggerAutoSearch usa o perfil inicial.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- Dados derivados (calculados a cada renderização, sem estado) ----
  // Compatibilidade só é calculada com perfil preenchido; sem perfil, os
  // mapas ficam vazios e nenhum selo/filtro de nota aparece.
  const hasProfile =
    profile.skills.length > 0 || profile.desiredRoles.length > 0
  const applicationMatches = useMemo(() => {
    if (!hasProfile) return new Map<string, MatchResult>()
    return new Map(
      applications.map((application) => [
        application.id,
        matchJob(profile, {
          title: application.title,
          description: `${application.description ?? ''} ${application.notes}`,
        }),
      ]),
    )
  }, [applications, profile, hasProfile])
  const filteredApplications = useMemo(
    () => filterApplications(applications, search, activeFilter),
    [applications, search, activeFilter],
  )
  const applicationScore = (application: Application) =>
    applicationMatches.get(application.id)?.score ?? null
  const {
    visible: scoredApplications,
    hiddenCount: hiddenApplicationCount,
  } = hasProfile
    ? filterByMinScore(
        filteredApplications,
        applicationScore,
        applicationMinScore,
      )
    : { visible: filteredApplications, hiddenCount: 0 }
  const visibleApplications =
    hasProfile && applicationSort === 'match'
      ? sortByMatchScore(scoredApplications, applicationScore)
      : [...scoredApplications].sort(
          (first, second) =>
            new Date(second.updatedAt).getTime() -
            new Date(first.updatedAt).getTime(),
        )
  const highMatchApplicationCount = hasProfile
    ? countHighMatches(filteredApplications, applicationScore)
    : 0
  // A mesma vaga em fontes diferentes vira um cartão só, com links para
  // as outras fontes ("Também em").
  const { jobs: uniqueJobs, duplicatesRemoved } = useMemo(
    () => groupDuplicateJobs(jobResults),
    [jobResults],
  )
  const kindCounts = {
    vaga: uniqueJobs.filter((job) => job.kind !== 'freelance').length,
    freelance: uniqueJobs.filter((job) => job.kind === 'freelance').length,
  }
  const kindFilteredJobs =
    jobKind === 'all'
      ? uniqueJobs
      : uniqueJobs.filter((job) =>
          jobKind === 'freelance'
            ? job.kind === 'freelance'
            : job.kind !== 'freelance',
        )
  const {
    visible: filteredJobs,
    hiddenCount: hiddenByJobFilters,
    keptWithoutInfo: keptWithoutJobInfo,
  } = filterJobs(kindFilteredJobs, {
    modality: jobModality,
    minSalary: Number(jobMinSalary) || 0,
  })
  const jobMatches = useMemo(() => {
    if (!hasProfile) return new Map<string, MatchResult>()
    return new Map(
      uniqueJobs.map((job) => [
        job.id,
        matchJob(profile, {
          title: job.title,
          description: `${job.tags.join(' ')} ${job.searchText}`,
        }),
      ]),
    )
  }, [uniqueJobs, profile, hasProfile])
  const jobScore = (job: Job) => jobMatches.get(job.id)?.score ?? null
  // Vagas de compatibilidade parcial saem da lista principal e viram
  // sugestões em área própria ("Também podem interessar"); assim o filtro
  // de nota mínima não as esconde nem as conta como escondidas.
  const { primary: primaryJobs, suggestions: relatedJobs } = hasProfile
    ? partitionRelatedJobs(filteredJobs, (job) => jobMatches.get(job.id), profile)
    : {
        primary: filteredJobs,
        suggestions: [] as { item: Job; match: MatchResult | undefined; reasons: string[] }[],
      }
  const studyMatches = hasProfile
    ? [...jobMatches.values(), ...applicationMatches.values()]
    : []
  const studyPlan = useMemo(
    () => (hasProfile ? buildStudyPlan(studyMatches) : []),
    // studyMatches é remontado a cada renderização; os mapas são a fonte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasProfile, jobMatches, applicationMatches],
  )
  const studySummary = summarizeStudyMatches(studyMatches)
  // Sem busca nesta sessão, mostra a cópia da última análise (marcada como
  // antiga na tela) em vez de um vazio que parece erro.
  const savedStudyPlan =
    hasProfile && studyPlan.length === 0
      ? parseStudyPlanSnapshot(initialStudyPlanSnapshot ?? '', profile.skills)
      : null
  const displayedStudyPlan =
    studyPlan.length > 0 ? studyPlan : (savedStudyPlan?.plan ?? [])
  const studyPlanMaxJobCount = Math.max(
    1,
    ...displayedStudyPlan.map((item) => item.jobCount),
  )
  // Guarda a cópia do plano recém-calculado para a próxima visita. Só o
  // resumo agregado fica no navegador; nenhuma vaga/currículo é salvo aqui.
  useEffect(() => {
    if (studyPlan.length === 0) return
    const serialized = serializeStudyPlanSnapshot({
      plan: studyPlan,
      skills: profile.skills,
      savedAt: new Date().toISOString(),
    })
    if (!serialized) return
    // Compara sem a data: o plano é recalculado a cada renderização e
    // salvar de novo com horário novo criaria um ciclo de atualização.
    const previous = parseStudyPlanSnapshot(initialStudyPlanSnapshot ?? '', profile.skills)
    if (
      previous &&
      JSON.stringify(previous.plan) === JSON.stringify(studyPlan)
    ) {
      return
    }
    try {
      window.localStorage.setItem(STUDY_PLAN_STORAGE_KEY, serialized)
    } catch {
      // Sem espaço/permissão de armazenamento, o plano da sessão continua
      // funcionando; só a cópia para a próxima visita não é guardada.
    }
  }, [studyPlan, profile.skills, initialStudyPlanSnapshot])

  const staleApplications = getStaleApplications(applications)
  const staleById = new Map(
    staleApplications.map((item) => [item.application.id, item]),
  )
  const searchStats = getSearchStats(applications)
  const { visible: scoredJobs, hiddenCount: hiddenJobCount } = hasProfile
    ? filterByMinScore(primaryJobs, jobScore, jobMinScore)
    : { visible: primaryJobs, hiddenCount: 0 }
  const relatedExpanded = relatedExpandedOverride ?? jobMinScore === 0
  const visibleJobs =
    hasProfile && jobSort === 'match'
      ? sortByMatchScore(scoredJobs, jobScore)
      : scoredJobs
  const highMatchJobCount = hasProfile
    ? countHighMatches(uniqueJobs, jobScore)
    : 0
  const newCompatibleJobs = hasProfile
    ? selectNewCompatibleJobs(uniqueJobs, jobMatches, newJobIds, jobAlertPrefs)
    : []
  const searchTags = suggestSearchTags(profile).filter(
    (tag) => !dismissedSearchTags.includes(tag),
  )
  const stats = getDashboardStats(applications)
  const compareJobs = compareIds
    .map((id) => uniqueJobs.find((job) => job.id === id))
    .filter((job): job is Job => Boolean(job))
  const weeklyProgress = getWeeklyGoalProgress(applications, weeklyGoal)
  // Contadores da navegação e dos filtros: a aba/filtro já diz quantos
  // itens há e onde algo pede ação, sem precisar entrar em cada tela.
  const filterCounts = Object.fromEntries(
    FILTERS.map((filter) => [
      filter.id,
      filter.id === 'all'
        ? applications.length
        : applications.filter((item) => item.status === filter.id).length,
    ]),
  )
  // Selo da aba Acompanhamento: candidaturas paradas têm prioridade;
  // sem parada, mostra o andamento da meta da semana.
  const acompanhamentoBadge =
    staleApplications.length > 0
      ? {
          text: String(staleApplications.length),
          tone: 'attention',
          description: `${staleApplications.length} ${
            staleApplications.length === 1
              ? 'candidatura aguardando retorno'
              : 'candidaturas aguardando retorno'
          }`,
        }
      : {
          text: `${weeklyProgress.count}/${weeklyProgress.goal}`,
          tone: 'goal',
          description: `meta da semana: ${weeklyProgress.count} de ${weeklyProgress.goal} candidaturas`,
        }
  const editingApplication = applications.find(
    (application) => application.id === editingId,
  )

  // Único caminho de alteração das candidaturas: atualiza a tela e persiste
  // junto, para estado e localStorage nunca divergirem. Se salvar falhar
  // (cota/modo privado), avisa e para de tentar persistir nesta sessão.
  function updateApplications(nextApplications: Application[]) {
    setApplications(nextApplications)

    if (!canPersist) return

    try {
      saveApplications(nextApplications)
      setPersistenceMessage('Salvo automaticamente neste navegador')
    } catch (error) {
      setCanPersist(false)
      setPersistenceMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar neste navegador.',
      )
    }
  }

  // Salva o perfil normalizado e sincroniza os campos de texto com o que foi
  // realmente gravado (ids canônicos viram rótulos, duplicados somem).
  function applyProfile(nextProfile: Profile) {
    try {
      const saved = saveProfile(nextProfile)
      setProfile(saved)
      setProfileSkillsText(saved.skills.map(getProfileSkillLabel).join(', '))
      setProfileRolesText(saved.desiredRoles.join(', '))
      setProfileLinkedinText(saved.linkedinUrl)
      setProfileMessage(
        saved.skills.length > 0
          ? 'Perfil salvo. As vagas agora mostram a compatibilidade com você.'
          : 'Perfil salvo. Adicione habilidades para ver a compatibilidade.',
      )
      return saved
    } catch (error) {
      setProfileMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o perfil.',
      )
      return null
    }
  }

  // Fluxo unificado: confirmar o currículo/LinkedIn (ou abrir o app com
  // perfil salvo) já leva à busca com a tag mais relevante do perfil.
  function triggerAutoSearch(trigger: AutoSearchTrigger, nextProfile: Profile) {
    const decision = decideAutoSearch({
      trigger,
      profile: nextProfile,
      hasSearched,
      isSearching,
    })
    if (!decision.shouldSearch) return false

    setOnlineQuery(decision.query)
    setAutoSearchNotice(`Buscando vagas para o seu perfil: “${decision.query}”`)
    // Fluxo unificado: confirmar currículo/LinkedIn leva direto à
    // aba Buscar vagas, com a busca já disparada.
    selectTab('buscar')
    runOnlineSearch(decision.query, onlineLocation)
    requestAnimationFrame(() => {
      searchPanelRef.current?.scrollIntoView({
        behavior: accessibility.reduceMotion ? 'auto' : 'smooth',
        block: 'start',
      })
      searchInputRef.current?.focus({ preventScroll: true })
    })
    return true
  }

  function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (
      profileLinkedinText.trim() &&
      !normalizeLinkedInUrl(profileLinkedinText)
    ) {
      setProfileError(
        'Confira o link do LinkedIn: ele precisa ser do seu perfil, como linkedin.com/in/seu-nome.',
      )
      return
    }

    setProfileError('')
    applyProfile({
      skills: parseProfileList(profileSkillsText),
      desiredRoles: parseProfileList(profileRolesText),
      linkedinUrl: profileLinkedinText,
    })
  }

  function handleRemoveProfileSkill(skill: SkillId) {
    applyProfile({
      ...profile,
      skills: profile.skills.filter((item) => item !== skill),
    })
  }

  function showSkillSuggestions(text: string) {
    const suggestions = suggestSkillsFromText(text, profile.skills)
    setSkillSuggestions(suggestions)
    setSelectedSuggestions(suggestions)
  }

  // O leitor de PDF é um chunk sob demanda; se houve deploy com a
  // página aberta, o chunk antigo some (404). Em vez do erro cru do
  // navegador, recarregamos a página uma única vez para pegar a versão
  // nova e retomamos a leitura do currículo já anexado. Se já
  // recarregamos nesta sessão e falhou de novo, mostramos a mensagem
  // amigável com botão de recarregar — sem loop de reload.
  // Devolve true quando o erro era de chunk e foi tratado aqui.
  function handleResumeChunkError(error: unknown) {
    const decision = decideChunkRecovery({
      error,
      alreadyReloaded: readSessionFlag(CHUNK_RELOAD_FLAG),
    })
    if (decision === 'none') return false

    if (
      decision === 'reload-once' &&
      writeSessionFlag(CHUNK_RELOAD_FLAG) &&
      writeSessionFlag(PENDING_RESUME_READ_FLAG)
    ) {
      setResumeError('')
      setShowResumeReloadButton(false)
      setResumeMessage(
        'O app foi atualizado enquanto esta página estava aberta. ' +
          'Seu currículo foi anexado e está guardado neste navegador — ' +
          'recarregando a página para terminar a leitura das habilidades...',
      )
      window.setTimeout(() => window.location.reload(), 1200)
      return true
    }

    setResumeError(friendlyFileErrorMessage(error, ''))
    setShowResumeReloadButton(true)
    return true
  }

  function handleReloadForResumeRead() {
    writeSessionFlag(PENDING_RESUME_READ_FLAG)
    window.location.reload()
  }

  // Depois do reload de recuperação, lê o currículo guardado no
  // IndexedDB e mostra as sugestões de habilidades.
  async function resumeStoredResumeRead(stored: StoredResumeFile) {
    setIsReadingResume(true)
    try {
      const file = new File([stored.blob], stored.meta.name, {
        type: stored.meta.type,
      })
      const text = await extractResumeText(file)
      // Leitura concluída na versão nova: libera um futuro reload
      // automático se houver outro deploy nesta sessão.
      clearSessionFlag(CHUNK_RELOAD_FLAG)
      if (!text) {
        setResumeError(
          'Currículo anexado, mas não consegui ler texto dele — pode ser um arquivo escaneado (só imagem) ou sem texto selecionável. Cole o texto do currículo abaixo para eu sugerir suas habilidades.',
        )
        return
      }
      setResumeMessage(
        `Currículo "${stored.meta.name}" anexado. Ele fica guardado só neste navegador.`,
      )
      showSkillSuggestions(text)
    } catch (error) {
      if (!handleResumeChunkError(error)) {
        setResumeError(
          friendlyFileErrorMessage(
            error,
            'Currículo anexado, mas não consegui ler o texto dele agora. Cole o texto do currículo abaixo para eu sugerir suas habilidades.',
          ),
        )
      }
    } finally {
      setIsReadingResume(false)
    }
  }

  // Anexar currículo: primeiro guarda o arquivo no IndexedDB, depois lê o
  // texto para sugerir habilidades. Se a leitura falhar, o anexo continua
  // válido — sugerir habilidade é bônus, não condição para anexar. As
  // sugestões nunca entram no perfil sem a pessoa confirmar.
  async function handleResumeFileChange(event: { target: HTMLInputElement }) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setResumeError('')
    setResumeMessage('')
    setShowResumeReloadButton(false)
    setSkillSuggestions(null)
    setIsReadingResume(true)

    let attached = false
    try {
      const meta = createResumeMeta(file)
      const storedFile = new Blob([file], { type: meta.type })
      await saveResumeFile(storedFile, meta)
      attached = true
      setResume({ meta, blob: storedFile })
      setResumeMessage(
        `Currículo "${meta.name}" anexado. Ele fica guardado só neste navegador.`,
      )

      const text = await extractResumeText(file)
      clearSessionFlag(CHUNK_RELOAD_FLAG)
      if (!text) {
        setResumeError(
          'Currículo anexado, mas não consegui ler texto dele — pode ser um arquivo escaneado (só imagem) ou sem texto selecionável. Cole o texto do currículo abaixo para eu sugerir suas habilidades.',
        )
        return
      }
      showSkillSuggestions(text)
    } catch (error) {
      if (!handleResumeChunkError(error)) {
        setResumeError(
          friendlyFileErrorMessage(
            error,
            attached
              ? 'Currículo anexado, mas não consegui ler o texto dele agora. Cole o texto do currículo abaixo para eu sugerir suas habilidades.'
              : 'Não foi possível anexar o currículo. Tente de novo ou cole o texto dele abaixo.',
          ),
        )
      }
    } finally {
      setIsReadingResume(false)
    }
  }

  function handleAnalyzeResumeText() {
    setResumeError('')
    setResumeMessage('')

    if (!resumeText.trim()) {
      setResumeError('Cole o texto do seu currículo para eu analisar.')
      return
    }

    showSkillSuggestions(resumeText)
  }

  function handleToggleSuggestion(skillId: SkillId) {
    setSelectedSuggestions((current) =>
      current.includes(skillId)
        ? current.filter((item) => item !== skillId)
        : [...current, skillId],
    )
  }

  function handleConfirmSuggestions() {
    let saved: Profile | null = null
    if (selectedSuggestions.length > 0) {
      saved = applyProfile({
        ...profile,
        skills: [...profile.skills, ...selectedSuggestions],
      })
    }
    setSkillSuggestions(null)
    setSelectedSuggestions([])
    if (saved) triggerAutoSearch('resume-confirmed', saved)
  }

  // Importação do LinkedIn segue a mesma regra do currículo: lê localmente,
  // mostra sugestões e só grava no perfil o que a pessoa confirmar.
  async function handleLinkedinFileChange(event: { target: HTMLInputElement }) {
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    if (files.length === 0) return

    setLinkedinError('')
    setLinkedinMessage('')
    setLinkedinSuggestions(null)
    setIsReadingLinkedin(true)

    try {
      const imported = await parseLinkedInImportFiles(files)
      const suggestions = suggestFromLinkedInImport(imported, profile)
      const skillsFromPositions = suggestSkillsFromText(
        imported.positionText,
        [...profile.skills, ...suggestions.skills],
      )
      const nextSuggestions = {
        skills: [...suggestions.skills, ...skillsFromPositions],
        roles: suggestions.roles,
      }

      if (
        nextSuggestions.skills.length === 0 &&
        nextSuggestions.roles.length === 0
      ) {
        setLinkedinMessage(
          'Li a exportação do LinkedIn, mas as habilidades e cargos encontrados já estão no seu perfil.',
        )
        return
      }

      setLinkedinSuggestions(nextSuggestions)
      setSelectedLinkedinSkills(nextSuggestions.skills)
      setSelectedLinkedinRoles(nextSuggestions.roles)
      setLinkedinMessage(
        'Exportação do LinkedIn lida neste navegador. Confirme abaixo o que entra no seu perfil.',
      )
    } catch (error) {
      setLinkedinError(
        friendlyFileErrorMessage(
          error,
          'Não foi possível importar a exportação do LinkedIn. Confira se o arquivo é a exportação de dados do LinkedIn e tente de novo.',
        ),
      )
    } finally {
      setIsReadingLinkedin(false)
    }
  }

  function handleToggleLinkedinSkill(skill: SkillId) {
    setSelectedLinkedinSkills((current) =>
      current.includes(skill)
        ? current.filter((item) => item !== skill)
        : [...current, skill],
    )
  }

  function handleToggleLinkedinRole(role: string) {
    setSelectedLinkedinRoles((current) =>
      current.includes(role)
        ? current.filter((item) => item !== role)
        : [...current, role],
    )
  }

  function handleConfirmLinkedinSuggestions() {
    let saved: Profile | null = null
    if (selectedLinkedinSkills.length > 0 || selectedLinkedinRoles.length > 0) {
      saved = applyProfile({
        ...profile,
        skills: [...profile.skills, ...selectedLinkedinSkills],
        desiredRoles: [...profile.desiredRoles, ...selectedLinkedinRoles],
      })
    }
    setLinkedinSuggestions(null)
    setSelectedLinkedinSkills([])
    setSelectedLinkedinRoles([])
    if (saved) triggerAutoSearch('linkedin-confirmed', saved)
  }

  async function handleRemoveResume() {
    const confirmed = window.confirm(
      'Remover o currículo anexado deste navegador? As candidaturas já salvas mantêm o registro do arquivo usado.',
    )
    if (!confirmed) return

    try {
      await deleteResumeFile()
      setResume(null)
      setResumeMessage('Currículo removido deste navegador.')
      setResumeError('')
    } catch (error) {
      setResumeError(
        error instanceof Error
          ? error.message
          : 'Não foi possível remover o currículo.',
      )
    }
  }

  function openResume(download: boolean) {
    if (!resume) return

    const url = URL.createObjectURL(resume.blob)
    const link = document.createElement('a')
    link.href = url
    if (download) link.download = resume.meta.name
    else {
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    }
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  // Backup é um arquivo JSON baixado pela própria pessoa (com o currículo
  // em base64 quando anexado). Importar exige confirmação explícita porque
  // substitui os dados atuais — ver handleConfirmBackupImport.
  async function handleExportBackup() {
    setBackupError('')
    setBackupMessage('')

    try {
      let resumeBackup: { meta: StoredResumeFile['meta']; dataBase64: string } | null =
        null
      if (resume) {
        const bytes = new Uint8Array(await resume.blob.arrayBuffer())
        resumeBackup = {
          meta: resume.meta,
          dataBase64: bytesToBase64(bytes),
        }
      }

      const backup = createBackup({
        applications,
        profile,
        resume: resumeBackup,
      })
      const file = new Blob([serializeBackup(backup)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = backupFileName()
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)

      setBackupMessage(
        resume
          ? 'Backup exportado com candidaturas, perfil e o arquivo do currículo. Guarde o arquivo num lugar seguro: ele contém seus dados.'
          : 'Backup exportado com candidaturas e perfil. Guarde o arquivo num lugar seguro: ele contém seus dados.',
      )
    } catch (error) {
      setBackupError(
        error instanceof Error
          ? error.message
          : 'Não foi possível exportar o backup.',
      )
    }
  }

  async function handleBackupFileChange(event: { target: HTMLInputElement }) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    setBackupError('')
    setBackupMessage('')
    setPendingBackup(null)

    try {
      const text = await file.text()
      setPendingBackup(parseBackup(text))
    } catch (error) {
      setBackupError(
        friendlyFileErrorMessage(
          error,
          'Não foi possível ler este arquivo de backup. Confira se ele é um backup do Match Vagas e tente de novo.',
        ),
      )
    }
  }

  async function handleConfirmBackupImport() {
    if (!pendingBackup) return

    setBackupError('')
    setIsRestoringBackup(true)

    try {
      updateApplications(pendingBackup.applications)
      applyProfile(pendingBackup.profile)

      let resumeNote = 'O currículo atual foi mantido.'
      if (pendingBackup.resume?.dataBase64) {
        const bytes = base64ToBytes(pendingBackup.resume.dataBase64)
        if (!bytes) throw new Error('O currículo do backup estava corrompido.')
        const blob = new Blob([bytes.buffer as ArrayBuffer], {
          type: pendingBackup.resume.meta.type,
        })
        await saveResumeFile(blob, pendingBackup.resume.meta)
        setResume({ meta: pendingBackup.resume.meta, blob })
        resumeNote = `Currículo "${pendingBackup.resume.meta.name}" restaurado.`
      } else if (pendingBackup.resumeDiscarded) {
        resumeNote =
          'O currículo do backup estava corrompido e foi ignorado; o atual foi mantido.'
      } else if (pendingBackup.resume) {
        resumeNote =
          'Este backup não incluía o arquivo do currículo; o atual foi mantido.'
      }

      setPendingBackup(null)
      setBackupMessage(
        `Backup restaurado: ${pendingBackup.summary.applications} candidatura(s) e perfil importados. ${resumeNote}`,
      )
    } catch (error) {
      setBackupError(
        error instanceof Error
          ? error.message
          : 'Não foi possível restaurar o backup.',
      )
    } finally {
      setIsRestoringBackup(false)
    }
  }

  function openCreateForm() {
    setEditingId(null)
    setForm({ ...EMPTY_FORM })
    setFormError('')
    setIsFormOpen(true)
  }

  function openEditForm(application: Application) {
    setEditingId(application.id)
    setForm({
      title: application.title,
      company: application.company,
      status: application.status,
      appliedAt: application.appliedAt,
      url: application.url,
      description: application.description ?? '',
      notes: application.notes,
    })
    setFormError('')
    setIsFormOpen(true)
  }

  function closeForm() {
    setIsFormOpen(false)
    setFormError('')
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    try {
      // Registra o currículo atual do perfil; sem currículo anexado,
      // preserva o registro que a candidatura já tinha.
      const resumeReference =
        createResumeReference(resume?.meta) ?? editingApplication?.resume
      let application = createApplication(
        {
          ...form,
          resume: resumeReference,
          events: editingApplication?.events,
        },
        {
          id: editingApplication?.id,
          createdAt: editingApplication?.createdAt,
        },
      )
      if (
        editingApplication &&
        editingApplication.status !== application.status
      ) {
        application = appendApplicationEvent(
          application,
          createTimelineEvent('status', {
            from: editingApplication.status,
            to: application.status,
          }),
        )
      }

      if (editingApplication) {
        updateApplications(
          applications.map((item) =>
            item.id === editingApplication.id ? application : item,
          ),
        )
      } else {
        updateApplications([application, ...applications])
      }

      closeForm()
      // Retorno claro sem trocar de aba à força: o aviso oferece o
      // caminho para a aba Candidaturas.
      setAppNotice({
        message: editingApplication
          ? `Candidatura atualizada: ${application.title} na ${application.company}.`
          : `Candidatura salva: ${application.title} na ${application.company}.`,
        actionLabel: 'Ver candidaturas',
        actionTab: 'candidaturas',
      })
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Confira os dados e tente novamente.',
      )
    }
  }

  // Executa a busca nas 13 fontes. O requestId descarta resposta de busca
  // anterior que volte depois de uma mais nova (corrida clássica de rede).
  // Ao voltar, marca vagas nunca vistas com o selo "Nova" e guarda o
  // histórico de vistas para a próxima visita.
  async function runOnlineSearch(query: string, location: string) {
    const requestId = searchRequestRef.current + 1
    searchRequestRef.current = requestId
    setHasSearched(true)
    setIsSearching(true)
    setJobResults([])
    setJobSources([])
    setVisibleJobCount(20)
    setVisibleRelatedCount(10)
    setRelatedExpandedOverride(null)
    setOnlineSearchError('')

    try {
      const result = await searchJobs(query, location)
      if (requestId !== searchRequestRef.current) return
      const { marked, newCount, nextState } = markNewJobs(
        result.jobs,
        seenJobsRef.current,
      )
      seenJobsRef.current = nextState
      saveSeenJobsState(nextState)
      setNewJobIds(
        new Set(
          marked
            .filter((item) => item.isNew)
            .map((item) => jobIdentity(item.job)),
        ),
      )
      setNewJobsCount(newCount)
      // A seleção de comparação sobrevive à nova busca quando as vagas
      // continuam nos resultados; apagar tudo fazia o comparador parecer
      // quebrado. O que saiu dos resultados é removido da seleção.
      setCompareIds((current) =>
        pruneCompareSelection(current, result.jobs),
      )
      setJobResults(result.jobs)
      setJobSources(result.sources)
    } catch (error) {
      if (requestId !== searchRequestRef.current) return
      setOnlineSearchError(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar as vagas.',
      )
    } finally {
      if (requestId === searchRequestRef.current) setIsSearching(false)
    }
  }

  function handleOnlineSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAutoSearchNotice('')
    runOnlineSearch(onlineQuery, onlineLocation)
  }

  function handleSearchTagClick(tag: string) {
    setOnlineQuery(tag)
    setAutoSearchNotice('')
    runOnlineSearch(tag, onlineLocation)
  }

  // "Acompanhar" uma vaga abre o formulário já preenchido com os dados dela;
  // nada é salvo até a pessoa confirmar no formulário.
  function openTrackJob(job: Job) {
    setEditingId(null)
    setForm({
      ...EMPTY_FORM,
      title: job.title.slice(0, 100),
      company: job.company.slice(0, 100),
      url: job.sourceUrl,
      description: job.searchText
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, MAX_DESCRIPTION_LENGTH),
      notes: `Encontrada em ${job.sourceName}.`,
    })
    setFormError('')
    setIsFormOpen(true)
  }

  function handleDelete(application: Application) {
    const confirmed = window.confirm(
      `Excluir a vaga de ${application.title} na ${application.company}?`,
    )
    if (!confirmed) return

    const index = applications.findIndex((item) => item.id === application.id)
    updateApplications(
      applications.filter((item) => item.id !== application.id),
    )
    // Janela curta para desfazer um clique errado: como os dados são só
    // locais, sem isso a exclusão apagaria o histórico para sempre.
    window.clearTimeout(deleteUndoTimerRef.current)
    setDeletedApplication({ application, index })
    deleteUndoTimerRef.current = window.setTimeout(() => {
      setDeletedApplication(null)
    }, 8000)
  }

  function handleUndoDelete() {
    if (!deletedApplication) return
    window.clearTimeout(deleteUndoTimerRef.current)
    const next = [...applications]
    // Volta para a posição original (ou para o fim, se a lista encolheu
    // nesse meio-tempo), com o registro inteiro, sem recriar nada.
    const position = Math.min(
      Math.max(deletedApplication.index, 0),
      next.length,
    )
    next.splice(position, 0, deletedApplication.application)
    updateApplications(next)
    setDeletedApplication(null)
  }

  function dismissUndoDelete() {
    window.clearTimeout(deleteUndoTimerRef.current)
    setDeletedApplication(null)
  }

  function handleQuickStatus(
    application: Application,
    status: ApplicationStatusId,
  ) {
    updateApplications(
      applications.map((item) =>
        item.id === application.id
          ? changeApplicationStatus(item, status)
          : item,
      ),
    )
  }

  function handleAddTimelineNote(application: Application, text: string) {
    updateApplications(
      applications.map((item) =>
        item.id === application.id ? addApplicationNote(item, text) : item,
      ),
    )
  }

  // Comparação lado a lado limitada a poucas vagas: comparar muitas de uma
  // vez não ajuda a decidir e estoura a largura da tela. A barra fixa de
  // comparação (e não só o botão do cartão) mostra o efeito do clique,
  // porque o painel fica depois de todos os resultados.
  function handleToggleCompare(job: Job) {
    const result = toggleCompareSelection(compareIds, job.id)
    setCompareIds(result.compareIds)
    setCompareMessage(result.message)
  }

  function scrollToComparePanel() {
    compareSectionRef.current?.scrollIntoView({
      behavior: accessibility.reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    })
    compareSectionRef.current
      ?.querySelector<HTMLElement>('[data-compare-heading]')
      ?.focus({ preventScroll: true })
  }

  function openCoverLetter(
    jobLike: { title: string; company?: string; searchText?: string; tags?: string[] },
    match: MatchResult | null | undefined,
  ) {
    setCoverLetterText(
      buildCoverLetter({ profile, job: jobLike, match }),
    )
    setCopyMessage('')
    setAiError('')
    setToolPanel({
      type: 'cover',
      title: `Carta de apresentação — ${jobLike.title}`,
      subtitle: jobLike.company
        ? `Para a vaga na ${jobLike.company}. Edite o texto antes de copiar: ele usa só o que está no seu perfil.`
        : 'Edite o texto antes de copiar: ele usa só o que está no seu perfil.',
      job: jobLike,
      match,
    })
  }

  function openJobAnalysis(job: Job, match: MatchResult | null | undefined) {
    setAnalysisText('')
    setAiError('')
    setToolPanel({
      type: 'analysis',
      title: `Análise da vaga — ${job.title}`,
      subtitle: job.company
        ? `Na ${job.company}, com a IA rodando só neste aparelho.`
        : 'Com a IA rodando só neste aparelho.',
      job,
      match,
    })
  }

  // Roda uma tarefa da IA local com progresso e streaming. Sem WebGPU,
  // explica e não quebra nada: os fluxos sem IA continuam disponíveis.
  async function runLocalAiTask(
    taskId: string,
    messages: { role: 'system' | 'user'; content: string }[],
    onPartial: (text: string) => void,
    maxNewTokens = 420,
  ): Promise<string | null> {
    setAiError('')
    const support = aiSupport ?? (await detectLocalAiSupport())
    setAiSupport(support)
    if (!support.supported) {
      setAiError(support.reason)
      return null
    }
    setAiBusy(taskId)
    try {
      const engine = await import('./localAiEngine.ts')
      const text = await engine.generateWithLocalAi(messages, {
        onProgress: setAiProgress,
        onToken: onPartial,
        maxNewTokens,
      })
      return cleanAiOutput(text)
    } catch {
      setAiError(
        'A IA local não conseguiu rodar neste aparelho agora (download ou GPU). Nada foi perdido: use a versão sem IA ou tente de novo numa rede melhor.',
      )
      return null
    } finally {
      setAiBusy('')
    }
  }

  async function handleAiCoverLetter() {
    if (!toolPanel || toolPanel.type !== 'cover') return
    const text = await runLocalAiTask(
      'cover',
      buildCoverLetterPrompt({
        profile,
        job: {
          title: toolPanel.job.title,
          company: toolPanel.job.company ?? '',
          searchText: toolPanel.job.searchText ?? '',
          tags: toolPanel.job.tags ?? [],
        },
        match: toolPanel.match,
        resumeText,
      }),
      (partial) => setCoverLetterText(partial),
    )
    if (text) setCoverLetterText(text)
  }

  async function handleAiJobAnalysis() {
    if (!toolPanel || toolPanel.type !== 'analysis') return
    const text = await runLocalAiTask(
      'analysis',
      buildJobAnalysisPrompt({ profile, job: toolPanel.job, match: toolPanel.match }),
      (partial) => setAnalysisText(partial),
      520,
    )
    if (text) setAnalysisText(text)
  }

  async function handleAiReadResume() {
    if (!resumeText.trim()) {
      setResumeError(
        'Cole o texto do currículo (ou anexe e cole o texto) para a IA local ler. O texto não sai deste aparelho.',
      )
      return
    }
    setResumeError('')
    let partial = ''
    const text = await runLocalAiTask(
      'resume',
      buildResumeExtractionPrompt(resumeText),
      (chunk) => {
        partial = chunk
      },
      520,
    )
    if (!text) return
    const extracted = parseExtractedResumeProfile(text || partial, resumeText)
    if (!extracted) {
      setAiError(
        'A IA local não conseguiu estruturar o currículo desta vez. O preenchimento manual e a sugestão de habilidades sem IA continuam disponíveis.',
      )
      return
    }
    setExtractedProfile(extracted)
    // Preenche os campos para revisão: nada é salvo até a pessoa clicar
    // em "Salvar perfil" depois de conferir.
    if (extracted.skills.length > 0) {
      setProfileSkillsText(
        [...new Set([...profile.skills.map(getProfileSkillLabel), ...extracted.skills])].join(', '),
      )
    }
    if (extracted.desiredRoles.length > 0) {
      setProfileRolesText(
        [...new Set([...profile.desiredRoles, ...extracted.desiredRoles])].join(', '),
      )
    }
    setProfileMessage(
      'IA local leu o currículo e preencheu os campos acima para sua revisão. Confira, edite e só então clique em Salvar perfil.',
    )
  }

  async function handleAiSearchSuggestions() {
    const extracted: ExtractedResumeProfile = extractedProfile ?? {
      skills: profile.skills.map(getProfileSkillLabel),
      skillIds: profile.skills,
      desiredRoles: profile.desiredRoles,
      experiences: [],
      education: [],
      languages: [],
      uncertain: [],
    }
    const text = await runLocalAiTask(
      'search-suggestions',
      buildSearchSuggestionsPrompt(extracted, profile),
      () => undefined,
      360,
    )
    if (!text) return
    const suggestions = parseSearchSuggestions(text)
    if (suggestions.length === 0) {
      setAiError('A IA local não gerou sugestões aproveitáveis desta vez. A busca manual segue normal.')
      return
    }
    setSearchSuggestions(suggestions)
  }

  function handleApplySearchSuggestion(suggestion: SearchSuggestion) {
    setOnlineQuery(suggestion.query)
    setJobModality(suggestion.modality)
    selectTab('buscar')
    runOnlineSearch(suggestion.query, onlineLocation)
  }

  function handleAddCourseToPlan(course: CourseRecommendation) {
    const next = addCourseToPlan(coursePlan, course)
    setCoursePlan(next)
    try {
      window.localStorage.setItem(COURSE_PLAN_STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Sem armazenamento, o plano vale só nesta sessão.
    }
  }

  async function handleCancelAi() {
    const engine = await import('./localAiEngine.ts')
    engine.cancelLocalAiGeneration()
  }

  function openInterviewPrep(
    application: Application,
    match: MatchResult | null | undefined,
  ) {
    setToolPanel({
      type: 'interview',
      title: `Preparação para entrevista — ${application.title}`,
      subtitle: application.company
        ? `Na ${application.company}. Perguntas prováveis a partir das habilidades da vaga e do seu perfil.`
        : 'Perguntas prováveis a partir das habilidades da vaga e do seu perfil.',
      prep: buildInterviewPrep({ profile, job: application, match }),
    })
  }

  async function handleCopyCoverLetter() {
    try {
      await navigator.clipboard.writeText(coverLetterText)
      setCopyMessage('Carta copiada! É só colar na candidatura.')
    } catch {
      setCopyMessage(
        'Não consegui copiar automaticamente. Selecione o texto e copie manualmente.',
      )
    }
  }

  function handleExportCsv() {
    const scoreById = new Map(
      applications.map((application) => [
        application.id,
        applicationMatches.get(application.id)?.score ?? null,
      ]),
    )
    const csv = applicationsToCsv(applications, scoreById)
    const file = new Blob([`\uFEFF${csv}`], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = applicationsCsvFileName()
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    setCsvMessage(
      `Planilha exportada com ${applications.length} candidatura(s).`,
    )
  }

  function handleSaveWeeklyGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const saved = saveWeeklyGoal(weeklyGoalInput)
    setWeeklyGoal(saved)
    setWeeklyGoalInput(String(saved))
  }

  function handleDialogClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) closeForm()
  }

  // Classes das preferências de acessibilidade aplicadas na raiz do app;
  // os estilos correspondentes (.a11y-*) ficam no fim do App.css. O tamanho
  // da fonte usa zoom para escalar a interface inteira, não só o texto.
  const accessibilityClasses = [
    accessibility.highContrast ? 'a11y-high-contrast' : '',
    accessibility.reduceMotion ? 'a11y-reduce-motion' : '',
    accessibility.highlightInteractive ? 'a11y-highlight-interactive' : '',
    accessibility.colorblindPalette ? 'a11y-colorblind' : '',
    accessibility.focusMode ? 'a11y-focus-mode' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      className={`app-shell ${accessibilityClasses}`}
      style={{ zoom: accessibility.fontScale }}
    >
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="topbar">
        <button
          aria-label="Match Vagas, ir para Buscar vagas"
          className="brand"
          onClick={() => selectTab('buscar')}
          type="button"
        >
          <img alt="" className="brand-logo" src="/logo.svg" />
          <span>
            match<span className="brand-accent"> vagas</span>
          </span>
        </button>
        <nav aria-label="Áreas do Match Vagas" className="main-nav">
          <div aria-label="Áreas do Match Vagas" className="tab-list" role="tablist">
            {TABS.map((tab) => (
              <button
                aria-controls={`painel-${tab.id}`}
                aria-label={
                  tab.id === 'candidaturas'
                    ? `Candidaturas, ${applications.length} ${
                        applications.length === 1
                          ? 'oportunidade acompanhada'
                          : 'oportunidades acompanhadas'
                      }`
                    : tab.id === 'acompanhamento'
                      ? `Acompanhamento, ${acompanhamentoBadge.description}`
                      : tab.label
                }
                aria-selected={activeTab === tab.id}
                className={`tab-button ${activeTab === tab.id ? 'tab-active' : ''}`}
                id={`aba-${tab.id}`}
                key={tab.id}
                onClick={() => selectTab(tab.id)}
                onKeyDown={(event) => handleTabKeyDown(event, tab.id)}
                ref={(element) => {
                  tabRefs.current[tab.id] = element
                }}
                role="tab"
                tabIndex={activeTab === tab.id ? 0 : -1}
                type="button"
              >
                {tab.label}
                {/* Selo visual do contador; o número já está no nome
                    acessível do botão, por isso aria-hidden aqui. */}
                {tab.id === 'candidaturas' && applications.length > 0 && (
                  <span aria-hidden="true" className="tab-badge">
                    {applications.length}
                  </span>
                )}
                {tab.id === 'acompanhamento' && (
                  <span
                    aria-hidden="true"
                    className={`tab-badge tab-badge-${acompanhamentoBadge.tone}`}
                  >
                    {acompanhamentoBadge.text}
                  </span>
                )}
              </button>
            ))}
          </div>
        </nav>
        <div className="topbar-actions">
          <div
            aria-live="polite"
            className={`save-indicator ${canPersist ? '' : 'save-warning'}`}
          >
            <span className="save-dot" />
            {persistenceMessage}
          </div>
          <div
            className="accessibility-menu"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && isAccessibilityOpen) {
                setIsAccessibilityOpen(false)
                accessibilityToggleRef.current?.focus()
              }
            }}
          >
            <button
              aria-expanded={isAccessibilityOpen}
              aria-haspopup="true"
              className="accessibility-toggle"
              onClick={() => setIsAccessibilityOpen((open) => !open)}
              ref={accessibilityToggleRef}
              type="button"
            >
              <Icon name="accessibility" /> Acessibilidade
            </button>
            {isAccessibilityOpen && (
              <div
                aria-label="Preferências de acessibilidade"
                className="accessibility-panel"
                role="group"
              >
                <div className="accessibility-row">
                  <span id="a11y-font-label">Tamanho da fonte</span>
                  <div
                    aria-labelledby="a11y-font-label"
                    className="accessibility-font-controls"
                    role="group"
                  >
                    <button
                      aria-label="Diminuir fonte"
                      onClick={() =>
                        updateAccessibility({
                          fontScale: stepFontScale(
                            accessibility.fontScale,
                            -1,
                          ),
                        })
                      }
                      type="button"
                    >
                      A-
                    </button>
                    <button
                      aria-label="Restaurar tamanho da fonte"
                      onClick={() => updateAccessibility({ fontScale: 1 })}
                      type="button"
                    >
                      A
                    </button>
                    <button
                      aria-label="Aumentar fonte"
                      onClick={() =>
                        updateAccessibility({
                          fontScale: stepFontScale(accessibility.fontScale, 1),
                        })
                      }
                      type="button"
                    >
                      A+
                    </button>
                  </div>
                </div>
                <button
                  aria-pressed={accessibility.highContrast}
                  className="accessibility-option"
                  onClick={() =>
                    updateAccessibility({
                      highContrast: !accessibility.highContrast,
                    })
                  }
                  type="button"
                >
                  Alto contraste
                  <span>{accessibility.highContrast ? 'Ligado' : 'Desligado'}</span>
                </button>
                <button
                  aria-pressed={accessibility.reduceMotion}
                  className="accessibility-option"
                  onClick={() =>
                    updateAccessibility({
                      reduceMotion: !accessibility.reduceMotion,
                    })
                  }
                  type="button"
                >
                  Reduzir animações
                  <span>{accessibility.reduceMotion ? 'Ligado' : 'Desligado'}</span>
                </button>
                <p className="accessibility-group">Visão</p>
                <button
                  aria-pressed={accessibility.colorblindPalette}
                  className="accessibility-option"
                  onClick={() =>
                    updateAccessibility({
                      colorblindPalette: !accessibility.colorblindPalette,
                    })
                  }
                  type="button"
                >
                  <span className="accessibility-option-text">
                    Cores para daltonismo
                    <small>Selos em azul e laranja, fáceis de distinguir</small>
                  </span>
                  <span>{accessibility.colorblindPalette ? 'Ligado' : 'Desligado'}</span>
                </button>
                <p className="accessibility-group">Concentração</p>
                <button
                  aria-pressed={accessibility.focusMode}
                  className="accessibility-option"
                  onClick={() =>
                    updateAccessibility({ focusMode: !accessibility.focusMode })
                  }
                  type="button"
                >
                  <span className="accessibility-option-text">
                    Modo foco
                    <small>Menos distrações e mais espaço para ler</small>
                  </span>
                  <span>{accessibility.focusMode ? 'Ligado' : 'Desligado'}</span>
                </button>
                <button
                  aria-pressed={accessibility.highlightInteractive}
                  className="accessibility-option"
                  onClick={() =>
                    updateAccessibility({
                      highlightInteractive:
                        !accessibility.highlightInteractive,
                    })
                  }
                  type="button"
                >
                  Destacar links e botões
                  <span>
                    {accessibility.highlightInteractive ? 'Ligado' : 'Desligado'}
                  </span>
                </button>
                <p className="accessibility-hint">
                  Atalho de teclado: aperte <kbd>/</kbd> para ir direto à
                  busca de vagas.
                </p>
                <button
                  className="accessibility-option accessibility-restore"
                  onClick={() =>
                    setAccessibility(
                      defaultAccessibilityPreferences(
                        window.matchMedia?.(
                          '(prefers-reduced-motion: reduce)',
                        ).matches,
                      ),
                    )
                  }
                  type="button"
                >
                  Restaurar padrão
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="conteudo">

        {deletedApplication && (
          <div aria-live="polite" className="app-notice" role="status">
            <span>
              Candidatura excluída: {deletedApplication.application.title} na{' '}
              {deletedApplication.application.company}.
            </span>
            <button
              className="app-notice-action"
              onClick={handleUndoDelete}
              type="button"
            >
              Desfazer
            </button>
            <button
              aria-label="Fechar aviso de exclusão"
              className="app-notice-close"
              onClick={dismissUndoDelete}
              type="button"
            >
              ×
            </button>
          </div>
        )}

        {appNotice && (
          <div aria-live="polite" className="app-notice" role="status">
            <span>{appNotice.message}</span>
            {appNotice.actionTab && (
              <button
                className="app-notice-action"
                onClick={() => {
                  selectTab(appNotice.actionTab)
                  setAppNotice(null)
                }}
                type="button"
              >
                {appNotice.actionLabel}
              </button>
            )}
            <button
              aria-label="Fechar aviso"
              className="app-notice-close"
              onClick={() => setAppNotice(null)}
              type="button"
            >
              ×
            </button>
          </div>
        )}

        <div
          aria-labelledby="aba-buscar"
          className="tab-panel"
          hidden={activeTab !== 'buscar'}
          id="painel-buscar"
          role="tabpanel"
          tabIndex={0}
        >
      <section className="hero" id="buscar">
        <div className="hero-copy">
          <p className="eyebrow">
            <span />
            VAGAS EM FONTES PÚBLICAS
          </p>
          <h1>
            Sua próxima
            <br />
            oportunidade <span>começa aqui.</span>
          </h1>
          <p className="hero-description">
            Pesquise vagas reais, compare oportunidades e acompanhe suas
            candidaturas em um só lugar.
          </p>
          {/* Selos de prova escaneáveis no lugar do parágrafo de fontes:
              o diferencial aparece em segundos e a lista completa das
              fontes continua acessível, recolhida, sem esconder nada. */}
          <ul aria-label="Como o Match Vagas funciona" className="hero-proof-list">
            <li>{JOB_SOURCE_NAMES.length} fontes de vagas e freelance</li>
            <li>Score sem nota inventada</li>
            <li>Dados só no seu navegador</li>
            <li>Sem IA externa</li>
          </ul>
          <details className="hero-source-note hero-sources-details">
            <summary>Ver as {JOB_SOURCE_NAMES.length} fontes</summary>
            <ul className="hero-sources-list">
              {/* Lista vinda do registro de fontes (jobSearch.ts), não
                  escrita à mão: foi assim que ela ficou com 11 nomes
                  quando a fonte das empresas entrou como 12ª. */}
              {JOB_SOURCE_NAMES.map((source) => (
                <li key={source}>{source}</li>
              ))}
            </ul>
          </details>
        </div>
        <aside className="job-search-panel" ref={searchPanelRef}>
          <form className="job-search-form" onSubmit={handleOnlineSearch}>
            <label className="online-search-field">
              <span>Cargo ou palavras-chave</span>
              <input
                autoComplete="off"
                maxLength={100}
                onChange={(event) => setOnlineQuery(event.target.value)}
                ref={searchInputRef}
                placeholder="Ex.: desenvolvedora júnior, suporte técnico"
                required
                type="search"
                value={onlineQuery}
              />
            </label>
            <label className="online-search-field">
              <span>Localidade</span>
              <input
                autoComplete="off"
                maxLength={100}
                onChange={(event) => setOnlineLocation(event.target.value)}
                placeholder="Ex.: remoto, Brasil"
                type="search"
                value={onlineLocation}
              />
            </label>
            <button
              className="primary-button job-search-submit"
              disabled={isSearching}
              type="submit"
            >
              <Icon name="search" />
              {isSearching ? 'Buscando vagas...' : 'Buscar vagas'}
            </button>
          </form>
          {searchTags.length > 0 ? (
            <div className="search-tags">
              <p className="search-tags-label">
                Buscas sugeridas pelo seu perfil:
              </p>
              <ul className="search-tags-list">
                {searchTags.map((tag) => (
                  <li className="search-tag" key={tag}>
                    <button
                      className="search-tag-button"
                      onClick={() => handleSearchTagClick(tag)}
                      type="button"
                    >
                      {tag}
                    </button>
                    <button
                      aria-label={`Remover sugestão ${tag}`}
                      className="search-tag-remove"
                      onClick={() =>
                        setDismissedSearchTags((current) => [...current, tag])
                      }
                      type="button"
                    >
                      <Icon name="close" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="search-tags-hint">
              Preencha <a href="#meu-perfil">Meu perfil</a> ou anexe seu
              currículo para receber sugestões de busca feitas para você.
            </p>
          )}
          {autoSearchNotice && (
            <p aria-live="polite" className="auto-search-notice">
              {autoSearchNotice}
            </p>
          )}
          {onlineSearchError && (
            <p className="form-error" role="alert">
              {onlineSearchError}
            </p>
          )}
          <p className="job-search-disclaimer">
            A busca filtra os feeds localmente; o cargo e a localidade são
            enviados à Adzuna. Confira o anúncio original antes de se candidatar.
          </p>
        </aside>
      </section>

      {hasSearched && (
        <section
          aria-labelledby="job-results-title"
          className="job-results-section"
        >
          <div className="results-heading">
            <div>
              <p className="eyebrow">RESULTADOS DA BUSCA</p>
              <h2 id="job-results-title">
                Vagas para “{onlineQuery.trim()}”
              </h2>
              <p className="section-description">
                Os termos são comparados aos dados publicados pelas fontes.
                {!hasProfile && (
                  <>
                    {' '}
                    Preencha <a href="#meu-perfil">Meu perfil</a> para ver a
                    compatibilidade de cada vaga com você.
                  </>
                )}
              </p>
            </div>
            {!isSearching && (
              <span className="results-count">
                {jobResults.length}{' '}
                {jobResults.length === 1 ? 'vaga encontrada' : 'vagas encontradas'}
              </span>
            )}
          </div>

          {jobSources.length > 0 && (
            <div aria-label="Status das fontes" className="job-source-status">
              {jobSources.map((source) => (
                <p
                  className={`source-status source-${source.status}`}
                  key={source.id}
                >
                  <a
                    href={source.website}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {source.name}
                  </a>
                  {source.status === 'loaded'
                    ? `: ${source.count} ${source.count === 1 ? 'resultado' : 'resultados'}`
                    : `: ${source.error}`}
                </p>
              ))}
            </div>
          )}

          {isSearching && (
            <p aria-live="polite" className="search-loading" role="status">
              Consultando as fontes de vagas...
            </p>
          )}

          {!isSearching && hasSearched && (
            <p aria-live="polite" className="sr-only" role="status">
              Busca concluída: {jobResults.length}{' '}
              {jobResults.length === 1
                ? 'vaga encontrada'
                : 'vagas encontradas'}
              .
            </p>
          )}

          {!isSearching && newJobsCount > 0 && (
            <p aria-live="polite" className="new-jobs-banner" role="status">
              🔔 {newJobsCount}{' '}
              {newJobsCount === 1
                ? 'vaga nova desde a sua última visita'
                : 'vagas novas desde a sua última visita'}{' '}
              — procure o selo <strong>Nova</strong> nos cartões.
            </p>
          )}
          {hasProfile && (
            <section
              aria-labelledby="new-compatible-title"
              className="new-compatible-section"
            >
              <h3 id="new-compatible-title">
                🔔 Novas pra você
                {newCompatibleJobs.length > 0 &&
                  ` (${newCompatibleJobs.length})`}
              </h3>
              <p>
                Vagas novas desde a sua última visita com compatibilidade
                igual ou maior que o limiar escolhido. O aviso vive aqui no
                app — sem conta, não há e-mail nem push.
              </p>
              <div className="new-compatible-controls">
                <label className="match-control-field">
                  <span>Alerta</span>
                  <select
                    onChange={(event) => {
                      const next = {
                        ...jobAlertPrefs,
                        enabled: event.target.value === 'on',
                      }
                      setJobAlertPrefs(next)
                      saveJobAlertPreferences(next)
                    }}
                    value={jobAlertPrefs.enabled ? 'on' : 'off'}
                  >
                    <option value="on">Ligado</option>
                    <option value="off">Desligado</option>
                  </select>
                </label>
                <label className="match-control-field">
                  <span>Compatibilidade mínima do alerta</span>
                  <select
                    onChange={(event) => {
                      const next = {
                        ...jobAlertPrefs,
                        threshold: Number(event.target.value),
                      }
                      setJobAlertPrefs(next)
                      saveJobAlertPreferences(next)
                    }}
                    value={jobAlertPrefs.threshold}
                  >
                    {JOB_ALERT_THRESHOLDS.map((value) => (
                      <option key={value} value={value}>
                        {value}% ou mais
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {jobAlertPrefs.enabled && newCompatibleJobs.length === 0 && (
                <p aria-live="polite">
                  Nenhuma vaga nova acima de {jobAlertPrefs.threshold}% nesta
                  busca.
                </p>
              )}
              {newCompatibleJobs.length > 0 && (
                <ul>
                  {newCompatibleJobs.slice(0, 10).map((job) => (
                    <li key={job.id}>
                      <a
                        href={job.sourceUrl}
                        rel="noopener noreferrer"
                        target="_blank"
                      >
                        {job.title}
                      </a>{' '}
                      · {job.company} · {jobMatches.get(job.id)?.score}%
                      compatível
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {compareMessage && (
            <p aria-live="polite" className="compare-message" role="status">
              {compareMessage}
            </p>
          )}

          {/* Barra fixa do comparador: o painel fica depois de todos os
              resultados, então sem esta barra o clique em "Comparar"
              parecia não fazer nada. Ela diz quantas vagas já foram
              escolhidas, o que falta e leva ao painel. */}
          {compareJobs.length > 0 && (
            <div className="compare-bar" role="region" aria-label="Comparação de vagas">
              <p aria-live="polite" className="compare-bar-text" role="status">
                <strong>Comparador:</strong>{' '}
                {describeCompareSelection(compareJobs.length)}
              </p>
              <ul className="compare-bar-list">
                {compareJobs.map((job) => (
                  <li key={job.id}>
                    <span>
                      {job.title} · {job.company}
                    </span>
                    <button
                      aria-label={`Remover ${job.title} da comparação`}
                      className="compare-bar-remove"
                      onClick={() => handleToggleCompare(job)}
                      type="button"
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <div className="compare-bar-actions">
                {compareJobs.length >= 2 ? (
                  <button
                    className="job-track-button"
                    onClick={scrollToComparePanel}
                    type="button"
                  >
                    Ver comparação lado a lado
                  </button>
                ) : (
                  <span className="compare-bar-hint">
                    Toque em “Comparar” em outra vaga para liberar o painel.
                  </span>
                )}
                <button
                  className="job-secondary-button"
                  onClick={() => {
                    setCompareIds([])
                    setCompareMessage('')
                  }}
                  type="button"
                >
                  Limpar
                </button>
              </div>
            </div>
          )}

          {!isSearching && jobResults.length > 0 && (
            <div className="job-filters">
              <div
                aria-label="Tipo de oportunidade"
                className="job-kind-filter"
                role="group"
              >
                {(
                  [
                    { value: 'all', label: `Tudo (${kindCounts.vaga + kindCounts.freelance})` },
                    { value: 'vaga', label: `Vagas (${kindCounts.vaga})` },
                    {
                      value: 'freelance',
                      label: `Freelance (${kindCounts.freelance})`,
                    },
                  ] as const
                ).map((option) => (
                  <button
                    aria-pressed={jobKind === option.value}
                    className={`job-kind-button ${jobKind === option.value ? 'job-kind-active' : ''}`}
                    key={option.value}
                    onClick={() => {
                      setJobKind(option.value)
                      setVisibleJobCount(20)
                    }}
                    type="button"
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <label className="match-control-field" htmlFor="job-modality">
                <span>Modalidade</span>
                <select
                  id="job-modality"
                  onChange={(event) => {
                    setJobModality(event.target.value as ModalityFilter)
                    setVisibleJobCount(20)
                  }}
                  value={jobModality}
                >
                  {MODALITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="match-control-field" htmlFor="job-min-salary">
                <span>Salário mensal mínimo</span>
                <input
                  id="job-min-salary"
                  inputMode="numeric"
                  min="0"
                  onChange={(event) => {
                    setJobMinSalary(event.target.value)
                    setVisibleJobCount(20)
                  }}
                  placeholder="Ex.: 5000"
                  type="number"
                  value={jobMinSalary}
                />
              </label>
              <p aria-live="polite" className="match-controls-summary">
                {duplicatesRemoved > 0 && (
                  <>
                    {duplicatesRemoved}{' '}
                    {duplicatesRemoved === 1
                      ? 'vaga duplicada agrupada'
                      : 'vagas duplicadas agrupadas'}{' '}
                    entre as fontes.{' '}
                  </>
                )}
                {hiddenByJobFilters > 0 && (
                  <>
                    {hiddenByJobFilters}{' '}
                    {hiddenByJobFilters === 1
                      ? 'vaga escondida'
                      : 'vagas escondidas'}{' '}
                    pelos filtros de modalidade/salário.{' '}
                  </>
                )}
                {keptWithoutJobInfo > 0 &&
                  (jobModality !== 'all' || Number(jobMinSalary) > 0) && (
                    <>
                      Vagas sem modalidade ou salário informados continuam
                      visíveis para você não perder oportunidade por falta de
                      dado da fonte.
                    </>
                  )}
              </p>
            </div>
          )}

          {!isSearching && jobResults.length > 0 && hasProfile && (
            <MatchControls
              highCount={highMatchJobCount}
              highLabel={
                highMatchJobCount === 1
                  ? 'vaga com alta compatibilidade (70%+) nesta busca'
                  : 'vagas com alta compatibilidade (70%+) nesta busca'
              }
              hiddenCount={hiddenJobCount}
              idPrefix="job"
              minScore={jobMinScore}
              onClearMinScore={() => {
                setJobMinScore(0)
                setVisibleJobCount(20)
                setRelatedExpandedOverride(null)
              }}
              onMinScoreChange={(value) => {
                setJobMinScore(value)
                setVisibleJobCount(20)
                setRelatedExpandedOverride(null)
                setVisibleRelatedCount(10)
              }}
              onSortChange={(value) => {
                setJobSort(value)
                setVisibleJobCount(20)
              }}
              sort={jobSort}
              sortOptions={[
                { value: 'relevance', label: 'Relevância da busca' },
                { value: 'match', label: 'Maior compatibilidade' },
              ]}
            />
          )}

          {!isSearching && visibleJobs.length > 0 && (
            <>
              <div className="job-results-grid">
                {visibleJobs.slice(0, visibleJobCount).map((job) => (
                  <JobResultCard
                    compareCount={compareIds.length}
                    compareSelected={compareIds.includes(job.id)}
                    isNew={newJobIds.has(jobIdentity(job))}
                    job={job}
                    key={job.id}
                    match={jobMatches.get(job.id)}
                    onCoverLetter={openCoverLetter}
                    onAnalyzeJob={openJobAnalysis}
                    onToggleCompare={handleToggleCompare}
                    onTrack={openTrackJob}
                  />
                ))}
              </div>
              {visibleJobCount < visibleJobs.length && (
                <button
                  className="show-more-button"
                  onClick={() =>
                    setVisibleJobCount((count) => count + 20)
                  }
                  type="button"
                >
                  Mostrar mais vagas
                </button>
              )}
            </>
          )}

          {!isSearching && jobResults.length > 0 && visibleJobs.length === 0 && (
            <div className="search-empty-state">
              <span className="empty-icon">
                <Icon name="search" />
              </span>
              <h3>
                Nenhuma vaga principal atinge a compatibilidade mínima
                escolhida.
              </h3>
              <p>
                {hiddenJobCount}{' '}
                {hiddenJobCount === 1
                  ? 'vaga ficou escondida'
                  : 'vagas ficaram escondidas'}{' '}
                pelo filtro.{' '}
                <button
                  className="match-clear-filter"
                  onClick={() => setJobMinScore(0)}
                  type="button"
                >
                  Limpar filtro
                </button>
              </p>
            </div>
          )}

          {!isSearching && jobResults.length === 0 && (
            <div className="search-empty-state">
              <span className="empty-icon">
                <Icon name="search" />
              </span>
              <h3>
                {jobSources.length > 0 &&
                jobSources.every((source) => source.status === 'error')
                  ? 'Não foi possível consultar as fontes.'
                  : 'Nenhuma vaga encontrada para essa busca.'}
              </h3>
              <p>
                {jobSources.length > 0 &&
                jobSources.every((source) => source.status === 'error')
                  ? 'Tente novamente mais tarde ou confira os sites das fontes.'
                  : 'Tente outras palavras-chave ou remova a localidade.'}
              </p>
            </div>
          )}

          {!isSearching && relatedJobs.length > 0 && (
            <div className="related-jobs">
              <div className="related-jobs-heading">
                <div>
                  <h3 id="related-jobs-title">Também podem interessar</h3>
                  <p>
                    {relatedJobs.length}{' '}
                    {relatedJobs.length === 1
                      ? 'vaga com compatibilidade parcial'
                      : 'vagas com compatibilidade parcial'}{' '}
                    com seu perfil
                    {jobMinScore > 0 &&
                      ', abaixo do filtro de compatibilidade escolhido'}
                    . A nota continua sendo a real — são sugestões para você
                    não perder oportunidades próximas do seu perfil.
                  </p>
                </div>
                <button
                  aria-controls="related-jobs-list"
                  aria-expanded={relatedExpanded}
                  className="related-jobs-toggle"
                  onClick={() => setRelatedExpandedOverride(!relatedExpanded)}
                  type="button"
                >
                  {relatedExpanded ? 'Esconder sugestões' : 'Mostrar sugestões'}
                </button>
              </div>
              {relatedExpanded && (
                <>
                  <div className="job-results-grid" id="related-jobs-list">
                    {relatedJobs
                      .slice(0, visibleRelatedCount)
                      .map(({ item: job, match, reasons }) => (
                        <JobResultCard
                          compareCount={compareIds.length}
                    compareSelected={compareIds.includes(job.id)}
                          isNew={newJobIds.has(jobIdentity(job))}
                          job={job}
                          key={job.id}
                          match={match}
                          onCoverLetter={openCoverLetter}
                          onAnalyzeJob={openJobAnalysis}
                          onToggleCompare={handleToggleCompare}
                          onTrack={openTrackJob}
                          suggestionReasons={reasons}
                        />
                      ))}
                  </div>
                  {visibleRelatedCount < relatedJobs.length && (
                    <button
                      className="show-more-button"
                      onClick={() =>
                        setVisibleRelatedCount((count) => count + 10)
                      }
                      type="button"
                    >
                      Mostrar mais sugestões
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {compareJobs.length >= 2 && (
            <div
              className="compare-section"
              id="comparacao"
              ref={compareSectionRef}
            >
              <div className="related-jobs-heading">
                <div>
                  <h3 data-compare-heading tabIndex={-1}>
                    Comparando {compareJobs.length} vagas
                  </h3>
                  <p>
                    Compatibilidade, salário, modalidade e habilidades lado a
                    lado. No celular, arraste a tabela para o lado.
                  </p>
                </div>
                <button
                  className="related-jobs-toggle"
                  onClick={() => {
                    setCompareIds([])
                    setCompareMessage('')
                  }}
                  type="button"
                >
                  Limpar comparação
                </button>
              </div>
              <div className="compare-scroll">
                <table className="compare-table">
                  <thead>
                    <tr>
                      <th scope="col">Critério</th>
                      {compareJobs.map((job) => (
                        <th key={job.id} scope="col">
                          {job.title}
                          <span className="compare-company">{job.company}</span>
                          <button
                            aria-label={`Remover ${job.title} da comparação`}
                            className="compare-remove-button"
                            onClick={() => handleToggleCompare(job)}
                            type="button"
                          >
                            Remover
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Compatibilidade</th>
                      {compareJobs.map((job) => {
                        const match = jobMatches.get(job.id)
                        return (
                          <td key={job.id}>
                            {match && match.score !== null ? (
                              <>
                                <strong className="compare-score">
                                  {match.score}%
                                </strong>{' '}
                                <span className="compare-level">
                                  {MATCH_LEVELS[match.level]}
                                </span>
                              </>
                            ) : hasProfile ? (
                              'Sem dados para comparar'
                            ) : (
                              'Preencha Meu perfil para ver a nota'
                            )}
                          </td>
                        )
                      })}
                    </tr>
                    <tr>
                      <th scope="row">Salário</th>
                      {compareJobs.map((job) => (
                        <td key={job.id}>{formatSalary(job) || 'Não informado'}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">Modalidade</th>
                      {compareJobs.map((job) => (
                        <td key={job.id}>
                          {MODALITY_LABELS[classifyJobModality(job)]}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">Local</th>
                      {compareJobs.map((job) => (
                        <td key={job.id}>{job.location}</td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">Você tem</th>
                      {compareJobs.map((job) => {
                        const have = jobMatches.get(job.id)?.have ?? []
                        return (
                          <td key={job.id}>
                            {have.length > 0 ? (
                              <span className="compare-chips">
                                {have.map((skill) => (
                                  <span className="compare-chip have" key={skill}>
                                    {skill}
                                  </span>
                                ))}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                        )
                      })}
                    </tr>
                    <tr>
                      <th scope="row">Falta</th>
                      {compareJobs.map((job) => {
                        const missing = jobMatches.get(job.id)?.missing ?? []
                        return (
                          <td key={job.id}>
                            {missing.length > 0 ? (
                              <span className="compare-chips">
                                {missing.map((skill) => (
                                  <span
                                    className="compare-chip missing"
                                    key={skill}
                                  >
                                    {skill}
                                  </span>
                                ))}
                              </span>
                            ) : (
                              'Nada reconhecido faltando'
                            )}
                          </td>
                        )
                      })}
                    </tr>
                    <tr>
                      <th scope="row">Próximo passo</th>
                      {compareJobs.map((job) => (
                        <td key={job.id}>
                          <span className="compare-actions">
                            <button
                              className="job-track-button"
                              onClick={() => openTrackJob(job)}
                              type="button"
                            >
                              Acompanhar
                            </button>
                            <a
                              className="job-open-link"
                              href={job.sourceUrl}
                              rel="noopener noreferrer"
                              target="_blank"
                            >
                              {job.kind === 'freelance'
            ? `Ver projeto e enviar proposta no ${job.sourceName}`
            : `Ver vaga no ${job.sourceName}`}
                            </a>
                          </span>
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <p className="online-search-safety">
            As fontes não cobrem todas as vagas da internet nem verificam a
            legitimidade das empresas. Confira a vaga no site de origem e nunca
            pague para participar de um processo seletivo.
          </p>
        </section>
      )}

        </div>

        <div
          aria-labelledby="aba-perfil"
          className="tab-panel"
          hidden={activeTab !== 'perfil'}
          id="painel-perfil"
          role="tabpanel"
          tabIndex={0}
        >
      <section
        aria-labelledby="profile-title"
        className="profile-section"
        id="meu-perfil"
      >
        <div className="section-heading">
          <div>
            <p className="eyebrow">COMPATIBILIDADE</p>
            <h2 id="profile-title">Meu perfil</h2>
            <p className="section-description">
              Conte suas habilidades e os cargos que procura. Cada vaga passa
              a mostrar o quanto combina com você — tudo fica só neste
              navegador.
            </p>
          </div>
        </div>

        <form className="profile-form" onSubmit={handleProfileSubmit}>
          <label className="form-field">
            <span>Minhas habilidades (separadas por vírgula)</span>
            <input
              autoComplete="off"
              list="skill-suggestions"
              maxLength={500}
              onChange={(event) => setProfileSkillsText(event.target.value)}
              placeholder="Ex.: React, Node.js, MySQL, JWT, Git"
              value={profileSkillsText}
            />
          </label>
          <datalist id="skill-suggestions">
            {SKILLS.map((skill) => (
              <option key={skill.id} value={skill.label} />
            ))}
          </datalist>
          <label className="form-field">
            <span>Cargos desejados (separados por vírgula)</span>
            <input
              autoComplete="off"
              maxLength={300}
              onChange={(event) => setProfileRolesText(event.target.value)}
              placeholder="Ex.: Desenvolvedora Full Stack, Frontend"
              value={profileRolesText}
            />
          </label>
          <label className="form-field profile-linkedin-field">
            <span>LinkedIn (opcional)</span>
            <input
              autoComplete="url"
              inputMode="url"
              maxLength={200}
              onChange={(event) => setProfileLinkedinText(event.target.value)}
              placeholder="linkedin.com/in/seu-nome"
              value={profileLinkedinText}
            />
          </label>
          <button className="primary-button profile-save" type="submit">
            Salvar perfil
          </button>
        </form>

        {profile.skills.length > 0 && (
          <ul aria-label="Habilidades do perfil" className="profile-skills">
            {profile.skills.map((skill) => (
              <li className="profile-skill" key={skill}>
                {getProfileSkillLabel(skill)}
                <button
                  aria-label={`Remover ${getProfileSkillLabel(skill)} do perfil`}
                  className="profile-skill-remove"
                  onClick={() => handleRemoveProfileSkill(skill)}
                  type="button"
                >
                  <Icon name="close" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {profile.linkedinUrl && (
          <p className="profile-linkedin-link">
            LinkedIn:{' '}
            <a
              href={profile.linkedinUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              {profile.linkedinUrl.replace('https://www.', '')}
              <Icon name="external" />
            </a>
          </p>
        )}

        <div className="public-profile-card">
          <h3>Perfil público compartilhável</h3>
          <p>
            Gere um link com seu nome, cargo desejado, habilidades e
            LinkedIn para compartilhar. Nada é enviado a servidor: os dados
            viajam no próprio link, sem e-mail, telefone ou candidaturas.
            Desligar esconde o link aqui; links já compartilhados continuam
            abrindo, então compartilhe só com quem quiser.
          </p>
          <label className="form-field">
            <span>Nome de exibição</span>
            <input
              autoComplete="name"
              maxLength={80}
              onChange={(event) => setPublicProfileName(event.target.value)}
              placeholder="Ex.: Larissa Carvalho"
              value={publicProfileName}
            />
          </label>
          <label className="match-control-field">
            <span>Visibilidade</span>
            <select
              onChange={(event) =>
                setPublicProfileVisible(event.target.value === 'on')
              }
              value={publicProfileVisible ? 'on' : 'off'}
            >
              <option value="off">Oculto</option>
              <option value="on">Link visível</option>
            </select>
          </label>
          {publicProfileVisible && (
            <p className="public-profile-link">
              <a
                href={`/p#${encodePublicProfile({
                  name: publicProfileName,
                  headline: profile.desiredRoles[0] ?? '',
                  skills: profile.skills.map(getProfileSkillLabel),
                  links: profile.linkedinUrl
                    ? [{ label: 'LinkedIn', url: profile.linkedinUrl }]
                    : [],
                })}`}
                rel="noopener noreferrer"
                target="_blank"
              >
                Abrir meu perfil público
              </a>
            </p>
          )}
        </div>

        {profileError && (
          <p className="form-error" role="alert">
            {profileError}
          </p>
        )}
        {profileMessage && (
          <p aria-live="polite" className="profile-message" role="status">
            {profileMessage}
          </p>
        )}

        <div className="resume-block">
          <h3>Meu currículo</h3>
          <p className="resume-description">
            Anexe seu currículo em {RESUME_FORMAT_LABELS.join(', ')} (até{' '}
            {formatFileSize(MAX_RESUME_SIZE_BYTES)}). Ele fica guardado só
            neste navegador, serve para sugerir suas habilidades e é
            registrado nas candidaturas que você salvar. O formato .doc
            antigo não é aceito; salve como DOCX ou PDF.
          </p>

          {resume ? (
            <div className="resume-current">
              <span className="resume-file-icon">
                <Icon name="file" />
              </span>
              <div className="resume-file-info">
                <strong>{resume.meta.name}</strong>
                <span>
                  {formatFileSize(resume.meta.size)} · anexado em{' '}
                  {formatDate(resume.meta.attachedAt)}
                </span>
              </div>
              <div className="resume-actions">
                <button
                  className="secondary-button"
                  onClick={() => openResume(false)}
                  type="button"
                >
                  Abrir
                </button>
                <button
                  className="secondary-button"
                  onClick={() => openResume(true)}
                  type="button"
                >
                  Baixar
                </button>
                <label className="secondary-button resume-upload">
                  Substituir
                  <input
                    accept={RESUME_ACCEPT}
                    aria-label="Substituir currículo"
                    className="resume-file-input"
                    disabled={isReadingResume}
                    onChange={handleResumeFileChange}
                    type="file"
                  />
                </label>
                <button
                  className="text-button resume-remove"
                  onClick={handleRemoveResume}
                  type="button"
                >
                  Remover
                </button>
              </div>
            </div>
          ) : (
            <label className="secondary-button resume-upload">
              <Icon name="file" />
              {isReadingResume ? 'Lendo o currículo...' : 'Anexar currículo'}
              <input
                accept={RESUME_ACCEPT}
                aria-label="Anexar currículo"
                className="resume-file-input"
                disabled={isReadingResume}
                onChange={handleResumeFileChange}
                type="file"
              />
            </label>
          )}

          {isReadingResume && resume && (
            <p aria-live="polite" className="resume-status" role="status">
              Lendo o currículo...
            </p>
          )}

          {resumeError && (
            <p className="form-error" role="alert">
              {resumeError}
            </p>
          )}
          {showResumeReloadButton && (
            <button
              className="secondary-button"
              onClick={handleReloadForResumeRead}
              type="button"
            >
              Recarregar página
            </button>
          )}
          {resumeMessage && (
            <p aria-live="polite" className="profile-message" role="status">
              {resumeMessage}
            </p>
          )}

          {skillSuggestions !== null &&
            (skillSuggestions.length > 0 ? (
              <fieldset className="resume-suggestions">
                <legend>
                  Habilidades encontradas no currículo — confirme quais
                  entram no seu perfil:
                </legend>
                <div className="resume-suggestion-list">
                  {skillSuggestions.map((skillId) => (
                    <label className="resume-suggestion" key={skillId}>
                      <input
                        checked={selectedSuggestions.includes(skillId)}
                        onChange={() => handleToggleSuggestion(skillId)}
                        type="checkbox"
                      />
                      {getSkillLabel(skillId)}
                    </label>
                  ))}
                </div>
                <div className="resume-suggestion-actions">
                  <button
                    className="primary-button"
                    disabled={selectedSuggestions.length === 0}
                    onClick={handleConfirmSuggestions}
                    type="button"
                  >
                    Adicionar ao perfil
                  </button>
                  <button
                    className="text-button"
                    onClick={() => setSkillSuggestions(null)}
                    type="button"
                  >
                    Agora não
                  </button>
                </div>
              </fieldset>
            ) : (
              <p aria-live="polite" className="resume-status" role="status">
                Não encontrei habilidades novas no currículo — ou elas já
                estão no seu perfil. Você pode adicionar manualmente acima.
              </p>
            ))}

          <div className="resume-text-alternative">
            <label className="form-field">
              <span>Ou cole o texto do seu currículo</span>
              <textarea
                maxLength={20000}
                onChange={(event) => setResumeText(event.target.value)}
                placeholder="Cole aqui o texto do currículo para eu sugerir suas habilidades..."
                rows={4}
                value={resumeText}
              />
            </label>
            <button
              className="secondary-button"
              onClick={handleAnalyzeResumeText}
              type="button"
            >
              Analisar texto e sugerir habilidades
            </button>
            <LocalAiStatus
              busy={aiBusy === 'resume' || aiBusy === 'search-suggestions'}
              error={aiError}
              onCancel={handleCancelAi}
              progress={aiProgress}
            />
            <div className="dialog-actions">
              <button
                className="secondary-button"
                disabled={aiBusy !== ''}
                onClick={handleAiReadResume}
                type="button"
              >
                {aiBusy === 'resume'
                  ? 'Lendo currículo com IA local…'
                  : 'Ler currículo com IA local'}
              </button>
              <button
                className="secondary-button"
                disabled={aiBusy !== ''}
                onClick={handleAiSearchSuggestions}
                type="button"
              >
                {aiBusy === 'search-suggestions'
                  ? 'Sugerindo buscas…'
                  : 'Sugerir buscas a partir do perfil'}
              </button>
            </div>
            {extractedProfile && (
              <div aria-live="polite" className="extracted-profile" role="status">
                <h4>O que a IA local leu do currículo (confira antes de salvar)</h4>
                {extractedProfile.skills.length > 0 && (
                  <p><strong>Stack:</strong> {extractedProfile.skills.join(', ')}</p>
                )}
                {extractedProfile.experiences.length > 0 && (
                  <p><strong>Experiências:</strong> {extractedProfile.experiences.join('; ')}</p>
                )}
                {extractedProfile.education.length > 0 && (
                  <p><strong>Formação:</strong> {extractedProfile.education.join('; ')}</p>
                )}
                {extractedProfile.languages.length > 0 && (
                  <p><strong>Idiomas:</strong> {extractedProfile.languages.join('; ')}</p>
                )}
                {extractedProfile.uncertain.length > 0 && (
                  <p>
                    <strong>Conferir:</strong> {extractedProfile.uncertain.join('; ')}
                  </p>
                )}
              </div>
            )}
            {searchSuggestions.length > 0 && (
              <div className="search-suggestions">
                <h4>Buscas sugeridas pela IA local (você aprova antes de aplicar)</h4>
                <ul>
                  {searchSuggestions.map((suggestion) => (
                    <li key={suggestion.query}>
                      <strong>{suggestion.query}</strong> · {suggestion.role}
                      <span>{suggestion.reason}</span>
                      <button
                        className="secondary-button"
                        onClick={() => handleApplySearchSuggestion(suggestion)}
                        type="button"
                      >
                        Aplicar e buscar
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
        <div className="linkedin-block">
          <h3>Importar do LinkedIn</h3>
          <p className="resume-description">
            O login com LinkedIn não libera habilidades nem experiências para
            outros aplicativos. Para usar seus dados aqui, importe a
            exportação da sua própria conta: no LinkedIn, abra{' '}
            <strong>
              Configurações → Privacidade de dados → Obter uma cópia dos seus
              dados
            </strong>
            , baixe o arquivo e selecione aqui o ZIP ou os CSVs{' '}
            <strong>Skills.csv</strong> e <strong>Positions.csv</strong>. A
            leitura é local e nada entra no perfil sem sua confirmação.
          </p>

          <label className="secondary-button resume-upload">
            <Icon name="file" />
            {isReadingLinkedin
              ? 'Lendo a exportação...'
              : 'Importar exportação do LinkedIn'}
            <input
              accept=".zip,.csv,application/zip,text/csv"
              aria-label="Importar exportação do LinkedIn em ZIP ou CSV"
              className="resume-file-input"
              disabled={isReadingLinkedin}
              multiple
              onChange={handleLinkedinFileChange}
              type="file"
            />
          </label>

          {linkedinError && (
            <p className="form-error" role="alert">
              {linkedinError}
            </p>
          )}
          {linkedinMessage && (
            <p aria-live="polite" className="profile-message" role="status">
              {linkedinMessage}
            </p>
          )}

          {linkedinSuggestions && (
            <fieldset className="resume-suggestions">
              <legend>
                Encontrado no seu LinkedIn — confirme o que entra no perfil:
              </legend>

              {linkedinSuggestions.skills.length > 0 && (
                <>
                  <h4 className="linkedin-suggestion-title">Habilidades</h4>
                  <div className="resume-suggestion-list">
                    {linkedinSuggestions.skills.map((skill) => (
                      <label className="resume-suggestion" key={skill}>
                        <input
                          checked={selectedLinkedinSkills.includes(skill)}
                          onChange={() => handleToggleLinkedinSkill(skill)}
                          type="checkbox"
                        />
                        {getSkillLabel(skill)}
                      </label>
                    ))}
                  </div>
                </>
              )}

              {linkedinSuggestions.roles.length > 0 && (
                <>
                  <h4 className="linkedin-suggestion-title">
                    Cargos desejados
                  </h4>
                  <div className="resume-suggestion-list">
                    {linkedinSuggestions.roles.map((role) => (
                      <label className="resume-suggestion" key={role}>
                        <input
                          checked={selectedLinkedinRoles.includes(role)}
                          onChange={() => handleToggleLinkedinRole(role)}
                          type="checkbox"
                        />
                        {role}
                      </label>
                    ))}
                  </div>
                </>
              )}

              <div className="resume-suggestion-actions">
                <button
                  className="primary-button"
                  disabled={
                    selectedLinkedinSkills.length === 0 &&
                    selectedLinkedinRoles.length === 0
                  }
                  onClick={handleConfirmLinkedinSuggestions}
                  type="button"
                >
                  Adicionar ao perfil
                </button>
                <button
                  className="text-button"
                  onClick={() => setLinkedinSuggestions(null)}
                  type="button"
                >
                  Agora não
                </button>
              </div>
            </fieldset>
          )}
        </div>

        <div className="backup-block">
          <h3>Backup dos meus dados</h3>
          <p className="resume-description">
            Seus dados ficam só neste navegador. Exporte um backup em JSON
            para não perder nada ao trocar de aparelho ou limpar o
            navegador — ele inclui candidaturas, perfil e o arquivo do
            currículo. Para restaurar, importe o arquivo aqui; nada é
            substituído sem sua confirmação.
          </p>

          <div className="resume-actions">
            <button
              className="secondary-button"
              onClick={handleExportBackup}
              type="button"
            >
              <Icon name="file" />
              Exportar backup
            </button>
            <label className="secondary-button resume-upload">
              <Icon name="file" />
              Importar backup
              <input
                accept=".json,application/json"
                aria-label="Importar arquivo de backup do Match Vagas em JSON"
                className="resume-file-input"
                onChange={handleBackupFileChange}
                type="file"
              />
            </label>
          </div>

          {backupError && (
            <p className="form-error" role="alert">
              {backupError}
            </p>
          )}
          {backupMessage && (
            <p aria-live="polite" className="profile-message" role="status">
              {backupMessage}
            </p>
          )}

          {pendingBackup && (
            <div className="backup-confirm">
              <h4>Confira antes de restaurar</h4>
              <ul className="backup-summary">
                <li>
                  {pendingBackup.summary.applications} candidatura(s)
                  {pendingBackup.summary.discardedApplications > 0 &&
                    ` (${pendingBackup.summary.discardedApplications} registro(s) inválido(s) serão ignorados)`}
                </li>
                <li>
                  Perfil com {pendingBackup.summary.skills} habilidade(s) e{' '}
                  {pendingBackup.summary.desiredRoles} cargo(s) desejado(s)
                  {pendingBackup.summary.hasLinkedin && ', com LinkedIn'}
                </li>
                <li>
                  {pendingBackup.summary.resumeFileIncluded
                    ? `Currículo "${pendingBackup.summary.resumeName}" incluído no arquivo`
                    : pendingBackup.summary.resumeDiscarded
                      ? 'Currículo do backup corrompido: será ignorado e o atual será mantido'
                      : pendingBackup.summary.resumeName
                        ? 'Backup sem o arquivo do currículo: o atual será mantido'
                        : 'Sem currículo no backup: o atual será mantido'}
                </li>
                {pendingBackup.exportedAt && (
                  <li>
                    Backup exportado em{' '}
                    {new Date(pendingBackup.exportedAt).toLocaleDateString(
                      'pt-BR',
                    )}
                  </li>
                )}
              </ul>
              <p className="backup-warning">
                Restaurar substitui as candidaturas e o perfil atuais pelos
                do backup. Se quiser guardar o estado atual, exporte um
                backup antes.
              </p>
              <div className="resume-suggestion-actions">
                <button
                  className="primary-button"
                  disabled={isRestoringBackup}
                  onClick={handleConfirmBackupImport}
                  type="button"
                >
                  {isRestoringBackup
                    ? 'Restaurando...'
                    : 'Restaurar este backup'}
                </button>
                <button
                  className="text-button"
                  disabled={isRestoringBackup}
                  onClick={() => setPendingBackup(null)}
                  type="button"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

        </div>

        <div
          aria-labelledby="aba-candidaturas"
          className="tab-panel"
          hidden={activeTab !== 'candidaturas'}
          id="painel-candidaturas"
          role="tabpanel"
          tabIndex={0}
        >
      {staleApplications.length > 0 && (
        <p aria-live="polite" className="stale-summary" role="status">
          <Icon name="clock" /> {staleApplications.length}{' '}
          {staleApplications.length === 1
            ? 'candidatura aguardando retorno'
            : 'candidaturas aguardando retorno'}{' '}
          há mais de uma semana. Veja os destaques nos cartões abaixo para
          fazer follow-up ou atualizar o status.
        </p>
      )}

      <section aria-labelledby="applications-title" className="list-section" id="candidaturas">
        <div className="section-heading">
          <div>
            <p className="eyebrow">SEU PAINEL</p>
            <h2 id="applications-title">Suas oportunidades</h2>
            <p className="section-description">
              {applications.length === 1
                ? '1 oportunidade acompanhada'
                : `${applications.length} oportunidades acompanhadas`}
            </p>
          </div>
          <div className="applications-heading-actions">
            {applications.length > 0 && (
              <button
                className="secondary-button"
                onClick={handleExportCsv}
                type="button"
              >
                <Icon name="file" />
                Exportar CSV
              </button>
            )}
            <button
              className="secondary-button"
              onClick={openCreateForm}
              type="button"
            >
              <Icon name="plus" />
              Nova vaga
            </button>
          </div>
        </div>
        {csvMessage && (
          <p aria-live="polite" className="profile-message" role="status">
            {csvMessage}
          </p>
        )}

        <div className="list-toolbar">
          <label className="search-field">
            <Icon name="search" />
            <span className="visually-hidden">Buscar vagas</span>
            <input
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por cargo ou empresa..."
              type="search"
              value={search}
            />
          </label>
          {hasProfile && applications.length > 0 && (
            <MatchControls
              highCount={highMatchApplicationCount}
              highLabel={
                highMatchApplicationCount === 1
                  ? 'oportunidade com alta compatibilidade (70%+) nos filtros atuais'
                  : 'oportunidades com alta compatibilidade (70%+) nos filtros atuais'
              }
              hiddenCount={hiddenApplicationCount}
              idPrefix="application"
              minScore={applicationMinScore}
              onClearMinScore={() => setApplicationMinScore(0)}
              onMinScoreChange={setApplicationMinScore}
              onSortChange={setApplicationSort}
              sort={applicationSort}
              sortOptions={[
                { value: 'recent', label: 'Atualizadas recentemente' },
                { value: 'match', label: 'Maior compatibilidade' },
              ]}
            />
          )}
          <div aria-label="Filtrar por status" className="filter-list">
            {FILTERS.map((filter) => (
              <button
                aria-pressed={activeFilter === filter.id}
                className={`filter-button ${
                  activeFilter === filter.id ? 'filter-active' : ''
                }`}
                key={filter.id}
                onClick={() => setActiveFilter(filter.id)}
                type="button"
              >
                {filter.label}
                <span className="filter-count">
                  {filterCounts[filter.id] ?? 0}
                </span>
              </button>
            ))}
          </div>
        </div>

        {visibleApplications.length > 0 ? (
          <div className="application-list">
            {visibleApplications.map((application) => (
              <ApplicationCard
                  application={application}
                  key={application.id}
                  match={applicationMatches.get(application.id)}
                  onAddNote={handleAddTimelineNote}
                  onCoverLetter={openCoverLetter}
                  onDelete={handleDelete}
                  onEdit={openEditForm}
                  onInterviewPrep={openInterviewPrep}
                  onQuickStatus={handleQuickStatus}
                  stale={staleById.get(application.id)}
                />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon">
              <Icon name={search || activeFilter !== 'all' ? 'search' : 'briefcase'} />
            </span>
            <h3>
              {applications.length === 0
                ? 'Sua jornada começa com uma vaga.'
                : 'Nenhuma oportunidade encontrada.'}
            </h3>
            <p>
              {applications.length === 0
                ? 'Aqui você acompanha o status de cada processo, a linha do tempo, a compatibilidade com seu perfil e lembretes de follow-up. Comece buscando vagas ou adicione uma manualmente.'
                : hiddenApplicationCount > 0 &&
                    visibleApplications.length === 0
                  ? `${hiddenApplicationCount} ${hiddenApplicationCount === 1 ? 'oportunidade ficou escondida' : 'oportunidades ficaram escondidas'} pelo filtro de compatibilidade mínima. Limpe o filtro para vê-las.`
                  : 'Tente outra busca ou escolha um filtro diferente.'}
            </p>
            {applications.length === 0 && (
              <div className="empty-state-actions">
                <button
                  className="primary-button"
                  onClick={() => selectTab('buscar')}
                  type="button"
                >
                  <Icon name="search" />
                  Buscar vagas
                </button>
                <button
                  className="secondary-button"
                  onClick={openCreateForm}
                  type="button"
                >
                  <Icon name="plus" />
                  Adicionar manualmente
                </button>
              </div>
            )}
          </div>
        )}
      </section>

        </div>

        <div
          aria-labelledby="aba-acompanhamento"
          className="tab-panel"
          hidden={activeTab !== 'acompanhamento'}
          id="painel-acompanhamento"
          role="tabpanel"
          tabIndex={0}
        >
        <div className="section-heading tab-panel-heading">
          <div>
            <p className="eyebrow">ACOMPANHAMENTO</p>
            <h2>Seu progresso</h2>
            <p className="section-description">
              Plano de estudos, meta da semana e estatísticas da sua busca,
              tudo num lugar só.
            </p>
          </div>
        </div>

      {hasProfile && displayedStudyPlan.length > 0 && (
        <section aria-labelledby="study-plan-title" className="study-plan-section" id="plano-de-estudos">
          <div className="section-heading">
            <div>
              <p className="eyebrow">PLANO DE ESTUDOS</p>
              <h2 id="study-plan-title">
                O que estudar para destravar mais vagas
              </h2>
              <p className="section-description">
                {studyPlan.length > 0 ? (
                  <>
                    Baseado em {jobMatches.size}{' '}
                    {jobMatches.size === 1
                      ? 'vaga da busca atual'
                      : 'vagas da busca atual'}{' '}
                    e {applicationMatches.size}{' '}
                    {applicationMatches.size === 1
                      ? 'candidatura acompanhada'
                      : 'candidaturas acompanhadas'}
                    , ordenado pelo impacto na compatibilidade.
                  </>
                ) : (
                  <>
                    Da sua última análise
                    {savedStudyPlan?.savedAt
                      ? ` em ${formatDate(savedStudyPlan.savedAt)}`
                      : ''}
                    . Faça uma nova busca para atualizar com as vagas de
                    agora.
                  </>
                )}
              </p>
            </div>
          </div>
          <p className="study-plan-first">
            <strong>Comece por {displayedStudyPlan[0]?.label}:</strong> é a
            habilidade que mais destrava vagas para o seu perfil agora.
          </p>
          <ol className="study-plan-list">
            {displayedStudyPlan.map((item, index) => (
              <li className="study-plan-item" key={item.skillId}>
                <span aria-hidden="true" className="study-plan-rank">
                  {index + 1}
                </span>
                <div className="study-plan-item-body">
                  <strong>{item.label}</strong>
                  <span>
                    falta em {item.jobCount}{' '}
                    {item.jobCount === 1 ? 'vaga' : 'vagas'}
                    {item.unlockCount > 0 &&
                      ` · subiria a faixa de compatibilidade em ${item.unlockCount} ${
                        item.unlockCount === 1 ? 'vaga' : 'vagas'
                      }`}
                  </span>
                  {/* Barra só de apoio visual: o número ao lado diz o
                      mesmo, para não depender de cor/comprimento. */}
                  <span
                    aria-hidden="true"
                    className="study-plan-bar"
                  >
                    <span
                      style={{
                        width: `${Math.round(
                          (item.jobCount / studyPlanMaxJobCount) * 100,
                        )}%`,
                      }}
                    />
                  </span>
                </div>
              </li>
            ))}
          </ol>
          <div className="course-recommendations">
            <h3>Cursos gratuitos para preencher essas lacunas</h3>
            <p>
              Recomendações de um catálogo conferido manualmente — a IA não
              inventa curso nem preço. “Grátis confirmado” é oferta gratuita
              pública; “verificar gratuidade” pede conferência na página
              oficial.
            </p>
            <ul>
              {recommendCoursesForGaps(displayedStudyPlan).map((course) => (
                <li key={course.course}>
                  <a href={course.url} rel="noopener noreferrer" target="_blank">
                    {course.course}
                  </a>{' '}
                  · {course.provider} · {course.hours} ·{' '}
                  {course.free === 'confirmado'
                    ? 'grátis confirmado'
                    : 'verificar gratuidade'}
                  <span>{course.why}</span>
                  <button
                    className="text-button"
                    disabled={coursePlan.some((item) => item.course === course.course)}
                    onClick={() => handleAddCourseToPlan(course)}
                    type="button"
                  >
                    {coursePlan.some((item) => item.course === course.course)
                      ? 'Já está no seu plano ✓'
                      : 'Adicionar ao meu plano'}
                  </button>
                </li>
              ))}
            </ul>
            {coursePlan.length > 0 && (
              <>
                <h4>Meu plano de cursos</h4>
                <ul>
                  {coursePlan.map((course) => (
                    <li key={course.course}>
                      <a href={course.url} rel="noopener noreferrer" target="_blank">
                        {course.course}
                      </a>{' '}
                      · {course.provider} · {course.hours}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
          <div className="study-plan-actions">
            <button
              className="job-track-button"
              onClick={() => selectTab('buscar')}
              type="button"
            >
              Buscar vagas e atualizar o plano
            </button>
            <button
              className="job-secondary-button"
              onClick={() => selectTab('perfil')}
              type="button"
            >
              Já estudei: atualizar Meu perfil
            </button>
          </div>
        </section>
      )}

        {(!hasProfile || displayedStudyPlan.length === 0) && (
          <section aria-labelledby="study-plan-empty-title" className="study-plan-section">
            <div className="section-heading">
              <div>
                <p className="eyebrow">PLANO DE ESTUDOS</p>
                <h2 id="study-plan-empty-title">
                  O que estudar para destravar mais vagas
                </h2>
                <p className="section-description">
                  {!hasProfile
                    ? 'Preencha seu perfil ou anexe seu currículo: o plano nasce das habilidades que faltam nas vagas para você.'
                    : isSearching
                      ? 'Buscando vagas agora. Assim que a busca terminar, as habilidades que mais faltam aparecem aqui.'
                      : studySummary.analyzedCount === 0
                        ? 'Ainda não há vagas analisadas nesta sessão. Faça uma busca e volte aqui: o plano mostra o que estudar primeiro e quantas vagas cada habilidade destrava.'
                        : studySummary.comparableCount === 0
                          ? `Analisamos ${studySummary.analyzedCount} ${studySummary.analyzedCount === 1 ? 'vaga' : 'vagas'}, mas nenhuma trouxe habilidade reconhecida para comparar com seu perfil. Tente outra busca, com cargos mais próximos da sua área.`
                          : 'Boa notícia: nas vagas analisadas, nenhuma habilidade reconhecida está faltando no seu perfil. Faça uma nova busca para conferir outras vagas.'}
                </p>
              </div>
            </div>
            <button
              className="job-secondary-button"
              onClick={() => selectTab(hasProfile ? 'buscar' : 'perfil')}
              type="button"
            >
              {hasProfile ? 'Buscar vagas' : 'Ir para Meu perfil'}
            </button>
          </section>
        )}

      {applications.length === 0 && (
        <div className="empty-state empty-state-compact">
          <span className="empty-icon">
            <Icon name="briefcase" />
          </span>
          <h3>Seu progresso aparece aqui.</h3>
          <p>
            Com candidaturas acompanhadas, esta aba mostra processos ativos,
            entrevistas, ofertas, sua meta da semana e o plano de estudos
            para destravar mais vagas.
          </p>
          <div className="empty-state-actions">
            <button
              className="primary-button"
              onClick={() => selectTab('buscar')}
              type="button"
            >
              <Icon name="search" />
              Buscar vagas
            </button>
            <button
              className="secondary-button"
              onClick={() => selectTab('candidaturas')}
              type="button"
            >
              Ver candidaturas
            </button>
          </div>
        </div>
      )}

      {applications.length > 0 && (
      <section aria-label="Resumo das candidaturas" className="stats-grid" id="acompanhamento">
        <StatCard
          icon="briefcase"
          label="Vagas salvas"
          tone="violet"
          value={stats.saved}
        />
        <StatCard
          icon="clock"
          label="Processos ativos"
          tone="blue"
          value={stats.active}
        />
        <StatCard
          icon="message"
          label="Entrevistas"
          tone="peach"
          value={stats.interviews}
        />
        <StatCard
          icon="award"
          label="Ofertas"
          tone="green"
          value={stats.offers}
        />
      </section>
      )}

      <div className="dashboard-grid">
      <section aria-labelledby="weekly-goal-title" className="weekly-goal-section">
        <div className="weekly-goal-heading">
          <div>
            <h2 id="weekly-goal-title">Meta da semana</h2>
            <p aria-live="polite">
              {weeklyProgress.reached
                ? `🎉 Meta alcançada: ${weeklyProgress.count} de ${weeklyProgress.goal} candidaturas nesta semana!`
                : `${weeklyProgress.count} de ${weeklyProgress.goal} candidaturas nesta semana — faltam ${weeklyProgress.remaining}.`}
            </p>
          </div>
          <form className="weekly-goal-form" onSubmit={handleSaveWeeklyGoal}>
            <label htmlFor="weekly-goal-input">Meta semanal</label>
            <input
              id="weekly-goal-input"
              max="100"
              min="1"
              onChange={(event) => setWeeklyGoalInput(event.target.value)}
              type="number"
              value={weeklyGoalInput}
            />
            <button className="job-secondary-button" type="submit">
              Salvar meta
            </button>
          </form>
        </div>
        <div
          aria-label={`Progresso da meta semanal: ${weeklyProgress.percent}%`}
          aria-valuemax={100}
          aria-valuemin={0}
          aria-valuenow={weeklyProgress.percent}
          className="weekly-goal-bar"
          role="progressbar"
        >
          <span style={{ width: `${weeklyProgress.percent}%` }} />
        </div>
      </section>

      {applications.length > 0 && (
        <section aria-labelledby="search-stats-title" className="search-stats-section">
          <h2 id="search-stats-title">Estatísticas da sua busca</h2>
          <ul className="search-stats-list">
            <li>
              <strong>{searchStats.total}</strong>{' '}
              {searchStats.total === 1
                ? 'oportunidade acompanhada'
                : 'oportunidades acompanhadas'}
            </li>
            <li>
              <strong>{searchStats.sent}</strong> candidaturas enviadas em
              processo
            </li>
            <li>
              <strong>
                {searchStats.advanceRate === null
                  ? '—'
                  : `${searchStats.advanceRate}%`}
              </strong>{' '}
              de avanço para entrevista ou oferta
            </li>
            <li>
              <strong>{searchStats.byStatus.closed}</strong> encerradas
            </li>
          </ul>
          {searchStats.weekly.length > 1 && (
            <p className="search-stats-weekly">
              Candidaturas por semana:{' '}
              {searchStats.weekly
                .map(
                  (week) =>
                    `${formatDate(week.weekStart)}: ${week.count}`,
                )
                .join(' · ')}
            </p>
          )}
        </section>
      )}
      </div>

        </div>

      <footer className="footer">
        <span>Feito para deixar sua busca um pouco mais leve.</span>
        <span>Seus dados ficam no seu navegador.</span>
      </footer>

      <dialog
        aria-labelledby="form-title"
        className="application-dialog"
        onCancel={(event) => {
          event.preventDefault()
          closeForm()
        }}
        onClick={handleDialogClick}
        ref={dialogRef}
      >
        <form className="application-form" onSubmit={handleSubmit}>
          <div className="dialog-heading">
            <div>
              <p className="eyebrow">{editingApplication ? 'ATUALIZE' : 'NOVA OPORTUNIDADE'}</p>
              <h2 id="form-title">
                {editingApplication ? 'Editar vaga' : 'Adicionar vaga'}
              </h2>
            </div>
            <button
              aria-label="Fechar formulário"
              className="icon-button"
              onClick={closeForm}
              type="button"
            >
              <Icon name="close" />
            </button>
          </div>

          <div className="form-grid">
            <label className="form-field">
              <span>Cargo *</span>
              <input
                autoFocus
                maxLength={100}
                onChange={(event) =>
                  setForm((current) => ({ ...current, title: event.target.value }))
                }
                placeholder="Ex.: Desenvolvedora Frontend"
                required
                value={form.title}
              />
            </label>
            <label className="form-field">
              <span>Empresa *</span>
              <input
                maxLength={100}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    company: event.target.value,
                  }))
                }
                placeholder="Ex.: Empresa"
                required
                value={form.company}
              />
            </label>
            <label className="form-field">
              <span>Status</span>
              <select
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    status: event.target.value as ApplicationStatusId,
                  }))
                }
                value={form.status}
              >
                {APPLICATION_STATUSES.map((status) => (
                  <option key={status.id} value={status.id}>
                    {status.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>Data da candidatura</span>
              <input
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    appliedAt: event.target.value,
                  }))
                }
                type="date"
                value={form.appliedAt}
              />
            </label>
            <label className="form-field form-full">
              <span>Link da vaga</span>
              <input
                onChange={(event) =>
                  setForm((current) => ({ ...current, url: event.target.value }))
                }
                placeholder="https://..."
                type="url"
                value={form.url}
              />
            </label>
            <label className="form-field form-full">
              <span>Descrição da vaga (opcional)</span>
              <textarea
                maxLength={MAX_DESCRIPTION_LENGTH}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                placeholder="Cole aqui o texto do anúncio: é ele que alimenta o cálculo de compatibilidade com seu perfil..."
                rows={5}
                value={form.description}
              />
            </label>
            <label className="form-field form-full">
              <span>Anotações</span>
              <textarea
                maxLength={500}
                onChange={(event) =>
                  setForm((current) => ({ ...current, notes: event.target.value }))
                }
                placeholder="Contato, próximos passos ou detalhes importantes..."
                rows={3}
                value={form.notes}
              />
            </label>
          </div>

          {resume && (
            <p className="form-resume-note">
              <Icon name="file" />O currículo atual ({resume.meta.name}) será
              registrado nesta candidatura.
            </p>
          )}

          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}

          <div className="dialog-actions">
            <button
              className="text-button"
              onClick={closeForm}
              type="button"
            >
              Cancelar
            </button>
            <button className="primary-button" type="submit">
              {editingApplication ? 'Salvar alterações' : 'Salvar vaga'}
            </button>
          </div>
        </form>
      </dialog>

      <dialog
        aria-labelledby="tool-panel-title"
        className="application-dialog tool-dialog"
        onCancel={(event) => {
          event.preventDefault()
          setToolPanel(null)
        }}
        onClick={(event) => {
          if (event.target === toolDialogRef.current) setToolPanel(null)
        }}
        ref={toolDialogRef}
      >
        {toolPanel && (
          <div className="tool-panel">
            <div className="dialog-heading">
              <div>
                <p className="eyebrow">
                  {toolPanel.type === 'cover'
                    ? 'CARTA DE APRESENTAÇÃO'
                    : toolPanel.type === 'analysis'
                      ? 'ANÁLISE DA VAGA COM IA LOCAL'
                      : 'PREPARAÇÃO PARA ENTREVISTA'}
                </p>
                <h2 id="tool-panel-title">{toolPanel.title}</h2>
                <p className="section-description">{toolPanel.subtitle}</p>
              </div>
              <button
                aria-label="Fechar painel"
                className="icon-button"
                onClick={() => setToolPanel(null)}
                type="button"
              >
                <Icon name="close" />
              </button>
            </div>

            {toolPanel.type === 'cover' && (
              <>
                <LocalAiStatus
                  busy={aiBusy === 'cover'}
                  error={aiError}
                  onCancel={handleCancelAi}
                  progress={aiProgress}
                />
                <div className="dialog-actions">
                  <button
                    className="secondary-button"
                    disabled={aiBusy !== ''}
                    onClick={handleAiCoverLetter}
                    type="button"
                  >
                    {aiBusy === 'cover'
                      ? 'Gerando com IA local…'
                      : 'Gerar carta com IA local'}
                  </button>
                </div>
                <label className="form-field">
                  <span>Texto da carta (editável)</span>
                  <textarea
                    maxLength={4000}
                    onChange={(event) =>
                      setCoverLetterText(event.target.value)
                    }
                    rows={14}
                    value={coverLetterText}
                  />
                </label>
                {copyMessage && (
                  <p aria-live="polite" className="profile-message" role="status">
                    {copyMessage}
                  </p>
                )}
                <div className="dialog-actions">
                  <button
                    className="text-button"
                    onClick={() => setToolPanel(null)}
                    type="button"
                  >
                    Fechar
                  </button>
                  <button
                    className="primary-button"
                    onClick={handleCopyCoverLetter}
                    type="button"
                  >
                    Copiar carta
                  </button>
                </div>
              </>
            )}

            {toolPanel.type === 'analysis' && (
              <>
                <LocalAiStatus
                  busy={aiBusy === 'analysis'}
                  error={aiError}
                  onCancel={handleCancelAi}
                  progress={aiProgress}
                />
                {toolPanel.match?.missingIds &&
                  toolPanel.match.missingIds.length > 0 && (
                    <div className="course-recommendations">
                      <h3>Cursos gratuitos para as lacunas desta vaga</h3>
                      <ul>
                        {recommendCoursesForGaps(
                          toolPanel.match.missingIds.map((skillId, index) => ({
                            skillId,
                            label: toolPanel.match?.missing[index],
                          })),
                        ).map((course) => (
                          <li key={course.course}>
                            <a href={course.url} rel="noopener noreferrer" target="_blank">
                              {course.course}
                            </a>{' '}
                            · {course.provider} · {course.hours} ·{' '}
                            {course.free === 'confirmado'
                              ? 'grátis confirmado'
                              : 'verificar gratuidade'}
                            <span>{course.why}</span>
                            <button
                              className="text-button"
                              onClick={() => handleAddCourseToPlan(course)}
                              type="button"
                            >
                              Adicionar ao plano de estudos
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                <label className="form-field">
                  <span>Análise (editável)</span>
                  <textarea
                    maxLength={6000}
                    onChange={(event) => setAnalysisText(event.target.value)}
                    placeholder="Clique em Analisar com IA local para gerar a análise aqui."
                    rows={14}
                    value={analysisText}
                  />
                </label>
                <div className="dialog-actions">
                  <button
                    className="text-button"
                    onClick={() => setToolPanel(null)}
                    type="button"
                  >
                    Fechar
                  </button>
                  <button
                    className="primary-button"
                    disabled={aiBusy !== ''}
                    onClick={handleAiJobAnalysis}
                    type="button"
                  >
                    {aiBusy === 'analysis'
                      ? 'Analisando…'
                      : 'Analisar com IA local'}
                  </button>
                </div>
              </>
            )}

            {toolPanel.type === 'interview' && toolPanel.prep && (
              <div className="interview-prep">
                <h3>Roteiro: “fale sobre você”</h3>
                <p className="interview-pitch">{toolPanel.prep.pitch}</p>
                {toolPanel.prep.skillQuestions.length > 0 && (
                  <>
                    <h3>Perguntas sobre as habilidades da vaga</h3>
                    <ul className="interview-questions">
                      {toolPanel.prep.skillQuestions.map((item) => (
                        <li key={item.question}>
                          <strong>{item.question}</strong>
                          <span>{item.tip}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <h3>Perguntas clássicas</h3>
                <ul className="interview-questions">
                  {toolPanel.prep.classicQuestions.map((item) => (
                    <li key={item.question}>
                      <strong>{item.question}</strong>
                      <span>{item.tip}</span>
                    </li>
                  ))}
                </ul>
                <div className="dialog-actions">
                  <button
                    className="primary-button"
                    onClick={() => setToolPanel(null)}
                    type="button"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </dialog>
      </main>

      <footer className="app-footer">
        <img alt="" className="footer-logo" src="/logo.svg" />
        <div className="app-footer-copy">
          <p>
            Match Vagas — suas vagas, seu currículo e suas candidaturas ficam
            só neste navegador.
          </p>
          <p>© 2026 Larissa Carvalho · Jaguaruana/CE</p>
        </div>
        <nav aria-label="Links da autora" className="footer-links">
          <a
            href="https://github.com/larissakcarvalho"
            rel="noreferrer"
            target="_blank"
          >
            GitHub
          </a>
          <a
            href="https://www.linkedin.com/in/larissa-carvalho-b77b4a1a2"
            rel="noreferrer"
            target="_blank"
          >
            LinkedIn
          </a>
          <a
            href="https://www.instagram.com/dev.larissakcarvalho"
            rel="noreferrer"
            target="_blank"
          >
            Instagram
          </a>
          <a
            href="https://muse.ai/s/site-portfolio-pessoal-xmxe6xwxaxixg8emxo/tltco81BxSHwxtWLnH7hP29PLrcnF0A7_-RHNXl0rl8"
            rel="noreferrer"
            target="_blank"
          >
            Portfólio
          </a>
        </nav>
      </footer>
    </div>
  )
}

export default App
